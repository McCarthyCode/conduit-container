from django.contrib.auth import get_user_model, authenticate
from django.db import models
from rest_framework import serializers

User = get_user_model()


class NormalizedEmailField(serializers.EmailField):
    """
    Lowercase the domain, as `UserManager.create_user` does, before the
    uniqueness check runs and before sign-in looks the address up.
    """

    def to_internal_value(self, data):
        email = super().to_internal_value(data)
        return User.objects.normalize_email(email)


class UserModelSerializer(serializers.ModelSerializer):
    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        models.EmailField: NormalizedEmailField,
    }


class RegistrationSerializer(UserModelSerializer):
    password = serializers.CharField(write_only=True)
    token = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ('username', 'email', 'password', 'token')

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'],
            password=validated_data['password']
        )
        return user


class LoginSerializer(serializers.Serializer):
    email = NormalizedEmailField()
    password = serializers.CharField(write_only=True)
    token = serializers.CharField(read_only=True)

    def validate(self, data):
        # `USERNAME_FIELD` is the email, so that is what Django's
        # authentication backend expects as `username`.
        user = authenticate(username=data['email'], password=data['password'])
        if user is None:
            raise serializers.ValidationError("Invalid email or password.")

        return {
            "email": user.email,
            "username": user.username,
            "token": user.token
        }


class UserSerializer(UserModelSerializer):
    # The frontend saves the token from every response that carries the
    # signed-in user, so it has to be here too.
    token = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ('username', 'email', 'token')
