from django.contrib.auth import get_user_model, authenticate
from django.db import models, transaction
from rest_framework import serializers

from conduit.apps.core.serializers import SpecErrorMessagesMixin
from conduit.apps.profiles.models import Profile

from .exceptions import InvalidCredentials

User = get_user_model()

MIN_PASSWORD_LENGTH = 8


class NormalizedEmailField(serializers.EmailField):
    """
    Lowercase the domain, as `UserManager.create_user` does, before the
    uniqueness check runs and before sign-in looks the address up.
    """

    def to_internal_value(self, data):
        email = super().to_internal_value(data)
        return User.objects.normalize_email(email)


class UserModelSerializer(SpecErrorMessagesMixin, serializers.ModelSerializer):
    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        models.EmailField: NormalizedEmailField,
    }


class RegistrationSerializer(UserModelSerializer):
    password = serializers.CharField(
        write_only=True, min_length=MIN_PASSWORD_LENGTH
    )

    class Meta:
        model = User
        fields = ('username', 'email', 'password')

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'],
            password=validated_data['password']
        )
        return user


class LoginSerializer(SpecErrorMessagesMixin, serializers.Serializer):
    email = NormalizedEmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, data):
        # `USERNAME_FIELD` is the email, so that is what Django's
        # authentication backend expects as `username`.
        user = authenticate(username=data['email'], password=data['password'])
        if user is None:
            raise InvalidCredentials()

        return {'user': user}


class UserSerializer(UserModelSerializer):
    # The frontend saves the token from every response that carries the
    # signed-in user, so it has to be here too.
    token = serializers.CharField(read_only=True)
    password = serializers.CharField(
        write_only=True, required=False, min_length=MIN_PASSWORD_LENGTH
    )
    bio = serializers.CharField(
        source='profile.bio', required=False, allow_blank=True, allow_null=True
    )
    image = serializers.URLField(
        source='profile.image', required=False, allow_blank=True,
        allow_null=True, max_length=Profile._meta.get_field('image').max_length
    )

    class Meta:
        model = User
        fields = ('username', 'email', 'password', 'token', 'bio', 'image')

    @transaction.atomic
    def update(self, instance, validated_data):
        # The instance was read during authentication, before this transaction.
        # Reload under a lock so a concurrent password change cannot be overwritten
        # by saving an older copy of the user row.
        session_id = instance.session_id
        instance = User.objects.select_for_update().get(pk=instance.pk)
        instance.session_id = session_id
        profile_data = validated_data.pop('profile', {})

        # Stored as a hash, so the parent can't save it like other fields.
        if 'password' in validated_data:
            instance.set_password(validated_data.pop('password'))
            instance.keep_session()

        user = super().update(instance, validated_data)

        for name, value in profile_data.items():
            # The columns aren't nullable, so null clears them like '' does.
            setattr(user.profile, name, value or '')
        user.profile.save()

        return user

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['bio'] = data['bio'] or None
        data['image'] = data['image'] or None

        return data
