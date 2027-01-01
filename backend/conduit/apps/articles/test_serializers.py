from django.utils.dateparse import parse_datetime
from rest_framework.test import APITestCase

from conduit.apps.authentication.models import User

from .models import Article, Comment


class SerializerTestCase(APITestCase):
    def setUp(self):
        self.author, self.reader, self.other = (
            User.objects.create_user(name, name + '@example.com')
            for name in ('jake', 'anne', 'zoe')
        )
        self.article = Article.objects.create(
            slug='a-slug', title='A title', description='About', body='Text',
            author=self.author.profile
        )

    def request(self, method, path, user, data=None):
        # Sign-in isn't what these tests cover, so skip it.
        self.client.force_authenticate(user=user)
        return getattr(self.client, method)(path, data, format='json')

    def get(self, path, user):
        response = self.request('get', path, user)
        self.assertEqual(response.status_code, 200)
        return response.json()


class ArticleSerializerTests(SerializerTestCase):
    def test_favorites(self):
        """Everyone sees the count, and only the reader's own `favorited`."""
        self.reader.profile.favorite(self.article)
        self.author.profile.favorite(self.article)

        for user, favorited in (
            (self.reader, True), (self.other, False), (None, False)
        ):
            with self.subTest(user=user):
                single = self.get('/api/articles/a-slug', user)['article']
                listed = self.get('/api/articles', user)['articles'][0]
                for article in (single, listed):
                    self.assertEqual(article['favorited'], favorited)
                    self.assertEqual(article['favoritesCount'], 2)

    def test_favoriting_answers_with_the_new_state(self):
        for method, favorited, count in (
            ('post', True, 1), ('post', True, 1), ('delete', False, 0)
        ):
            with self.subTest(method=method):
                article = self.request(
                    method, '/api/articles/a-slug/favorite', self.reader
                ).json()['article']
                self.assertEqual(article['favorited'], favorited)
                self.assertEqual(article['favoritesCount'], count)

    def test_author_is_the_signed_in_user(self):
        response = self.request('post', '/api/articles', self.reader, {
            'article': {
                'title': 'New', 'description': 'About', 'body': 'Text',
                'author': {'username': 'jake'},
            }
        })

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            response.json()['article']['author']['username'], 'anne'
        )
        article = Article.objects.get(title='New')
        self.assertEqual(article.author, self.reader.profile)

    def test_dates(self):
        before = self.get('/api/articles/a-slug', None)['article']
        after = self.request(
            'put', '/api/articles/a-slug', self.author,
            {'article': {'body': 'New'}}
        ).json()['article']

        self.assertEqual(after['createdAt'], before['createdAt'])
        self.assertGreater(
            parse_datetime(after['updatedAt']),
            parse_datetime(before['updatedAt'])
        )


class AuthorSerializerTests(SerializerTestCase):
    def test_following_depends_on_the_reader(self):
        self.reader.profile.follow(self.author.profile)
        Comment.objects.create(
            article=self.article, author=self.author.profile, body='Nice'
        )

        for user, following in (
            (self.reader, True), (self.other, False), (None, False)
        ):
            article = '/api/articles/a-slug'
            for name, profile in (
                ('profile', self.get('/api/profiles/jake', user)['profile']),
                ('article', self.get(article, user)['article']['author']),
                ('comment', self.get(
                    article + '/comments', user
                )['comments'][0]['author']),
            ):
                with self.subTest(user=user, name=name):
                    self.assertEqual(profile, {
                        'username': 'jake', 'bio': None, 'image': None,
                        'following': following,
                    })


class CommentSerializerTests(SerializerTestCase):
    def test_new_comment(self):
        response = self.request(
            'post', '/api/articles/a-slug/comments', self.reader,
            {'comment': {'body': 'Nice'}}
        )

        self.assertEqual(response.status_code, 201)
        saved = Comment.objects.get()
        self.assertEqual(saved.article, self.article)
        self.assertEqual(saved.author, self.reader.profile)

        comment = response.json()['comment']
        self.assertEqual(
            set(comment), {'id', 'author', 'body', 'createdAt', 'updatedAt'}
        )
        self.assertEqual(comment['id'], saved.pk)
        self.assertEqual(comment['author']['username'], 'anne')
        self.assertEqual(
            parse_datetime(comment['createdAt']), saved.created_at
        )

    def test_comments_of_another_article_are_left_out(self):
        other = Article.objects.create(
            slug='b-slug', title='B', body='Text', author=self.author.profile
        )
        for article in (self.article, other):
            Comment.objects.create(
                article=article, author=self.reader.profile, body=article.slug
            )

        comments = self.get('/api/articles/a-slug/comments', None)['comments']
        self.assertEqual([c['body'] for c in comments], ['a-slug'])
