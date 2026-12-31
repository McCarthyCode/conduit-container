from django.core.validators import (
    EmailValidator, MaxLengthValidator, MinLengthValidator, URLValidator
)
from rest_framework.validators import UniqueValidator

BLANK = "can't be blank"
INVALID = 'is invalid'
TAKEN = 'has already been taken'
# The spec has no messages for these two.
TOO_LONG = 'is too long (maximum is %(limit_value)d characters)'
TOO_SHORT = 'is too short (minimum is %(limit_value)d characters)'


class SpecErrorMessagesMixin:
    """
    Use the RealWorld spec's validation messages. Clients print them after the
    field name, as in "email can't be blank".
    """

    def get_fields(self):
        fields = super().get_fields()

        for field in fields.values():
            field.error_messages.update(
                required=BLANK, blank=BLANK, null=BLANK, invalid=INVALID
            )
            for validator in field.validators:
                if isinstance(validator, UniqueValidator):
                    validator.message = TAKEN
                elif isinstance(validator, (EmailValidator, URLValidator)):
                    validator.message = INVALID
                elif isinstance(validator, MaxLengthValidator):
                    validator.message = TOO_LONG
                elif isinstance(validator, MinLengthValidator):
                    validator.message = TOO_SHORT

        return fields
