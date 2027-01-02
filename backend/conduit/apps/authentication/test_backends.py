from rest_framework.test import APITestCase

from .models import User


class AuthorizationHeaderTests(APITestCase):
    def setUp(self):
        self.token = User.objects.create_user('ann', 'ann@example.com').token

    def get(self, path, header):
        return self.client.get(path, HTTP_AUTHORIZATION=header)

    def test_prefix_can_have_any_case(self):
        for prefix in ('Token', 'token', 'TOKEN'):
            with self.subTest(prefix=prefix):
                response = self.get('/api/user', prefix + ' ' + self.token)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()['user']['username'], 'ann')

    def test_other_headers_do_not_sign_in(self):
        for header in (
            '',
            'Token',
            self.token,
            'Bearer ' + self.token,
            'Token ' + self.token + ' more',
        ):
            with self.subTest(header=header):
                response = self.get('/api/user', header)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(
                    response.json(), {'errors': {'token': ['is missing']}}
                )
                # Not a refused token, so public pages still open.
                self.assertEqual(
                    self.get('/api/articles', header).status_code, 200
                )

    def test_a_401_names_the_scheme(self):
        wrong_login = {'user': {'email': 'ann@example.com', 'password': 'x'}}
        for name, response in (
            ('missing', self.client.get('/api/user')),
            ('refused', self.get('/api/user', 'Token dummy-token')),
            ('login', self.client.post(
                '/api/users/login', wrong_login, format='json'
            )),
        ):
            with self.subTest(name):
                self.assertEqual(response.status_code, 401)
                self.assertEqual(response['WWW-Authenticate'], 'Token')
