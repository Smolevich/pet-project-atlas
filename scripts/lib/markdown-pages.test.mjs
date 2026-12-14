import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markdownLink, markdownPath, renderMarkdownPage } from './markdown-pages.mjs';

const SITE = 'https://atlas.smolevich.com';

const page = (overrides = {}) => ({
  url: `${SITE}/geo/example/`,
  lang: 'en',
  data: { title: 'Example page', description: 'What the page solves.', updated: '2026-08-12', sources: [] },
  body: 'Intro with [a link](/indexing/).\n\n## Steps\n\nDo it.\n',
  ...overrides,
});

test('a page /x/ gets its twin at /x.md and a language home at <lang>/index.md', () => {
  assert.equal(markdownPath('/'), '/index.md');
  assert.equal(markdownPath('/ru/'), '/ru/index.md');
  assert.equal(markdownPath('/geo/'), '/geo.md');
  assert.equal(markdownPath('/ru/geo/citable-pages/'), '/ru/geo/citable-pages.md');
});

test('the head link to the twin is an absolute text/markdown alternate', () => {
  assert.deepEqual(markdownLink(`${SITE}/ru/`).attrs, { rel: 'alternate', type: 'text/markdown', href: `${SITE}/ru/index.md` });
});

test('the twin opens with the title and a byline: author, date, HTML page', () => {
  const lines = renderMarkdownPage(page()).split('\n');
  assert.equal(lines[0], '# Example page');
  assert.equal(lines[2], `Author: [Stanislav Shupilkin](https://smolevich.com/) · Updated: 2026-08-12 · HTML version: ${SITE}/geo/example/`);
});

test('a Russian twin speaks Russian in its own lines', () => {
  const md = renderMarkdownPage(
    page({
      url: `${SITE}/ru/geo/example/`,
      lang: 'ru',
      data: { title: 'Пример', updated: '2026-08-12', sources: ['https://example.com/doc'] },
      body: '<ForAgent run="/laviolab-atlas:start" does="проверит сайт" />\n',
    }),
  );
  assert.match(md, /^Автор: .* · Обновлено: 2026-08-12 · HTML-версия: https:\/\/atlas\.smolevich\.com\/ru\/geo\/example\/$/m);
  assert.match(md, /^Отдать агенту: `\/laviolab-atlas:start` — проверит сайт$/m);
  assert.match(md, /^## Источники\n\n- \[example\.com\/doc\]\(https:\/\/example\.com\/doc\)$/m);
});

test('the twin keeps heading levels and makes site links absolute', () => {
  const md = renderMarkdownPage(page());
  assert.match(md, /\n## Steps\n/);
  assert.match(md, /\[a link\]\(https:\/\/atlas\.smolevich\.com\/indexing\/\)/);
});

test('the home navigation cards become the list of sections with absolute links', () => {
  const md = renderMarkdownPage(page({ url: `${SITE}/`, body: '<SectionCards />\n' }));
  assert.match(md, /^- \[1\. Demand\]\(https:\/\/atlas\.smolevich\.com\/demand\/\) — /m);
  assert.match(md, /^- \[7\. Money\]\(https:\/\/atlas\.smolevich\.com\/money\/\) — /m);
});

test('own measurements are marked as such in the sources', () => {
  const md = renderMarkdownPage(page({ data: { title: 'T', sources: ['nginx access log, dataset 2026-07-19..2026-08-12, measured 2026-08-12'] } }));
  assert.match(md, /^- own measurement: nginx access log, dataset 2026-07-19\.\.2026-08-12, measured 2026-08-12$/m);
});
