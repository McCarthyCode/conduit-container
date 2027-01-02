import io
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
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['following'])

    def test_rejects_a_taken_email_whatever_the_domain_case(self):
        self.sign_up()

        response = self.sign_up('ann2', 'ann@EXAMPLE.com')
        self.assertEqual(response.status_code, 409)
        self.assertEqual(
            response.json(), {'errors': {'email': ['has already been taken']}}
        )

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
        self.assertEqual(response.status_code, 401)
        self.assertEqual(
            response.json(), {'errors': {'credentials': ['invalid']}}
        )

    def test_unknown_email(self):
        response = self.log_in('nobody@example.com')
        self.assertEqual(response.status_code, 401)
        self.assertEqual(
            response.json(), {'errors': {'credentials': ['invalid']}}
        )

    def test_ignores_a_stale_token(self):
        response = self.log_in(HTTP_AUTHORIZATION='Token dummy-token')
        self.assertEqual(response.status_code, 200)


class ValidationTests(AuthenticationTestCase):
    def test_sign_up(self):
        for field, value, message in (
            ('username', '', "can't be blank"),
            ('username', None, "can't be blank"),
            ('email', '', "can't be blank"),
            ('email', 'ann@', 'is invalid'),
            ('password', '', "can't be blank"),
            ('password', 'short7c',
             'is too short (minimum is 8 characters)'),
        ):
            with self.subTest(field=field, value=value):
                user = {
                    'username': 'ann', 'email': 'ann@example.com',
                    'password': self.password, field: value,
                }
                response = self.client.post(
                    '/api/users', {'user': user}, format='json'
                )
                self.assertEqual(response.status_code, 422)
                self.assertEqual(
                    response.json(), {'errors': {field: [message]}}
                )

    def test_sign_up_without_data(self):
        response = self.client.post('/api/users', {}, format='json')
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), {'errors': {
            'username': ["can't be blank"],
            'email': ["can't be blank"],
            'password': ["can't be blank"],
        }})

    def test_taken_and_blank_together(self):
        self.sign_up()
        response = self.client.post('/api/users', {'user': {
            'username': 'ann', 'email': '', 'password': self.password,
        }}, format='json')
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), {'errors': {
            'username': ['has already been taken'],
            'email': ["can't be blank"],
        }})

    def test_log_in(self):
        for user, field, message in (
            ({'email': '', 'password': 'x'}, 'email', "can't be blank"),
            ({'email': 'ann', 'password': 'x'}, 'email', 'is invalid'),
            ({'email': 'ann@example.com'}, 'password', "can't be blank"),
        ):
            with self.subTest(user=user):
                response = self.client.post(
                    '/api/users/login', {'user': user}, format='json'
                )
                self.assertEqual(response.status_code, 422)
                self.assertEqual(
                    response.json(), {'errors': {field: [message]}}
                )

    def test_malformed_json(self):
        response = self.client.post(
            '/api/users', '{', content_type='application/json'
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(list(response.json()['errors']), ['detail'])


class PasswordLengthTests(AuthenticationTestCase):
    too_short = {
        'errors': {'password': ['is too short (minimum is 8 characters)']}
    }

    def update(self, token, **fields):
        return self.client.put(
            '/api/user', {'user': fields}, format='json',
            HTTP_AUTHORIZATION='Token ' + token
        )

    def test_shorter_than_the_minimum(self):
        token = self.sign_up().data['user']['token']
        # Characters count, not bytes: the second one is 14 bytes long. Spaces
        # at either end are trimmed, so they don't count.
        for password in ('short7c', '\u043f' * 7, ' short7c '):
            with self.subTest(password=password):
                response = self.client.post('/api/users', {'user': {
                    'username': 'bob', 'email': 'bob@example.com',
                    'password': password,
                }}, format='json')
                self.assertEqual(response.status_code, 422)
                self.assertEqual(response.json(), self.too_short)

                response = self.update(token, password=password, bio='Hi')
                self.assertEqual(response.status_code, 422)
                self.assertEqual(response.json(), self.too_short)

        self.assertFalse(User.objects.filter(username='bob').exists())
        self.assertEqual(self.log_in().status_code, 200)
        self.assertIsNone(self.get_user(token).json()['user']['bio'])

    def test_only_spaces_is_blank(self):
        token = self.sign_up().data['user']['token']
        blank = {'errors': {'password': ["can't be blank"]}}

        response = self.client.post('/api/users', {'user': {
            'username': 'bob', 'email': 'bob@example.com', 'password': ' ' * 8,
        }}, format='json')
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), blank)

        response = self.update(token, password=' ' * 8)
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), blank)

    def test_long_enough_with_any_characters(self):
        token = self.sign_up().data['user']['token']
        for number, password in enumerate((
            'bonjour1', '11111111', '\u043f' * 8, '\U0001f600' * 8,
            'four word pass phrase', 'a' * 64, 'a' * 1000,
        )):
            with self.subTest(password=password):
                name = 'user%d' % number
                email = name + '@example.com'
                response = self.client.post('/api/users', {'user': {
                    'username': name, 'email': email, 'password': password,
                }}, format='json')
                self.assertEqual(response.status_code, 201)
                self.assertEqual(self.log_in(email, password).status_code, 200)

                response = self.update(token, password=password)
                self.assertEqual(response.status_code, 200)
                token = response.json()['user']['token']
                response = self.log_in(password=password)
                self.assertEqual(response.status_code, 200)

    def test_existing_short_password_still_works(self):
        # Made without the API, like an account from before the minimum.
        User.objects.create_user('ann', 'ann@example.com', 'pw')

        response = self.log_in(password='pw')
        self.assertEqual(response.status_code, 200)
        response = self.update(
            response.json()['user']['token'], username='anna', bio='Hi'
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['user']['bio'], 'Hi')
        self.assertEqual(self.log_in(password='pw').status_code, 200)


class CurrentUserTests(AuthenticationTestCase):
    def setUp(self):
        self.token = self.sign_up().data['user']['token']

    def update(self, **fields):
        return self.client.put(
            '/api/user', {'user': fields}, format='json',
            HTTP_AUTHORIZATION='Token ' + self.token
        )

    def test_every_user_response_has_the_same_keys(self):
        self.update(bio='Hi', image='https://example.com/a.png')

        for name, response, bio in (
            ('sign up', self.sign_up('bob', 'bob@example.com'), None),
            ('log in', self.log_in(), 'Hi'),
            ('get', self.get_user(self.token), 'Hi'),
            ('update', self.update(), 'Hi'),
        ):
            with self.subTest(name):
                body = response.json()
                self.assertEqual(list(body), ['user'])
                self.assertEqual(
                    set(body['user']),
                    {'username', 'email', 'token', 'bio', 'image'}
                )
                self.assertEqual(body['user']['bio'], bio)

    def test_bio_and_image_are_saved_on_the_profile(self):
        image = 'https://example.com/a.png'
        response = self.update(bio='Hi', image=image)
        self.assertEqual(response.status_code, 200)

        user = self.get_user(self.token).json()['user']
        self.assertEqual((user['bio'], user['image']), ('Hi', image))
        profile = self.client.get('/api/profiles/ann').json()['profile']
        self.assertEqual((profile['bio'], profile['image']), ('Hi', image))

    def test_null_and_empty_clear_bio_and_image(self):
        for value in (None, ''):
            with self.subTest(value=value):
                self.update(bio='Hi', image='https://example.com/a.png')
                response = self.update(bio=value, image=value)
                self.assertEqual(response.status_code, 200)

                user = self.get_user(self.token).json()['user']
                self.assertIsNone(user['bio'])
                self.assertIsNone(user['image'])

    def test_update_leaves_other_fields_alone(self):
        self.update(bio='Hi', image='https://example.com/a.png')
        self.update(username='anna')

        user = self.get_user(self.token).json()['user']
        self.assertEqual(user['username'], 'anna')
        self.assertEqual(user['email'], 'ann@example.com')
        self.assertEqual(user['bio'], 'Hi')
        self.assertEqual(user['image'], 'https://example.com/a.png')

    def test_new_password_replaces_the_old_one(self):
        response = self.update(password='new-password')
        self.assertEqual(response.status_code, 200)
        self.assertNotIn('password', response.json()['user'])

        self.assertEqual(self.log_in().status_code, 401)
        self.assertEqual(self.log_in(password='new-password').status_code, 200)
        token = response.json()['user']['token']
        self.assertEqual(self.get_user(token).status_code, 200)

    def test_update_without_a_password_keeps_it(self):
        self.assertEqual(self.update(bio='Hi').status_code, 200)
        self.assertEqual(self.log_in().status_code, 200)

    def test_empty_password_is_rejected(self):
        for password in ('', '  ', None):
            with self.subTest(password=password):
                response = self.update(password=password, bio='Hi')
                self.assertEqual(response.status_code, 422)
                self.assertEqual(
                    response.json(),
                    {'errors': {'password': ["can't be blank"]}}
                )
                self.assertEqual(self.log_in().status_code, 200)
                self.assertIsNone(
                    self.get_user(self.token).json()['user']['bio']
                )

    def test_invalid_update_keeps_the_password(self):
        response = self.update(password='new-password', email='bad')
        self.assertEqual(response.status_code, 422)
        self.assertEqual(self.log_in().status_code, 200)

    def test_invalid_update_saves_nothing(self):
        for fields, status_code, errors in (
            ({'image': 'not a url'}, 422, {'image': ['is invalid']}),
            ({'image': 'https://example.com/' + 'a' * 181}, 422,
             {'image': ['is too long (maximum is 200 characters)']}),
            ({'email': None}, 422, {'email': ["can't be blank"]}),
            ({'username': 'bob'}, 409,
             {'username': ['has already been taken']}),
        ):
            with self.subTest(fields=fields):
                self.sign_up('bob', 'bob@example.com')
                response = self.update(bio='Hi', **fields)
                self.assertEqual(response.status_code, status_code)
                self.assertEqual(response.json(), {'errors': errors})
                self.assertIsNone(
                    self.get_user(self.token).json()['user']['bio']
                )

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
        key = settings.SECRET_KEY
        valid = jwt.decode(self.token, key, algorithms=['HS256'])
        user_id = valid['id']
        old = {name: valid[name] for name in ('id', 'exp')}
        tokens = {
            'placeholder': 'dummy-token',
            'not utf-8': '\xff',
            'wrong key': jwt.encode(valid, 'other').decode(),
            'expired': jwt.encode(dict(valid, exp=1), key).decode(),
            'no id': jwt.encode({}, key).decode(),
            'unknown user': jwt.encode(
                dict(valid, id=user_id + 1), key
            ).decode(),
            'from before sessions': jwt.encode(old, key).decode(),
            'null session': jwt.encode(
                dict(valid, session=None), key
            ).decode(),
            'wrong session': jwt.encode(
                dict(valid, session='\xe9'), key
            ).decode(),
        }
        for name, token in tokens.items():
            with self.subTest(name):
                response = self.get_user(token)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(list(response.data['errors']), ['token'])

    def test_deactivated_user(self):
        User.objects.update(is_active=False)

        self.assertEqual(self.get_user(self.token).status_code, 401)
        self.assertEqual(self.log_in().status_code, 401)


class SessionTests(AuthenticationTestCase):
    def setUp(self):
        self.token = self.sign_up().data['user']['token']
        self.other = self.log_in().data['user']['token']

    def update(self, token=None, **fields):
        response = self.client.put(
            '/api/user', {'user': fields}, format='json',
            HTTP_AUTHORIZATION='Token ' + (token or self.token)
        )
        self.assertEqual(response.status_code, 200)
        return response.data['user']['token']

    def assertSignedIn(self, *tokens):
        for token in tokens:
            self.assertEqual(self.get_user(token).status_code, 200)

    def assertSignedOut(self, *tokens):
        refused = self.get_user('dummy-token')
        for token in tokens:
            response = self.get_user(token)
            self.assertEqual(response.status_code, 401)
            self.assertEqual(response.json(), refused.json())
            self.assertEqual(
                response['WWW-Authenticate'], refused['WWW-Authenticate']
            )

    def test_new_password_ends_every_other_session(self):
        bob = self.sign_up('bob', 'bob@example.com').data['user']['token']
        new = self.update(password='new-password')

        self.assertSignedOut(self.other)
        self.assertSignedIn(self.token, new, bob)
        signed_in = self.log_in(password='new-password').data['user']['token']
        self.assertSignedIn(new, signed_in)

    def test_ended_session_is_refused_on_public_pages_too(self):
        self.update(password='new-password')
        response = self.client.get(
            '/api/articles', HTTP_AUTHORIZATION='Token ' + self.other
        )
        self.assertEqual(response.status_code, 401)

    def test_same_password_ends_every_other_session(self):
        new = self.update(password=self.password)
        self.assertSignedOut(self.other)
        self.assertSignedIn(self.token, new)

    def test_one_token_can_change_the_password_twice(self):
        first = self.update(password='new-password-1')
        second = self.update(password='new-password-2')
        self.assertSignedOut(self.other)
        self.assertSignedIn(self.token, first, second)

        third = self.update(second, password='new-password-3')
        self.assertSignedIn(self.token, first, second, third)

    def test_next_change_on_another_device_ends_the_kept_session(self):
        first = self.update(password='new-password-1')
        other = self.log_in(password='new-password-1').data['user']['token']
        self.assertSignedIn(self.token, first, other)

        new = self.update(other, password='new-password-2')
        self.assertSignedOut(self.token, first)
        self.assertSignedIn(other, new)

    def test_other_settings_do_not_revive_a_session(self):
        first = self.update(password='new-password-1')
        other = self.log_in(password='new-password-1').data['user']['token']
        self.update(other, bio='Hi')
        self.assertSignedIn(self.token, first, other)
        self.assertSignedOut(self.other)

    def test_other_settings_end_no_session(self):
        new = self.update(
            username='anna', email='anna@example.com', bio='Hi',
            image='https://example.com/a.png'
        )
        self.assertSignedIn(self.token, self.other, new)

    def test_signing_in_ends_no_session(self):
        new = self.log_in().data['user']['token']
        self.log_in(password='wrong')
        self.assertSignedIn(self.token, self.other, new)

    def test_password_set_outside_the_api_ends_every_session(self):
        new = self.update(password='new-password')
        with mock.patch('getpass.getpass', return_value='Chang3d-by-hand'):
            call_command(
                'changepassword', 'ann@example.com', stdout=io.StringIO()
            )
        self.assertSignedOut(self.token, self.other, new)

        token = self.log_in(password='Chang3d-by-hand').data['user']['token']
        self.assertSignedIn(token)
        user = User.objects.get()
        user.set_password('from-the-shell')
        user.save()
        self.assertSignedOut(token)

    def test_token_does_not_hold_the_password_hash(self):
        user = User.objects.get()
        payload = jwt.decode(
            self.token, settings.SECRET_KEY, algorithms=['HS256']
        )
        self.assertEqual(set(payload), {'id', 'session', 'sid', 'exp'})
        algorithm, iterations, salt, digest = user.password.split('$')
        for secret in (user.password, salt, digest):
            self.assertNotIn(secret, str(payload))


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


class ConcurrentUserUpdateTests(AuthenticationTestCase):
    def test_stale_settings_update_preserves_changed_password(self):
        from .serializers import UserSerializer

        user = User.objects.create_user('ann', 'ann@example.com', self.password)
        stale = User.objects.get(pk=user.pk)
        current = User.objects.get(pk=user.pk)
        current.set_password('new-password')
        current.kept_session = 'new-session'
        current.save()

        serializer = UserSerializer(stale, data={'bio': 'Updated'}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        serializer.save()

        current.refresh_from_db()
        self.assertTrue(current.check_password('new-password'))
        self.assertFalse(current.check_password(self.password))
        self.assertEqual(current.kept_session, 'new-session')
        self.assertEqual(current.profile.bio, 'Updated')
