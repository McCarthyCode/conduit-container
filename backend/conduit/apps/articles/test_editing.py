from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APITestCase

from conduit.apps.articles.models import Article, Tag
from conduit.apps.authentication.models import User


def create_user(username):
    user = User.objects.create_user(username, username + '@example.com')

    # The profile table's foreign key follows AUTH_USER_MODEL. While that isn't
    # the app's own `User`, the key needs a row with the same id over there.
    auth_user_model = get_user_model()
    if auth_user_model is not User:
        auth_user_model.objects.create(pk=user.pk, username=username)

    return user


class EditingTestCase(APITestCase):
    def setUp(self):
        self.author = create_user('jake')
        # Sign-in isn't what these tests cover, so skip it.
        self.client.force_authenticate(user=self.author)

    def create(self, tags):
        return self.client.post(reverse('articles:article-list'), {'article': {
            'title': 'A title', 'description': 'About', 'body': 'Text',
            'tagList': tags,
        }}, format='json')

    def update(self, current_slug, **fields):
        return self.client.put(
            reverse('articles:article-detail', kwargs={'slug': current_slug}),
            {'article': fields}, format='json'
        )

    def assertTags(self, response, tags):
        self.assertIn(response.status_code, (200, 201), response.content)
        self.assertEqual(response.data['tagList'], tags)
        article = Article.objects.get(slug=response.data['slug'])
        self.assertEqual([tag.tag for tag in article.ordered_tags], tags)
        self.assertCountEqual([tag.tag for tag in article.tags.all()], tags)

    def assertTagError(self, response, message):
        self.assertIn(response.status_code, (400, 422))
        errors = response.json()
        errors = errors.get('errors', errors)
        self.assertEqual(errors, {'tagList': [message]})


class UpdateTests(EditingTestCase):
    def test_update_changes_the_same_article(self):
        slug = self.create(['django']).data['slug']

        # The editor sends the slug along with the fields of its form.
        response = self.update(
            slug, slug=slug, title='New title', description='New',
            body='New text', tagList=['django']
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['slug'], slug)
        article = Article.objects.get()
        self.assertEqual(article.slug, slug)
        self.assertEqual(article.title, 'New title')
        self.assertEqual(article.description, 'New')
        self.assertEqual(article.body, 'New text')

    def test_update_replaces_the_tags(self):
        slug = self.create(['one', 'two']).data['slug']

        for tags in (['two', 'three'], [], ['one']):
            with self.subTest(tags=tags):
                self.assertTags(self.update(slug, tagList=tags), tags)

    def test_update_without_tags_keeps_them(self):
        slug = self.create(['one', 'two']).data['slug']
        self.assertTags(self.update(slug, body='New text'), ['one', 'two'])

    def test_invalid_tag_changes_nothing(self):
        slug = self.create(['one']).data['slug']
        response = self.update(slug, body='New text', tagList=['a' * 51])
        self.assertIn(response.status_code, (400, 422))

        article = Article.objects.get()
        self.assertEqual(article.body, 'Text')
        self.assertEqual([tag.tag for tag in article.tags.all()], ['one'])


class TagOrderTests(EditingTestCase):
    def tag_lists(self, url, key, **params):
        response = self.client.get(url, params)
        self.assertEqual(response.status_code, 200)
        data = response.json()[key]
        articles = data if isinstance(data, list) else [data]
        return {article['slug']: article['tagList'] for article in articles}

    def test_order_belongs_to_each_article(self):
        first = self.create(['c', 'a', 'b'])
        self.assertTags(first, ['c', 'a', 'b'])
        second = self.create(['b', 'c', 'd', 'a'])
        self.assertTags(second, ['b', 'c', 'd', 'a'])
        self.assertTags(
            self.update(first.data['slug'], body='New'), ['c', 'a', 'b']
        )

    def test_update_changes_the_order(self):
        slug = self.create(['one', 'two', 'three']).data['slug']

        for tags in (
            ['three', 'one', 'two'], ['two', 'one', 'three'],
            ['four', 'three', 'five', 'one'], ['one', 'four'],
        ):
            with self.subTest(tags=tags):
                self.assertTags(self.update(slug, tagList=tags), tags)

    def test_repeated_tag_keeps_its_first_position(self):
        sent, saved = ['b', 'a', 'B', 'c', 'a'], ['b', 'a', 'c']
        self.assertTags(self.create(sent), saved)
        slug = self.create(['c', 'a', 'b']).data['slug']
        self.assertTags(self.update(slug, tagList=sent), saved)

    def test_every_response_keeps_the_order(self):
        reader = create_user('reader')
        reader.profile.follow(self.author.profile)
        expected = {
            self.create(tags).data['slug']: tags
            for tags in (['b', 'c', 'a'], ['a', 'c', 'b'], [])
        }
        self.client.force_authenticate(user=reader)

        for slug, tags in expected.items():
            url = reverse('articles:article-detail', kwargs={'slug': slug})
            self.assertEqual(self.tag_lists(url, 'article'), {slug: tags})

            favorite = '/api/articles/{}/favorite'.format(slug)
            for send in (
                self.client.post, self.client.delete, self.client.post
            ):
                response = send(favorite)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data['tagList'], tags)

        articles = reverse('articles:article-list')
        for params in ({}, {'author': 'jake'}, {'favorited': 'reader'}):
            with self.subTest(params=params):
                self.assertEqual(
                    self.tag_lists(articles, 'articles', **params), expected
                )

        tagged = {slug: tags for slug, tags in expected.items() if tags}
        self.assertEqual(
            self.tag_lists(articles, 'articles', tag='c'), tagged
        )
        self.assertEqual(
            self.tag_lists('/api/articles/feed', 'articles'), expected
        )

    def test_order_is_read_with_one_query(self):
        slug = self.create(['c', 'a', 'b']).data['slug']
        article = Article.objects.get(slug=slug)

        with self.assertNumQueries(1):
            names = [tag.tag for tag in article.ordered_tags]

        self.assertEqual(names, ['c', 'a', 'b'])

    def test_failed_update_keeps_the_article_and_its_tags(self):
        slug = self.create(['b', 'a']).data['slug']

        # Fail after the old tags are gone.
        with patch.object(
            Article, 'set_tags', autospec=True,
            side_effect=lambda article, tags: article.tags.clear() or 1 / 0
        ):
            with self.assertRaises(ZeroDivisionError):
                self.update(slug, body='New text', tagList=['a'])

        article = Article.objects.get()
        self.assertEqual(article.body, 'Text')
        self.assertEqual([tag.tag for tag in article.ordered_tags], ['b', 'a'])


class TagTests(EditingTestCase):
    def test_tag_that_differs_only_in_case_is_reused(self):
        for existing, sent in (
            ('Django', 'django'), ('python', 'PYTHON'), ('Café', 'CAFÉ'),
            ('Web Design', 'web design'),
        ):
            with self.subTest(sent=sent):
                Tag.objects.create(tag=existing, slug=existing.lower())
                self.assertTags(self.create([sent]), [existing])

        self.assertEqual(Tag.objects.count(), 4)

    def test_update_reuses_a_tag_that_differs_only_in_case(self):
        Tag.objects.create(tag='Django', slug='django')
        slug = self.create([]).data['slug']
        self.assertTags(self.update(slug, tagList=['django']), ['Django'])

    def test_repeated_tags_are_saved_once(self):
        for sent, saved in (
            (['one', 'one'], 'one'),
            (['Two', 'two', 'TWO'], 'Two'),
            (['three', ' three '], 'three'),
        ):
            with self.subTest(sent=sent):
                self.assertTags(self.create(sent), [saved])

    def test_spaces_and_accents_are_kept(self):
        tags = ['web design', 'café', 'سلام', '日本語', 'C++']
        self.assertTags(self.create(tags), tags)

    def test_spaces_around_a_tag_are_removed(self):
        self.assertTags(self.create(['  django ']), ['django'])

    def test_tag_length(self):
        for tag in ('a' * 50, 'é' * 50):
            with self.subTest(tag=tag):
                self.assertTags(self.create([tag]), [tag])

        # The last one has 50 characters, but 51 in lower case.
        for tag in ('a' * 51, 'a' * 256, 'İ' + 'a' * 49):
            with self.subTest(tag=tag):
                self.assertTagError(
                    self.create([tag]),
                    "can't have a tag longer than 50 characters"
                )

    def test_blank_tag(self):
        for tag in ('', '   '):
            with self.subTest(tag=tag):
                self.assertTagError(
                    self.create([tag]), "can't have a blank tag"
                )

    def test_tag_that_is_not_text(self):
        for tag in (None, 1, True, ['django'], {'tag': 'django'}, 'a\x00b'):
            with self.subTest(tag=tag):
                self.assertTagError(
                    self.create([tag]), "can't have a tag that isn't text"
                )

    def test_failed_article_saves_nothing(self):
        self.create(['a' * 51])
        self.assertFalse(Article.objects.exists())
