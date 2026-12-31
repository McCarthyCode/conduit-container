import os
import uuid

import jwt

from datetime import datetime, timedelta

from django.conf import settings
from django.contrib.auth.models import (
    AbstractBaseUser, BaseUserManager, PermissionsMixin
)
from django.db import models
from django.utils.crypto import constant_time_compare, salted_hmac

from conduit.apps.core.models import TimestampedModel


class UserManager(BaseUserManager):
    """
    Django requires that custom users define their own Manager class. By
    inheriting from `BaseUserManager`, we get a lot of the same code used by
    Django to create a `User` for free.

    All we have to do is override the `create_user` function which we will use
    to create `User` objects.
    """

    def create_user(self, username, email, password=None):
        """Create and return a `User` with an email, username and password."""
        if username is None:
            raise TypeError('Users must have a username.')

        if email is None:
            raise TypeError('Users must have an email address.')

        user = self.model(username=username, email=self.normalize_email(email))
        user.set_password(password)
        user.save()

        return user

    def create_superuser(self, username, email, password):
        """
        Create and return a `User` with superuser powers.

        Superuser powers means that this use is an admin that can do anything
        they want.
        """
        if password is None:
            password = os.environ.get('DJANGO_SUPERUSER_PASSWORD')

        user = self.create_user(username, email, password)
        user.is_superuser = True
        user.is_staff = True
        user.save()

        return user

class User(AbstractBaseUser, PermissionsMixin, TimestampedModel):
    username = models.CharField(db_index=True, max_length=255, unique=True)
    email = models.EmailField(db_index=True, unique=True)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)

    # Identifies the session that made the last password change, which stays
    # signed in. See `keep_session`. It can be null so that a release without
    # this field can still create users.
    kept_session = models.CharField(max_length=40, null=True, editable=False)

    # The session of the token that this user signed in with. A user loaded
    # without a token gets a new one with its first token.
    session_id = None

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['username']

    objects = UserManager()

    def __str__(self):
        return self.email

    @property
    def token(self):
        return self._generate_jwt_token()

    def get_full_name(self):
        return self.username

    def get_short_name(self):
        return self.username

    def keep_session(self):
        """
        Let the tokens of the current session outlive a password change. Call
        this after `set_password`, and save the user.
        """
        self.kept_session = self._get_kept_session_hash(self._get_session_id())

    def accepts_token(self, payload):
        """
        Tell whether a token was issued since the last password change, or
        belongs to the session that made that change.
        """
        is_current = constant_time_compare(
            payload.get('session', ''), self.get_session_auth_hash()
        )
        is_kept = constant_time_compare(
            self.kept_session or '',
            self._get_kept_session_hash(payload.get('sid'))
        )
        return is_current or is_kept

    def _get_session_id(self):
        if self.session_id is None:
            self.session_id = uuid.uuid4().hex
        return self.session_id

    def _get_kept_session_hash(self, session_id):
        # The password is part of it, so a password set anywhere else ends the
        # kept session too.
        return salted_hmac(
            'conduit.apps.authentication.models.User.kept_session',
            '%s%s' % (session_id, self.password)
        ).hexdigest()

    def _generate_jwt_token(self):
        dt = datetime.now() + timedelta(days=60)
        token = jwt.encode({
            'id': self.pk,
            # Ties the token to the current password. It is a keyed hash, so
            # it tells whoever reads the token nothing about the password.
            'session': self.get_session_auth_hash(),
            # Stays the same in every token that this session gets.
            'sid': self._get_session_id(),
            'exp': int(dt.strftime('%s'))
        }, settings.SECRET_KEY, algorithm='HS256')
        return token.decode('utf-8')
