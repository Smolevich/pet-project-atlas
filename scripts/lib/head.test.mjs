import { test } from 'node:test';
import assert from 'node:assert/strict';
import site from '../../src/seo/site.json' with { type: 'json' };
import { siteHeadTags } from './head.mjs';

const robots = (head) => head.filter((t) => t.attrs?.name === 'robots').map((t) => t.attrs.content);

test('an indexable page gets the shared robots standard', () => {
  assert.deepEqual(robots(siteHeadTags([])), [site.robots]);
});

test('a page with its own robots keeps it and gets no second tag', () => {
  const own = [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, follow' } }];
  assert.deepEqual(robots(siteHeadTags(own)), ['noindex, follow']);
});

test('the 404 page gets no robots standard', () => {
  assert.deepEqual(robots(siteHeadTags([], { notFound: true })), []);
});

test('the Starlight shortcut icon becomes rel="icon" with its real size', () => {
  const head = siteHeadTags([{ tag: 'link', attrs: { rel: 'shortcut icon', href: '/favicon.png', type: 'image/png' } }]);
  assert.deepEqual(head[0].attrs, { rel: 'icon', href: '/favicon.png', type: 'image/png', sizes: '48x48' });
});

test('the head points at llms.txt with rel=describedby and has no llms-full link', () => {
  const links = siteHeadTags([]).filter((t) => /llms/.test(t.attrs?.href ?? ''));
  assert.deepEqual(links.map((t) => t.attrs), [{ rel: 'describedby', href: `${site.url}/llms.txt` }]);
});

test('theme-color follows the light and dark schemes', () => {
  const colors = siteHeadTags([]).filter((t) => t.attrs?.name === 'theme-color').map((t) => [t.attrs.media, t.attrs.content]);
  assert.deepEqual(colors, [
    ['(prefers-color-scheme: light)', site.themeColor.light],
    ['(prefers-color-scheme: dark)', site.themeColor.dark],
  ]);
});
