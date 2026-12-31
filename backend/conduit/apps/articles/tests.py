from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase
from django.urls import Resolver404, resolve, reverse
from rest_framework.test import APITestCase

from conduit.apps.articles.models import Article, Comment, Tag
from conduit.apps.articles.views import ArticleViewSet
from conduit.apps.authentication.models import User


def create_user(username):
    user = User.objects.create_user(username, username + '@example.com')

    # The profile table's foreign key follows AUTH_USER_MODEL. While that isn't
    # the app's own `User`, the key needs a row with the same id over there.
    auth_user_model = get_user_model()
    if auth_user_model is not User:
        auth_user_model.objects.create(pk=user.pk, username=username)

    return user


class RouteTests(SimpleTestCase):
    def test_frontend_paths_resolve(self):
        """Every path the frontend calls, as written in its services."""
        paths = [
            ('/api/articles', 'articles:article-list', {}),
            ('/api/articles/', 'articles:article-list', {}),
            ('/api/articles/feed', 'articles:articles-feed', {}),
            ('/api/articles/a-slug', 'articles:article-detail',
             {'slug': 'a-slug'}),
            ('/api/articles/a-slug/favorite', 'articles:articles-favorite',
             {'article_slug': 'a-slug'}),
            ('/api/articles/a-slug/comments', 'articles:comments-list-create',
             {'article_slug': 'a-slug'}),
            ('/api/articles/a-slug/comments/7', 'articles:comments-destroy',
             {'article_slug': 'a-slug', 'comment_pk': '7'}),
            ('/api/tags', 'articles:tags-list', {}),
            ('/api/profiles/jake', 'profiles:profile-detail',
             {'username': 'jake'}),
            ('/api/profiles/jake/follow', 'profiles:profile-follow',
             {'username': 'jake'}),
            ('/api/user/', 'authentication:user-detail', {}),
            ('/api/users/', 'authentication:user-register', {}),
            ('/api/users/login/', 'authentication:user-login', {}),
        ]

        for path, view_name, kwargs in paths:
            with self.subTest(path=path):
                match = resolve(path)
                self.assertEqual(match.view_name, view_name)
                self.assertEqual(match.kwargs, kwargs)

    def test_article_routes_accept_a_trailing_slash(self):
        for path in (
            '/api/articles',
            '/api/articles/feed',
            '/api/articles/a-slug',
            '/api/articles/a-slug/favorite',
            '/api/articles/a-slug/comments',
            '/api/articles/a-slug/comments/7',
            '/api/tags',
        ):
            with self.subTest(path=path):
                bare, slashed = resolve(path), resolve(path + '/')
                self.assertEqual(slashed.view_name, bare.view_name)
                self.assertEqual(slashed.kwargs, bare.kwargs)

    def test_reversed_paths_have_no_trailing_slash(self):
        self.assertEqual(reverse('articles:article-list'), '/api/articles')
        self.assertEqual(
            reverse('articles:article-detail', kwargs={'slug': 'a-slug'}),
            '/api/articles/a-slug'
        )

    def test_unrelated_paths_do_not_match(self):
        for path in (
            '/api/a-slug',
            '/api/feed',
            '/api/a-slug/favorite',
            '/api/a-slug/comments',
            '/api/a-slug/comments/7',
            '/api/not-a-feed',
            '/api/users/tags',
            '/api/profiles/jake/comments',
            '/api/profiles/jake/favorite',
            '/api/articles/feed.json',
            '/api/articles/a-slug/tags',
        ):
            with self.subTest(path=path):
                with self.assertRaises(Resolver404):
                    resolve(path)


class ArticleRequestTests(APITestCase):
    def setUp(self):
        self.author = create_user('jake')
        self.reader = create_user('anne')
        self.article = Article.objects.create(
            slug='a-slug', title='A title', description='About', body='Text',
            author=self.author.profile
        )
        # Sign-in isn't what these tests cover, so skip it.
        self.client.force_authenticate(user=self.reader)

    def test_list_and_retrieve(self):
        self.client.force_authenticate(user=None)

        response = self.client.get('/api/articles')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [a['slug'] for a in response.json()['articles']], ['a-slug']
        )

        response = self.client.get('/api/articles/a-slug')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['slug'], 'a-slug')

    def test_create_with_and_without_a_trailing_slash(self):
        for path in ('/api/articles', '/api/articles/'):
            with self.subTest(path=path):
                response = self.client.post(path, {'article': {
                    'title': 'New', 'description': 'About', 'body': 'Text',
                    'tagList': ['django'],
                }}, format='json')
                self.assertEqual(response.status_code, 201)
                self.assertTrue(
                    Article.objects.filter(slug=response.data['slug']).exists()
                )

    def test_update(self):
        self.client.force_authenticate(user=self.author)
        response = self.client.put(
            '/api/articles/a-slug', {'article': {'title': 'Changed'}},
            format='json'
        )
        self.assertEqual(response.status_code, 200)
        self.article.refresh_from_db()
        self.assertEqual(self.article.title, 'Changed')

    def test_favorite_and_unfavorite(self):
        response = self.client.post('/api/articles/a-slug/favorite')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(self.reader.profile.has_favorited(self.article))

        response = self.client.delete('/api/articles/a-slug/favorite')
        self.assertEqual(response.status_code, 200)
        self.assertFalse(self.reader.profile.has_favorited(self.article))

    def test_comments(self):
        response = self.client.post(
            '/api/articles/a-slug/comments', {'comment': {'body': 'Nice'}},
            format='json'
        )
        self.assertEqual(response.status_code, 201)

        response = self.client.get('/api/articles/a-slug/comments')
        self.assertEqual(response.status_code, 200)
        self.assertEqual([c['body'] for c in response.data], ['Nice'])

        pk = response.data[0]['id']
        response = self.client.delete('/api/articles/a-slug/comments/%d' % pk)
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Comment.objects.exists())

    def test_feed_requires_sign_in(self):
        # An article lookup would answer 404 here instead.
        self.client.force_authenticate(user=None)
        response = self.client.get('/api/articles/feed')
        self.assertEqual(response.status_code, 401)

    def test_tags(self):
        Tag.objects.create(tag='django', slug='django')
        response = self.client.get('/api/tags')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {'tags': ['django']})


class ArticleResponseTests(APITestCase):
    article_keys = {
        'author', 'body', 'createdAt', 'description', 'favorited',
        'favoritesCount', 'slug', 'tagList', 'title', 'updatedAt',
    }

    def setUp(self):
        self.author = create_user('jake')
        self.reader = create_user('anne')
        self.client.force_authenticate(user=self.reader)

    def create_article(self, slug, author=None):
        return Article.objects.create(
            slug=slug, title=slug, description='About', body='Text',
            author=(author or self.author).profile
        )

    def get(self, path, **params):
        response = self.client.get(path, params)
        self.assertEqual(response.status_code, 200)
        return response.json()

    def get_slugs(self, path, **params):
        return [a['slug'] for a in self.get(path, **params)['articles']]

    def test_single_article(self):
        self.create_article('one')

        for name, method, path, data in (
            ('retrieve', 'get', '/api/articles/one', None),
            ('favorite', 'post', '/api/articles/one/favorite', None),
            ('unfavorite', 'delete', '/api/articles/one/favorite', None),
            ('create', 'post', '/api/articles', {'article': {
                'title': 'New', 'description': 'About', 'body': 'Text',
            }}),
        ):
            with self.subTest(name):
                response = getattr(self.client, method)(
                    path, data, format='json'
                )
                body = response.json()
                self.assertEqual(list(body), ['article'])
                self.assertEqual(set(body['article']), self.article_keys)

        self.client.force_authenticate(user=self.author)
        body = self.client.put(
            '/api/articles/one', {'article': {'body': 'New'}}, format='json'
        ).json()
        self.assertEqual(list(body), ['article'])
        self.assertEqual(body['article']['body'], 'New')

    def test_empty_lists(self):
        for path in ('/api/articles', '/api/articles/feed'):
            with self.subTest(path=path):
                self.assertEqual(
                    self.get(path), {'articles': [], 'articlesCount': 0}
                )

    def test_list_and_feed_shape(self):
        self.create_article('one')
        self.reader.profile.follow(self.author.profile)

        for path in ('/api/articles', '/api/articles/feed'):
            with self.subTest(path=path):
                body = self.get(path)
                self.assertEqual(set(body), {'articles', 'articlesCount'})
                self.assertEqual(body['articlesCount'], 1)
                # The spec leaves the body out of lists.
                self.assertEqual(
                    set(body['articles'][0]), self.article_keys - {'body'}
                )
                self.assertTrue(body['articles'][0]['author']['following'])

    def test_paging(self):
        for number in range(25):
            self.create_article('n%d' % number)
        self.reader.profile.follow(self.author.profile)

        newest_first = ['n%d' % number for number in reversed(range(25))]
        for path in ('/api/articles', '/api/articles/feed'):
            for params, slugs in (
                ({}, newest_first[:20]),
                ({'limit': 10}, newest_first[:10]),
                ({'limit': 10, 'offset': 20}, newest_first[20:]),
                ({'offset': 25}, []),
                ({'offset': 10 ** 30}, []),
                ({'limit': 10 ** 30}, newest_first),
                ({'limit': 0, 'offset': -1}, newest_first[:20]),
                ({'limit': 'x', 'offset': 'x'}, newest_first[:20]),
            ):
                with self.subTest(path=path, params=params):
                    self.assertEqual(self.get_slugs(path, **params), slugs)
                    self.assertEqual(
                        self.get(path, **params)['articlesCount'], 25
                    )

    def test_limit_has_a_maximum(self):
        for number in range(101):
            self.create_article('n%d' % number)

        self.assertEqual(len(self.get_slugs('/api/articles', limit=500)), 100)

    def test_list_shows_new_articles(self):
        # Paging hides the stale list, because it reads a slice of the class's
        # queryset and not the queryset itself.
        with mock.patch.object(ArticleViewSet, 'pagination_class', None):
            self.assertEqual(self.get('/api/articles'), {'articles': []})
            self.create_article('one')
            self.assertEqual(self.get_slugs('/api/articles'), ['one'])

    def test_filters(self):
        one = self.create_article('one')
        self.create_article('two', author=self.reader)
        one.tags.add(Tag.objects.create(tag='django', slug='django'))
        self.reader.profile.favorite(one)

        for params in (
            {'author': 'jake'}, {'tag': 'django'}, {'favorited': 'anne'}
        ):
            with self.subTest(params=params):
                body = self.get('/api/articles', **params)
                self.assertEqual(body['articles'][0]['slug'], 'one')
                self.assertEqual(body['articlesCount'], 1)

    def test_feed_has_only_followed_authors(self):
        self.create_article('own', author=self.reader)
        self.create_article('stranger', author=create_user('zoe'))
        self.create_article('followed')
        self.reader.profile.follow(self.author.profile)

        self.assertEqual(self.get_slugs('/api/articles/feed'), ['followed'])

    def test_comments_are_wrapped_and_not_paged(self):
        article = self.create_article('one')
        path = '/api/articles/one/comments'
        self.assertEqual(self.get(path), {'comments': []})

        response = self.client.post(
            path, {'comment': {'body': 'Nice'}}, format='json'
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(list(response.json()), ['comment'])
        self.assertEqual(response.json()['comment']['body'], 'Nice')

        for _ in range(24):
            Comment.objects.create(
                article=article, author=self.reader.profile, body='More'
            )
        body = self.get(path)
        self.assertEqual(list(body), ['comments'])
        self.assertEqual(len(body['comments']), 25)

    def test_comments_when_signed_out(self):
        self.create_article('one')
        self.client.force_authenticate(user=None)
        self.assertEqual(
            self.get('/api/articles/one/comments'), {'comments': []}
        )

        response = self.client.get('/api/articles/nope/comments')
        self.assertEqual(response.status_code, 404)
        self.assertEqual(
            response.json(), {'errors': {'article': ['not found']}}
        )

    def test_tags_are_not_wrapped_twice(self):
        Tag.objects.create(tag='django', slug='django')
        self.assertEqual(self.get('/api/tags'), {'tags': ['django']})


class ArticleSlugTests(APITestCase):
    def setUp(self):
        self.client.force_authenticate(user=create_user('jake'))

    def create(self, **fields):
        response = self.client.post('/api/articles', {'article': dict({
            'title': 'A title', 'description': 'About', 'body': 'Text',
        }, **fields)}, format='json')
        self.assertEqual(response.status_code, 201)
        return response.json()['article']['slug']

    def test_client_cannot_choose_the_slug(self):
        slug = self.create(slug='feed')
        self.assertRegex(slug, r'^a-title-\w{6}$')

        response = self.client.put(
            '/api/articles/' + slug,
            {'article': {'slug': 'feed', 'title': 'Changed'}}, format='json'
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['article']['slug'], slug)

    def test_every_title_gives_an_article_that_opens(self):
        for title in ('feed', 'سلام', '!!!', 'a' * 255, 'a ' * 127 + 'a'):
            with self.subTest(title=title):
                response = self.client.get(
                    '/api/articles/' + self.create(title=title)
                )
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()['article']['title'], title)


class ArticleErrorTests(APITestCase):
    def setUp(self):
        self.client.force_authenticate(user=create_user('jake'))

    def test_validation(self):
        for field in ('title', 'description', 'body'):
            with self.subTest(field=field):
                article = {'title': 'T', 'description': 'D', 'body': 'B'}
                article[field] = ''
                response = self.client.post(
                    '/api/articles', {'article': article}, format='json'
                )
                self.assertEqual(response.status_code, 422)
                self.assertEqual(
                    response.json(), {'errors': {field: ["can't be blank"]}}
                )

    def test_title_that_is_too_long(self):
        response = self.client.post('/api/articles', {'article': {
            'title': 'a' * 256, 'description': 'About', 'body': 'Text',
        }}, format='json')
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), {'errors': {
            'title': ['is too long (maximum is 255 characters)']
        }})

    def test_not_found(self):
        Article.objects.create(
            slug='one', title='One', body='Text',
            author=User.objects.get().profile
        )
        for method, path, key in (
            ('get', '/api/articles/nope', 'article'),
            ('put', '/api/articles/nope', 'article'),
            ('post', '/api/articles/nope/favorite', 'article'),
            ('delete', '/api/articles/nope/favorite', 'article'),
            ('get', '/api/articles/nope/comments', 'article'),
            ('post', '/api/articles/nope/comments', 'article'),
            ('delete', '/api/articles/nope/comments/1', 'article'),
            ('delete', '/api/articles/one/comments/1', 'comment'),
            ('get', '/api/profiles/nope', 'profile'),
            ('post', '/api/profiles/nope/follow', 'profile'),
            ('delete', '/api/profiles/nope/follow', 'profile'),
        ):
            with self.subTest(method=method, path=path):
                response = getattr(self.client, method)(path)
                self.assertEqual(response.status_code, 404)
                self.assertEqual(
                    response.json(), {'errors': {key: ['not found']}}
                )

    def test_sign_in_required(self):
        self.client.force_authenticate(user=None)
        for method, path in (
            ('get', '/api/articles/feed'),
            ('post', '/api/articles'),
            ('post', '/api/profiles/jake/follow'),
        ):
            with self.subTest(path=path):
                response = getattr(self.client, method)(path)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(
                    response.json(), {'errors': {'token': ['is missing']}}
                )

    def test_forbidden(self):
        author = create_user('anne').profile
        article = Article.objects.create(
            slug='one', title='One', body='Text', author=author
        )
        comment = Comment.objects.create(
            article=article, author=author, body='Nice'
        )
        for path, key in (
            ('/api/articles/one', 'article'),
            ('/api/articles/one/comments/%d' % comment.pk, 'comment'),
        ):
            with self.subTest(path=path):
                response = self.client.delete(path)
                self.assertEqual(response.status_code, 403)
                self.assertEqual(
                    response.json(), {'errors': {key: ['forbidden']}}
                )

    def test_method_not_allowed(self):
        response = self.client.patch('/api/user')
        self.assertEqual(response.status_code, 405)
        self.assertEqual(list(response.json()['errors']), ['detail'])
