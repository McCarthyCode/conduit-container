from django.conf.urls import url, include
from rest_framework.routers import DefaultRouter
from .views import (
    ArticleViewSet,
    ArticlesFavoriteAPIView,
    ArticlesFeedAPIView,
    CommentsListCreateAPIView,
    CommentsDestroyAPIView,
    TagListAPIView
)

app_name = 'articles'

# The frontend posts new articles to `/articles/` but calls every other route
# without a trailing slash, so each route accepts both forms.
router = DefaultRouter()
router.trailing_slash = '/?'
# The views don't take the `format` argument that suffix routes pass, and
# `articles/feed.json` would resolve to an article with the slug `feed`.
router.include_format_suffixes = False
router.register(r'articles', ArticleViewSet)

urlpatterns = [
    # Must come before the router, which would read `feed` as an article slug.
    url(r'^articles/feed/?$', ArticlesFeedAPIView.as_view(), name='articles-feed'),

    url(r'^', include(router.urls)),

    url(r'^articles/(?P<article_slug>[-\w]+)/favorite/?$', ArticlesFavoriteAPIView.as_view(), name='articles-favorite'),
    url(r'^articles/(?P<article_slug>[-\w]+)/comments/?$', CommentsListCreateAPIView.as_view(), name='comments-list-create'),
    url(r'^articles/(?P<article_slug>[-\w]+)/comments/(?P<comment_pk>\d+)/?$', CommentsDestroyAPIView.as_view(), name='comments-destroy'),
    url(r'^tags/?$', TagListAPIView.as_view(), name='tags-list'),
]
