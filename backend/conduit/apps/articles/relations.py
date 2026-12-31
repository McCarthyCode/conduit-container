from rest_framework import serializers

from .models import Tag


class TagRelatedField(serializers.RelatedField):
    # The frontend prints these after the field name, as in "tagList can't have
    # a blank tag".
    default_error_messages = {
        'invalid': "can't have a tag that isn't text",
        'blank': "can't have a blank tag",
        'max_length': (
            "can't have a tag longer than {max_length} characters"
        ),
    }

    def get_queryset(self):
        return Tag.objects.all()

    def to_internal_value(self, data):
        # PostgreSQL can't store a null character.
        if not isinstance(data, str) or '\x00' in data:
            self.fail('invalid')

        name = data.strip()
        if not name:
            self.fail('blank')

        # Tags that differ only in case share a slug, and slugs are unique.
        slug = name.lower()

        # Check the slug and not the name, because its column is the shorter
        # one and a few letters, such as 'İ', get longer in lower case.
        max_length = Tag._meta.get_field('slug').max_length
        if len(slug) > max_length:
            self.fail('max_length', max_length=max_length)

        tag, created = self.get_queryset().get_or_create(
            slug=slug, defaults={'tag': name}
        )

        return tag

    def to_representation(self, value):
        return value.tag
