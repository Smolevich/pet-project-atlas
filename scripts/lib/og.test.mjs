import { test } from 'node:test';
import assert from 'node:assert/strict';
import site from '../../src/seo/site.json' with { type: 'json' };
import { openGraphTags } from './og.mjs';

const og = (head, property) => head.filter((t) => t.attrs?.property === property).map((t) => t.attrs.content);
const meta = (property, content) => ({ tag: 'meta', attrs: { property, content } });
const hreflang = (lang, href) => ({ tag: 'link', attrs: { rel: 'alternate', hreflang: lang, href } });

// The shape Starlight hands to route middleware.
const starlight = ({ title, ogTitle, lang, alternates = [] }) => [
  { tag: 'title', content: title },
  { tag: 'link', attrs: { rel: 'canonical', href: 'https://example.test/x/' } },
  ...alternates,
  meta('og:title', ogTitle),
  meta('og:type', 'article'),
  meta('og:url', 'https://example.test/x/'),
  meta('og:locale', lang),
  meta('og:site_name', site.langs.en.siteName),
];

const home = starlight({
  title: 'Pet Project Atlas | How to Launch and Grow a Digital Product',
  ogTitle: 'Pet Project Atlas',
  lang: 'en',
  alternates: [hreflang('en', '/'), hreflang('ru', '/ru/'), hreflang('x-default', '/')],
});
const ruChapter = starlight({
  title: `Начать здесь | ${site.langs.ru.siteName}`,
  ogTitle: 'Начать здесь',
  lang: 'ru',
  alternates: [hreflang('en', '/start/'), hreflang('ru', '/ru/start/'), hreflang('x-default', '/start/')],
});

test('a home page with its own <title> gets the same text in og:title, not the bare site name', () => {
  assert.deepEqual(og(openGraphTags(home, { lang: 'en', website: true }), 'og:title'), [
    'Pet Project Atlas | How to Launch and Grow a Digital Product',
  ]);
});

test('an inner page keeps og:title without the site-name suffix', () => {
  assert.deepEqual(og(openGraphTags(ruChapter, { lang: 'ru', website: false }), 'og:title'), ['Начать здесь']);
});

test('a home page is a website, a chapter stays an article', () => {
  assert.deepEqual(og(openGraphTags(home, { lang: 'en', website: true }), 'og:type'), ['website']);
  assert.deepEqual(og(openGraphTags(ruChapter, { lang: 'ru', website: false }), 'og:type'), ['article']);
});

test('og:locale is language_TERRITORY, not the bare html lang', () => {
  assert.deepEqual(og(openGraphTags(ruChapter, { lang: 'ru', website: false }), 'og:locale'), ['ru_RU']);
});

test('og:locale:alternate lists the other written language only, one tag each', () => {
  assert.deepEqual(og(openGraphTags(home, { lang: 'en', website: true }), 'og:locale:alternate'), ['ru_RU']);
});

test('a page without a translation gets no og:locale:alternate', () => {
  const alone = starlight({ title: 'Only English | Pet Project Atlas', ogTitle: 'Only English', lang: 'en' });
  assert.deepEqual(og(openGraphTags(alone, { lang: 'en', website: false }), 'og:locale:alternate'), []);
});

test('a Russian page gets the Russian card and a Russian alt', () => {
  const head = openGraphTags(ruChapter, { lang: 'ru', website: false });
  assert.deepEqual(
    [og(head, 'og:image'), og(head, 'og:image:alt')],
    [[site.langs.ru.ogImage], [site.langs.ru.ogAlt]],
  );
});

test('the image comes with its type and size', () => {
  const head = openGraphTags(home, { lang: 'en', website: true });
  assert.deepEqual(
    ['og:image:type', 'og:image:width', 'og:image:height'].map((p) => og(head, p)),
    [[site.ogImage.type], [String(site.ogImage.width)], [String(site.ogImage.height)]],
  );
});

test('og:url and og:site_name pass through untouched', () => {
  const head = openGraphTags(home, { lang: 'en', website: true });
  assert.deepEqual([og(head, 'og:url'), og(head, 'og:site_name')], [['https://example.test/x/'], [site.langs.en.siteName]]);
});

test('twitter:image is the same file as og:image on every language version', () => {
  const twitter = (head) => head.filter((t) => t.attrs?.name === 'twitter:image').map((t) => t.attrs.content);
  for (const [head, lang] of [[home, 'en'], [ruChapter, 'ru']]) {
    const tagged = openGraphTags(head, { lang, website: false });
    assert.deepEqual(twitter(tagged), og(tagged, 'og:image'));
  }
});

test('twitter title, description and image repeat og:* on every language version', () => {
  const tw = (head, name) => head.filter((t) => t.attrs?.name === name).map((t) => t.attrs.content);
  for (const [head, lang] of [[home, 'en'], [ruChapter, 'ru']]) {
    const tagged = openGraphTags([...head, meta('og:description', 'Text')], { lang, website: false });
    for (const field of ['title', 'description', 'image']) {
      assert.deepEqual(tw(tagged, `twitter:${field}`), og(tagged, `og:${field}`), `${lang} ${field}`);
    }
  }
});
