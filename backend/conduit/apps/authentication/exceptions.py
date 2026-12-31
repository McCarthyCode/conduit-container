from rest_framework import status
from rest_framework.exceptions import APIException


class InvalidCredentials(APIException):
    """
    A wrong email or password. This isn't an `AuthenticationFailed`, because
    REST Framework turns that into a 403 on views that don't check tokens.
    """
    status_code = status.HTTP_401_UNAUTHORIZED
    default_detail = 'invalid'
    error_key = 'credentials'
    auth_header = 'Token'
