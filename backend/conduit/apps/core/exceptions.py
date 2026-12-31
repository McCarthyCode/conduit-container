from rest_framework import status
from rest_framework.exceptions import (
    AuthenticationFailed, NotAuthenticated, ValidationError
)
from rest_framework.response import Response
from rest_framework.views import exception_handler

from .serializers import TAKEN


def core_exception_handler(exc, context):
    """
    Give every error the shape in the RealWorld spec:
    `{"errors": {"<key>": ["<message>", ...]}}`.
    """
    response = exception_handler(exc, context)

    # Not an API error but a bug. This is None, or REST Framework's HTML
    # traceback page if `DEBUG` is on.
    if not isinstance(response, Response):
        return response

    errors = response.data

    if isinstance(exc, ValidationError):
        if isinstance(errors, list):
            errors = {_get_resource_name(context): errors}
        response.status_code = _get_validation_status(errors)
    elif set(errors) == {'detail'}:
        key, message = _describe(exc, context, response)
        errors = {key: [message]}

    response.data = {'errors': errors}

    return response


def _describe(exc, context, response):
    """Return the key and the message for an error that isn't about a field."""
    key = getattr(exc, 'error_key', None)
    detail = response.data['detail']

    if isinstance(exc, NotAuthenticated):
        return 'token', 'is missing'
    if isinstance(exc, AuthenticationFailed):
        return 'token', detail
    if response.status_code == status.HTTP_404_NOT_FOUND:
        return key or _get_resource_name(context), 'not found'
    if response.status_code == status.HTTP_403_FORBIDDEN:
        return key or _get_resource_name(context), 'forbidden'

    return key or 'detail', detail


def _get_validation_status(errors):
    if errors and all(messages == [TAKEN] for messages in errors.values()):
        return status.HTTP_409_CONFLICT

    return status.HTTP_422_UNPROCESSABLE_ENTITY


def _get_resource_name(context):
    """Name what the view serves, such as `article`."""
    queryset = getattr(context.get('view'), 'queryset', None)

    if queryset is None:
        return 'detail'

    return queryset.model._meta.verbose_name
