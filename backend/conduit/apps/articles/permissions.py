from rest_framework import permissions


class IsAuthorOrReadOnly(permissions.IsAuthenticatedOrReadOnly):
    """
    Anyone can read, and only the author of an article or comment can change
    or delete it. This has no exception for staff or superusers.

    REST Framework runs the object check only from `get_object()`. A view that
    loads its object another way must call `check_object_permissions()`.
    """

    message = 'Only the author can do this.'

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True

        return obj.author.user == request.user
