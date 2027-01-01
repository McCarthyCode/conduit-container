import os
from datetime import datetime, timedelta
from unittest import mock

import jwt

from django.conf import settings
from django.test import TestCase

from .models import User


class UserManagerTests(TestCase):
    def test_new_user_has_no_special_rights(self):
        user = User.objects.create_user('ann', 'ann@example.com', 'a-password')

        self.assertTrue(user.is_active)
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)

    def test_password_is_stored_as_a_hash(self):
        User.objects.create_user('ann', 'ann@example.com', 'a-password')

        user = User.objects.get()
        self.assertNotIn('a-password', user.password)
        self.assertTrue(user.check_password('a-password'))
        self.assertFalse(user.check_password('another-password'))

    def test_name_and_email_are_required(self):
        for username, email in ((None, 'ann@example.com'), ('ann', None)):
            with self.subTest(username=username, email=email):
                with self.assertRaises(TypeError):
                    User.objects.create_user(username, email, 'a-password')

        self.assertFalse(User.objects.exists())

    def test_superuser(self):
        User.objects.create_superuser('root', 'root@example.com', 'a-password')

        user = User.objects.get()
        self.assertTrue(user.is_staff)
        self.assertTrue(user.is_superuser)

    def test_superuser_password_from_the_environment(self):
        with mock.patch.dict(os.environ, DJANGO_SUPERUSER_PASSWORD='from-env'):
            user = User.objects.create_superuser(
                'root', 'root@example.com', None
            )

        self.assertTrue(user.check_password('from-env'))


class TokenTests(TestCase):
    def test_expires_after_about_60_days(self):
        user = User.objects.create_user('ann', 'ann@example.com')

        payload = jwt.decode(
            user.token, settings.SECRET_KEY, algorithms=['HS256']
        )
        self.assertAlmostEqual(
            datetime.fromtimestamp(payload['exp']),
            datetime.now() + timedelta(days=60),
            # The server's time zone shifts it by a few hours.
            delta=timedelta(days=1)
        )
