from rest_framework.exceptions import NotFound


class ArticleNotFound(NotFound):
    """For views that serve something else, so that the error names it."""
    error_key = 'article'
