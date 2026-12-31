from django.db import models, transaction

from conduit.apps.core.models import TimestampedModel


class Article(TimestampedModel):
    slug = models.SlugField(db_index=True, max_length=255, unique=True)
    title = models.CharField(db_index=True, max_length=255)

    description = models.TextField()
    body = models.TextField()

    # Every article must have an author. This will answer questions like "Who
    # gets credit for writing this article?" and "Who can edit this article?".
    # Unlike the `User` <-> `Profile` relationship, this is a simple foreign
    # key (or one-to-many) relationship. In this case, one `Profile` can have
    # many `Article`s.
    author = models.ForeignKey(
        'profiles.Profile', 
        on_delete=models.CASCADE, 
        related_name='articles'
    )

    tags = models.ManyToManyField(
        'articles.Tag',
        related_name='articles'
    )

    @property
    def ordered_tags(self):
        """The tags in the order they were given to `set_tags`."""
        rows = self.tags.through.objects.filter(article=self)

        return [row.tag for row in rows.select_related('tag').order_by('id')]

    def set_tags(self, tags):
        """Replace the tags. A repeated tag keeps its first position."""
        # The ids of the article's tag rows hold the order. `tags.set()` keeps
        # the rows that already exist, and adding several tags in one call
        # loses their order.
        with transaction.atomic():
            self.tags.clear()

            for tag in tags:
                self.tags.add(tag)

    def __str__(self):
        return self.title


class Comment(TimestampedModel):
    body = models.TextField()

    article = models.ForeignKey(
        'articles.Article', related_name='comments', on_delete=models.CASCADE
    )

    author = models.ForeignKey(
        'profiles.Profile', related_name='comments', on_delete=models.CASCADE
    )


class Tag(TimestampedModel):
    tag = models.CharField(max_length=255)
    slug = models.SlugField(db_index=True, unique=True)

    def __str__(self):
        return self.tag
