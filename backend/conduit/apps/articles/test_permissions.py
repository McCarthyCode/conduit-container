from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APITestCase

from conduit.apps.authentication.models import User

from .models import Article, Comment, Tag


def create_user(username, **extra):
    user = User.objects.create_user(username, username + '@example.com')

    # The profile table's foreign key follows AUTH_USER_MODEL. While that isn't
    # the app's own `User`, the key needs a row with the same id over there.
    auth_user_model = get_user_model()
    if auth_user_model is not User:
        auth_user_model.objects.create(pk=user.pk, username=username)

    for name, value in extra.items():
        setattr(user, name, value)
    user.save()

    return user


class PermissionTestCase(APITestCase):
    def setUp(self):
        self.author = create_user('jake')
        self.reader = create_user('anne')
        self.admin = create_user('root', is_staff=True, is_superuser=True)

        self.article = self.create_article('a-slug')
        self.other_article = self.create_article('b-slug')
        self.comment = Comment.objects.create(
            article=self.article, author=self.reader.profile, body='Nice'
        )

    def create_article(self, slug):
        return Article.objects.create(
            slug=slug, title='A title', description='About', body='Text',
            author=self.author.profile
        )

    def request(self, method, url, user, data=None):
        # Sign-in isn't what these tests cover, so skip it.
        self.client.force_authenticate(user=user)
        return getattr(self.client, method)(url, data, format='json')


class ArticlePermissionTests(PermissionTestCase):
    def url(self, slug='a-slug'):
        return reverse('articles:article-detail', kwargs={'slug': slug})

    def update(self, user, slug='a-slug', **fields):
        return self.request(
            'put', self.url(slug), user,
            {'article': fields or {'title': 'Changed'}}
        )

    def delete(self, user, slug='a-slug'):
        return self.request('delete', self.url(slug), user)

    def test_anyone_can_read(self):
        for user in (None, self.reader, self.author):
            with self.subTest(user=user):
                response = self.request('get', self.url(), user)
                self.assertEqual(response.status_code, 200)

    def test_author_can_update(self):
        response = self.update(self.author)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['title'], 'Changed')
        self.article.refresh_from_db()
        self.assertEqual(self.article.title, 'Changed')

    def test_only_the_author_can_update(self):
        for user in (self.reader, self.admin):
            with self.subTest(user=user):
                self.assertEqual(self.update(user).status_code, 403)
        self.assertIn(self.update(None).status_code, (401, 403))

        self.article.refresh_from_db()
        self.assertEqual(self.article.title, 'A title')

    def test_update_checks_the_author_before_the_data(self):
        response = self.update(self.reader, title='')
        self.assertEqual(response.status_code, 403)

    def test_update_keeps_the_author(self):
        response = self.update(
            self.author, title='Changed', author={'username': 'anne'}
        )
        self.assertEqual(response.status_code, 200)
        self.article.refresh_from_db()
        self.assertEqual(self.article.author, self.author.profile)

    def test_author_can_delete(self):
        self.article.tags.add(Tag.objects.create(tag='django', slug='django'))
        self.reader.profile.favorite(self.article)

        response = self.delete(self.author)
        self.assertEqual(response.status_code, 204)
        self.assertEqual(response.content, b'')

        # Its comments go with it. Other articles, tags and people stay.
        self.assertEqual(Article.objects.get(), self.other_article)
        self.assertFalse(Comment.objects.exists())
        self.assertTrue(Tag.objects.filter(tag='django').exists())
        self.assertTrue(User.objects.filter(pk=self.reader.pk).exists())
        self.assertEqual(
            self.request('get', self.url(), None).status_code, 404
        )

    def test_only_the_author_can_delete(self):
        for user in (self.reader, self.admin):
            with self.subTest(user=user):
                self.assertEqual(self.delete(user).status_code, 403)
        self.assertIn(self.delete(None).status_code, (401, 403))

        self.assertTrue(Article.objects.filter(slug='a-slug').exists())

    def test_unknown_article(self):
        self.assertEqual(
            self.update(self.author, slug='no-slug').status_code, 404
        )
        self.assertEqual(
            self.delete(self.author, slug='no-slug').status_code, 404
        )


class CommentPermissionTests(PermissionTestCase):
    def delete(self, user, slug='a-slug', pk=None):
        return self.request('delete', reverse(
            'articles:comments-destroy',
            kwargs={'article_slug': slug, 'comment_pk': pk or self.comment.pk}
        ), user)

    def test_author_can_delete(self):
        response = self.delete(self.reader)
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Comment.objects.exists())

    def test_only_the_author_can_delete(self):
        # `self.author` wrote the article, not the comment.
        for user in (self.author, self.admin):
            with self.subTest(user=user):
                self.assertEqual(self.delete(user).status_code, 403)
        self.assertIn(self.delete(None).status_code, (401, 403))

        self.assertTrue(Comment.objects.exists())

    def test_must_belong_to_the_article_in_the_url(self):
        for slug in ('b-slug', 'no-slug'):
            with self.subTest(slug=slug):
                response = self.delete(self.reader, slug=slug)
                self.assertEqual(response.status_code, 404)

        self.assertTrue(Comment.objects.exists())

    def test_unknown_comment(self):
        response = self.delete(self.reader, pk=self.comment.pk + 1)
        self.assertEqual(response.status_code, 404)
