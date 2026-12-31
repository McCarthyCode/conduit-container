import os
from unittest import mock

import jwt

from django.conf import settings
from django.core.management import call_command
from rest_framework.test import APITestCase

from conduit.apps.profiles.models import Profile

from .models import User


class AuthenticationTestCase(APITestCase):
    password = 'correct-horse'

    def sign_up(self, username='ann', email='ann@example.com', **extra):
        return self.client.post('/api/users', {'user': {
            'username': username, 'email': email, 'password': self.password,
        }}, format='json', **extra)

    def log_in(self, email='ann@example.com', password=None, **extra):
        return self.client.post('/api/users/login', {'user': {
            'email': email, 'password': password or self.password,
        }}, format='json', **extra)

    def get_user(self, token):
        return self.client.get(
            '/api/user', HTTP_AUTHORIZATION='Token ' + token
        )


class SignUpTests(AuthenticationTestCase):
    def test_creates_a_profile(self):
        self.assertEqual(self.sign_up().status_code, 201)

        profile = Profile.objects.get(user__username='ann')
        self.assertEqual(profile.user.email, 'ann@example.com')
        self.assertEqual(self.client.get('/api/profiles/ann').status_code, 200)

    def test_returns_a_working_token(self):
        user = self.sign_up().data['user']

        self.assertNotIn('password', user)
        response = self.get_user(user['token'])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['user']['username'], 'ann')

    def test_token_can_use_the_profile(self):
        self.sign_up('bob', 'bob@example.com')
        token = self.sign_up().data['user']['token']

        response = self.client.post(
            '/api/profiles/bob/follow', HTTP_AUTHORIZATION='Token ' + token
        )
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data['following'])

    def test_rejects_a_taken_email_whatever_the_domain_case(self):
        self.sign_up()

        response = self.sign_up('ann2', 'ann@EXAMPLE.com')
        self.assertEqual(response.status_code, 400)
        self.assertIn('email', response.data)

    def test_ignores_a_stale_token(self):
        response = self.sign_up(HTTP_AUTHORIZATION='Token dummy-token')
        self.assertEqual(response.status_code, 201)


class LoginTests(AuthenticationTestCase):
    def setUp(self):
        self.sign_up()

    def test_returns_a_working_token(self):
        response = self.log_in()
        self.assertEqual(response.status_code, 200)

        response = self.get_user(response.data['user']['token'])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['user']['email'], 'ann@example.com')

    def test_domain_case_does_not_matter(self):
        self.assertEqual(self.log_in('ann@EXAMPLE.com').status_code, 200)

    def test_wrong_password(self):
        response = self.log_in(password='wrong')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.data['non_field_errors'], ['Invalid email or password.']
        )

    def test_unknown_email(self):
        response = self.log_in('nobody@example.com')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            response.data['non_field_errors'], ['Invalid email or password.']
        )

    def test_ignores_a_stale_token(self):
        response = self.log_in(HTTP_AUTHORIZATION='Token dummy-token')
        self.assertEqual(response.status_code, 200)


class CurrentUserTests(AuthenticationTestCase):
    def setUp(self):
        self.token = self.sign_up().data['user']['token']

    def test_returns_a_token_that_keeps_working(self):
        token = self.get_user(self.token).data['user']['token']
        self.assertEqual(self.get_user(token).status_code, 200)

    def test_changed_email_can_sign_in(self):
        response = self.client.put(
            '/api/user', {'user': {'email': 'new@EXAMPLE.com'}},
            format='json', HTTP_AUTHORIZATION='Token ' + self.token
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.log_in('new@EXAMPLE.com').status_code, 200)

    def test_missing_token(self):
        self.assertEqual(self.client.get('/api/user').status_code, 401)

    def test_invalid_tokens(self):
        user_id = User.objects.get().pk
        key = settings.SECRET_KEY
        tokens = {
            'placeholder': 'dummy-token',
            'not utf-8': '\xff',
            'wrong key': jwt.encode({'id': user_id}, 'other').decode(),
            'expired': jwt.encode({'id': user_id, 'exp': 1}, key).decode(),
            'no id': jwt.encode({}, key).decode(),
            'unknown user': jwt.encode({'id': user_id + 1}, key).decode(),
        }
        for name, token in tokens.items():
            with self.subTest(name):
                response = self.get_user(token)
                self.assertEqual(response.status_code, 401)
                self.assertIn('detail', response.data)

    def test_deactivated_user(self):
        User.objects.update(is_active=False)

        self.assertEqual(self.get_user(self.token).status_code, 401)
        self.assertEqual(self.log_in().status_code, 400)


class UserModelTests(AuthenticationTestCase):
    def test_superuser_keeps_the_given_password(self):
        user = User.objects.create_superuser('root', 'root@example.com', 'pw')
        self.assertTrue(user.check_password('pw'))

    def test_superuser_has_no_default_password(self):
        with mock.patch.dict(os.environ):
            os.environ.pop('DJANGO_SUPERUSER_PASSWORD', None)
            user = User.objects.create_superuser(
                'root', 'root@example.com', None
            )
        self.assertFalse(user.has_usable_password())

    def test_migrations_match_the_models(self):
        # Exits with an error if a migration is missing.
        call_command(
            'makemigrations', 'authentication', 'profiles',
            check=True, dry_run=True, verbosity=0
        )
