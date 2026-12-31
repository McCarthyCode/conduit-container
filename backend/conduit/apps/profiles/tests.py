from rest_framework.test import APITestCase

from conduit.apps.authentication.models import User


class ProfileResponseTests(APITestCase):
    def setUp(self):
        user = User.objects.create_user('anne', 'anne@example.com')
        User.objects.create_user('jake', 'jake@example.com')
        self.client.force_authenticate(user=user)

    def test_shape(self):
        for method, path, following in (
            ('get', '/api/profiles/jake', False),
            ('post', '/api/profiles/jake/follow', True),
            ('delete', '/api/profiles/jake/follow', False),
        ):
            with self.subTest(method=method):
                response = getattr(self.client, method)(path)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json(), {'profile': {
                    'username': 'jake', 'bio': None, 'image': None,
                    'following': following,
                }})

    def test_following_yourself(self):
        response = self.client.post('/api/profiles/anne/follow')
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), {
            'errors': {'profile': ['You can not follow yourself.']}
        })
