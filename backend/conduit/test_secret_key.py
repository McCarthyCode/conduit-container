import os
import subprocess
import sys

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase

from conduit.secret_key import MESSAGE, MIN_LENGTH, read_secret_key

REFUSED = [
  None,
  "",
  " ",
  " " * MIN_LENGTH,
  "unsafe-dev-key",
  "unsafe-secret-key",
  "unsafe-secret-key".center(MIN_LENGTH),
  "k" * (MIN_LENGTH - 1),
]


def environ(key, **extra):
  env = dict(os.environ, **extra)
  env.pop("DJANGO_SECRET_KEY", None)
  if key is not None:
    env["DJANGO_SECRET_KEY"] = key
  return env


class SecretKeyTests(SimpleTestCase):
  def run_python(self, *args, **kwargs):
    process = subprocess.Popen(
      [sys.executable] + list(args), cwd=str(settings.BASE_DIR),
      stdout=subprocess.PIPE, stderr=subprocess.STDOUT, **kwargs
    )
    output = process.communicate()[0].decode()
    return process.returncode, output

  def test_refuses_a_key_that_is_not_private(self):
    for key in REFUSED:
      with self.subTest(key=key):
        with self.assertRaises(ImproperlyConfigured):
          read_secret_key(environ(key))

  def test_returns_a_private_key_unchanged(self):
    key = "k" * MIN_LENGTH
    self.assertEqual(read_secret_key(environ(key)), key)

  def test_settings_refuse_to_load_with_debug_on_or_off(self):
    for debug in ("True", "False"):
      with self.subTest(debug=debug):
        code, output = self.run_python(
          "-c", "import conduit.settings", env=environ("", DJANGO_DEBUG=debug)
        )
        self.assertNotEqual(code, 0)
        self.assertIn(MESSAGE, output)

  def test_startup_check_prints_only_the_message(self):
    code, output = self.run_python("-m", "conduit.secret_key", env=environ(""))
    self.assertEqual(code, 1)
    self.assertEqual(output.strip(), "ERROR: " + MESSAGE)

  def test_startup_check_accepts_a_private_key(self):
    code, output = self.run_python(
      "-m", "conduit.secret_key", env=environ("k" * MIN_LENGTH)
    )
    self.assertEqual((code, output), (0, ""))
