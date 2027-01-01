from django.test import SimpleTestCase
from rest_framework.exceptions import ValidationError
from rest_framework.test import APITestCase

from conduit.apps.articles.models import Article, Comment
from conduit.apps.authentication.models import User

from .exceptions import core_exception_handler
from .serializers import TAKEN


class ValidationStatusTests(SimpleTestCase):
    def handle(self, detail):
        return core_exception_handler(ValidationError(detail), {})

    def test_409_only_when_every_value_is_taken(self):
        for errors, status_code in (
            ({'email': [TAKEN]}, 409),
            ({'email': [TAKEN], 'username': [TAKEN]}, 409),
            ({'email': [TAKEN], 'username': ['is invalid']}, 422),
            ({'email': [TAKEN, 'is invalid']}, 422),
            ({'email': ['is invalid']}, 422),
        ):
            with self.subTest(errors=errors):
                response = self.handle(errors)
                self.assertEqual(response.status_code, status_code)
                self.assertEqual(response.data, {'errors': errors})


class ErrorResponseTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user('ann', 'ann@example.com')
        self.client.force_authenticate(user=self.user)

    def assertErrors(self, response, status_code, errors):
        self.assertEqual(response.status_code, status_code)
        self.assertEqual(response.json(), {'errors': errors})

    def sign_up(self, **fields):
        return self.client.post('/api/users', {'user': dict({
            'username': 'bob', 'email': 'bob@example.com',
            'password': 'a-password',
        }, **fields)}, format='json')

    def test_taken_name_and_email(self):
        taken = ['has already been taken']
        self.assertErrors(
            self.sign_up(username='ann'), 409, {'username': taken}
        )
        self.assertErrors(
            self.sign_up(username='ann', email='ann@example.com'), 409,
            {'username': taken, 'email': taken}
        )

    def test_name_that_is_too_long(self):
        self.assertErrors(self.sign_up(username='a' * 256), 422, {
            'username': ['is too long (maximum is 255 characters)']
        })

    def test_article_without_its_fields(self):
        for data in ({}, {'article': {}}):
            with self.subTest(data=data):
                response = self.client.post(
                    '/api/articles', data, format='json'
                )
                self.assertEqual(response.status_code, 422)
                errors = response.json()['errors']
                for field in ('title', 'body'):
                    self.assertEqual(errors[field], ["can't be blank"])

    def test_comment_without_text(self):
        Article.objects.create(
            slug='one', title='One', body='Text', author=self.user.profile
        )
        for data in (
            {}, {'comment': {}}, {'comment': {'body': ''}},
            {'comment': {'body': '  '}}, {'comment': {'body': None}},
        ):
            with self.subTest(data=data):
                self.assertErrors(
                    self.client.post(
                        '/api/articles/one/comments', data, format='json'
                    ),
                    422, {'body': ["can't be blank"]}
                )
        self.assertFalse(Comment.objects.exists())

    def test_body_that_is_not_json(self):
        response = self.client.post(
            '/api/articles', 'title=One', content_type='text/plain'
        )
        self.assertEqual(response.status_code, 415)
        self.assertEqual(list(response.json()['errors']), ['detail'])
