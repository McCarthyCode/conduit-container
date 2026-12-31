from django.test import SimpleTestCase, override_settings

from .exceptions import core_exception_handler


class ExceptionHandlerTests(SimpleTestCase):
    def handle_bug(self):
        try:
            raise RuntimeError('A bug')
        except RuntimeError as exc:
            return core_exception_handler(exc, {'request': None})

    def test_leaves_unexpected_exceptions_to_django(self):
        self.assertIsNone(self.handle_bug())

    @override_settings(DEBUG=True)
    def test_keeps_the_traceback_page_when_debugging(self):
        response = self.handle_bug()
        self.assertEqual(response.status_code, 500)
        self.assertIn(b'A bug', response.content)
