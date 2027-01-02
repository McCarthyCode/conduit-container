from rest_framework.test import APITestCase

from conduit.apps.articles.models import Article, Comment
from conduit.apps.authentication.models import User


class AccessTests(APITestCase):
    """What each request in the RealWorld spec needs: a user, or nothing."""

    def setUp(self):
        author = User.objects.create_user('jake', 'jake@example.com').profile
        article = Article.objects.create(
            slug='a-slug', title='A title', description='About', body='Text',
            author=author
        )
        Comment.objects.create(
            id=1, article=article, author=author, body='Nice'
        )

    def test_reading_needs_no_sign_in(self):
        for path in (
            '/api/articles',
            '/api/articles/a-slug',
            '/api/articles/a-slug/comments',
            '/api/profiles/jake',
            '/api/tags',
        ):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 200)

    def test_everything_else_needs_a_user(self):
        for method, path in (
            ('get', '/api/user'),
            ('put', '/api/user'),
            ('get', '/api/articles/feed'),
            ('post', '/api/articles'),
            ('put', '/api/articles/a-slug'),
            ('delete', '/api/articles/a-slug'),
            ('post', '/api/articles/a-slug/comments'),
            ('delete', '/api/articles/a-slug/comments/1'),
            ('post', '/api/articles/a-slug/favorite'),
            ('delete', '/api/articles/a-slug/favorite'),
            ('post', '/api/profiles/jake/follow'),
            ('delete', '/api/profiles/jake/follow'),
        ):
            with self.subTest(method=method, path=path):
                response = getattr(self.client, method)(path)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(
                    response.json(), {'errors': {'token': ['is missing']}}
                )

        self.assertEqual(Article.objects.count(), 1)
        self.assertEqual(Comment.objects.count(), 1)
