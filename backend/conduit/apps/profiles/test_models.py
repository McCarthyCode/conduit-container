from django.test import TestCase

from conduit.apps.articles.models import Article
from conduit.apps.authentication.models import User

from .models import Profile


class ProfileTestCase(TestCase):
    def setUp(self):
        self.ann, self.bob, self.zoe = (
            User.objects.create_user(name, name + '@example.com').profile
            for name in ('ann', 'bob', 'zoe')
        )


class FollowTests(ProfileTestCase):
    def test_following_goes_one_way(self):
        self.ann.follow(self.bob)

        self.assertTrue(self.ann.is_following(self.bob))
        self.assertTrue(self.bob.is_followed_by(self.ann))
        self.assertFalse(self.bob.is_following(self.ann))
        self.assertFalse(self.ann.is_followed_by(self.bob))
        self.assertFalse(self.ann.is_following(self.zoe))

    def test_following_twice_counts_once(self):
        self.ann.follow(self.bob)
        self.ann.follow(self.bob)
        self.assertEqual(self.bob.followed_by.count(), 1)

        self.ann.unfollow(self.bob)
        self.assertFalse(self.ann.is_following(self.bob))

    def test_unfollowing_leaves_others_alone(self):
        self.ann.follow(self.bob)
        self.ann.follow(self.zoe)
        self.zoe.follow(self.bob)

        self.ann.unfollow(self.bob)
        self.ann.unfollow(self.bob)

        self.assertEqual(list(self.ann.follows.all()), [self.zoe])
        self.assertTrue(self.zoe.is_following(self.bob))


class FavoriteTests(ProfileTestCase):
    def setUp(self):
        super().setUp()
        self.one, self.two = (
            Article.objects.create(slug=slug, title=slug, author=self.bob)
            for slug in ('one', 'two')
        )

    def test_favoriting_twice_counts_once(self):
        self.ann.favorite(self.one)
        self.ann.favorite(self.one)

        self.assertEqual(self.one.favorited_by.count(), 1)
        self.assertTrue(self.ann.has_favorited(self.one))
        self.assertFalse(self.ann.has_favorited(self.two))
        self.assertFalse(self.zoe.has_favorited(self.one))

    def test_unfavoriting_leaves_others_alone(self):
        self.ann.favorite(self.one)
        self.ann.favorite(self.two)
        self.zoe.favorite(self.one)

        self.ann.unfavorite(self.one)
        self.ann.unfavorite(self.one)

        self.assertEqual(list(self.ann.favorites.all()), [self.two])
        self.assertEqual(list(self.one.favorited_by.all()), [self.zoe])


class DeletedUserTests(ProfileTestCase):
    def test_takes_the_profile_and_articles_along(self):
        kept = Article.objects.create(slug='k', title='Kept', author=self.ann)
        Article.objects.create(slug='g', title='Gone', author=self.bob)
        self.ann.follow(self.bob)

        self.bob.user.delete()

        self.assertCountEqual(Profile.objects.all(), [self.ann, self.zoe])
        self.assertEqual(Article.objects.get(), kept)
        self.assertEqual(self.ann.follows.count(), 0)
