from django.test import TestCase

from conduit.apps.authentication.models import User

from .models import Article, Comment


class ArticleModelTestCase(TestCase):
    def setUp(self):
        self.author = User.objects.create_user('jake', 'jake@example.com')

    def create_article(self, title='A title'):
        return Article.objects.create(
            title=title, description='About', body='Text',
            author=self.author.profile
        )


class SlugTests(ArticleModelTestCase):
    def test_same_title_gives_another_slug(self):
        one, two = self.create_article(), self.create_article()

        self.assertRegex(one.slug, r'^a-title-[a-z0-9]{6}$')
        self.assertRegex(two.slug, r'^a-title-[a-z0-9]{6}$')
        self.assertNotEqual(one.slug, two.slug)

    def test_saving_again_keeps_the_slug(self):
        article = self.create_article()
        slug = article.slug

        article.title = 'Another title'
        article.save()

        self.assertEqual(Article.objects.get().slug, slug)

    def test_long_title_is_cut_between_words(self):
        slug = self.create_article('word ' * 50 + 'last').slug

        self.assertLessEqual(len(slug), 255)
        self.assertRegex(slug, r'^(word-)+[a-z0-9]{6}$')

    def test_title_that_gets_longer_as_a_slug(self):
        # This one character becomes the three letters "ffi".
        slug = self.create_article('\ufb03' * 255).slug

        self.assertEqual(len(slug), 255)
        self.assertRegex(slug, r'^f[fi]+-[a-z0-9]{6}$')


class OrderTests(ArticleModelTestCase):
    def test_newest_first(self):
        articles = [self.create_article() for _ in range(3)]
        comments = [
            Comment.objects.create(
                article=articles[0], author=self.author.profile, body='Nice'
            )
            for _ in range(3)
        ]
        # A change doesn't move an article.
        articles[0].save()

        self.assertEqual(list(Article.objects.all()), articles[::-1])
        self.assertEqual(list(Comment.objects.all()), comments[::-1])
