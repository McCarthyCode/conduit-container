from django.contrib.auth import get_user_model
from django.test import SimpleTestCase
from django.urls import Resolver404, resolve, reverse
from rest_framework.test import APITestCase

from conduit.apps.articles.models import Article, Comment, Tag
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
        self.assertEqual([a['slug'] for a in response.data], ['a-slug'])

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
        self.assertEqual(response.status_code, 201)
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
