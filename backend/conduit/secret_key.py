"""Reads the backend's private key, and refuses one that isn't private.

settings.py calls read_secret_key(). entrypoint.sh runs this file as a script
before anything else, so a container without a key stops straight away with only
the message in its log.
"""
import os
import sys

from django.core.exceptions import ImproperlyConfigured

# Long enough for a random key, and longer than any example value this project
# has shipped.
MIN_LENGTH = 32

MESSAGE = (
  "The backend needs its own private key to start. Set DJANGO_SECRET_KEY in .env "
  "to a random value of at least {} characters, then run: docker compose up -d. "
  'README.md ("Installation") has a command that makes a key.'
).format(MIN_LENGTH)


def read_secret_key(environ=os.environ):
  key = environ.get("DJANGO_SECRET_KEY", "")
  if len(key.strip()) < MIN_LENGTH:
    raise ImproperlyConfigured(MESSAGE)
  return key


if __name__ == "__main__":
  try:
    read_secret_key()
  except ImproperlyConfigured as error:
    sys.exit("ERROR: {}".format(error))
