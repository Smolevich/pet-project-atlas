import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  candidateFiles,
  extractHrefs,
  extractIds,
  findBrokenAnchors,
  findBrokenLinks,
  internalPath,
} from './links.mjs';
import { extractAnchorHrefs, findOrphans, switcherProblems } from './links.mjs';

const ORIGIN = 'https://atlas.smolevich.com';
const at = (href, from = '/') => internalPath(href, { origin: ORIGIN, from });

test('ссылки вынимаются из всего документа, не только из тела', () => {
  const html = '<link rel="canonical" href="/geo/"/><a href="/tools/">Tools</a><a href=\'#top\'>up</a>';
  assert.deepEqual(extractHrefs(html), ['/geo/', '/tools/', '#top']);
});

test('сущности в адресе разворачиваются', () => {
  assert.deepEqual(extractHrefs('<a href="/issues/new?a=1&amp;b=2">x</a>'), ['/issues/new?a=1&b=2']);
});

test('id элементов вынимаются и HTML-сущности в них раскрываются', () => {
  assert.deepEqual(extractIds('<h2 id="steps">Steps</h2><div id="a&amp;b"></div>'), ['steps', 'a&b']);
});

test('внешние адреса и не-http схемы пропускаются', () => {
  assert.equal(at('https://github.com/Smolevich/pet-project-atlas'), null);
  assert.equal(at('mailto:smolevich90@gmail.com'), null);
  assert.equal(at('tel:+123'), null);
  assert.equal(at('//cdn.example.com/x.js'), null);
});

test('якорь на текущей странице не проверяется', () => {
  assert.equal(at('#what-we-are-solving'), null);
});

test('абсолютный адрес на собственный домен считается внутренним', () => {
  assert.equal(at('https://atlas.smolevich.com/ru/geo/'), '/ru/geo/');
});

test('относительная ссылка считается от страницы, на которой стоит', () => {
  assert.equal(at('../', '/geo/citable-pages/'), '/geo/');
  assert.equal(at('../../tools/', '/geo/citable-pages/'), '/tools/');
  assert.equal(at('checklist/', '/start/'), '/start/checklist/');
});

test('якорь и query отбрасываются, остаётся путь', () => {
  assert.equal(at('/geo/#steps'), '/geo/');
  assert.equal(at('/search/?q=sitemap'), '/search/');
});

test('каталог закрывается своим index.html', () => {
  assert.deepEqual(candidateFiles('/'), ['index.html']);
  assert.deepEqual(candidateFiles('/ru/geo/'), ['ru/geo/index.html']);
});

test('путь без слеша на конце может быть и файлом, и каталогом', () => {
  assert.deepEqual(candidateFiles('/favicon.svg'), ['favicon.svg', 'favicon.svg/index.html', 'favicon.svg.html']);
});

test('процентные последовательности в пути раскрываются', () => {
  assert.deepEqual(candidateFiles('/ru/%D1%81tart/'), ['ru/сtart/index.html']);
});

test('ссылка на существующий файл битой не считается', () => {
  const pages = [{ pathname: '/geo/', hrefs: ['/favicon.svg', '/tools/'] }];
  const files = new Set(['favicon.svg', 'tools/index.html']);
  assert.deepEqual(findBrokenLinks(pages, files, ORIGIN), []);
});

test('ссылка в никуда возвращается с адресом страницы, где она стоит', () => {
  const pages = [{ pathname: '/geo/', hrefs: ['/favicon.svg'] }];
  const broken = findBrokenLinks(pages, new Set(['index.html']), ORIGIN);
  assert.deepEqual(broken, [{ from: '/geo/', href: '/favicon.svg', target: '/favicon.svg' }]);
});

test('внешняя ссылка не считается битой, даже если файла такого нет', () => {
  const pages = [{ pathname: '/', hrefs: ['https://llmstxt.org/'] }];
  assert.deepEqual(findBrokenLinks(pages, new Set(['index.html']), ORIGIN), []);
});

test('якорь на текущей и на другой странице проверяется по id', () => {
  const pages = [
    { pathname: '/geo/', hrefs: ['#steps', '/tools/#run'], ids: ['steps'] },
    { pathname: '/tools/', hrefs: [], ids: ['run'] },
  ];
  assert.deepEqual(findBrokenAnchors(pages, ORIGIN), []);
});

test('битый якорь возвращает исходную ссылку и отсутствующую цель', () => {
  const pages = [
    { pathname: '/geo/', hrefs: ['/tools/#missing'], ids: [] },
    { pathname: '/tools/', hrefs: [], ids: ['run'] },
  ];
  assert.deepEqual(findBrokenAnchors(pages, ORIGIN), [
    { from: '/geo/', href: '/tools/#missing', target: '/tools/#missing' },
  ]);
});

test('fragment файла и внешняя ссылка не считаются якорями HTML', () => {
  const pages = [{
    pathname: '/',
    hrefs: ['/guide.pdf#page=2', 'https://example.com/#part'],
    ids: [],
  }];
  assert.deepEqual(findBrokenAnchors(pages, ORIGIN), []);
});

test('pages that link only each other, unreachable from the home page, are orphans', () => {
  const page = (pathname, html) => ({ pathname, anchors: extractAnchorHrefs(html) });
  const pages = [page('/', ''), page('/ru/', '<a href="/ru/geo/">x</a>'), page('/ru/geo/', '<a href="/ru/">x</a>')];
  assert.deepEqual(findOrphans(pages, ['/ru/', '/ru/geo/'], 'https://example.com'), ['/ru/', '/ru/geo/']);
});

test('a page linked only from <link> in head or from itself counts as having no inbound link', () => {
  const page = (pathname, html) => ({ pathname, anchors: extractAnchorHrefs(html) });
  const pages = [
    page('/', '<link rel="alternate" hreflang="ru" href="https://example.com/ru/"><a href="/geo/">x</a>'),
    page('/ru/', '<a href="/ru/">сам на себя</a>'),
  ];
  assert.deepEqual(findOrphans(pages, ['/geo/', '/ru/'], 'https://example.com'), ['/ru/']);
});

const RU_LINK = [{ href: '/ru/geo/', lang: 'ru' }];
const menu = (items) => `<details class="x" data-lang-menu><ul>${items}</ul></details>`;
const GOOD = menu('<li><span aria-current="true">English</span></li><li><a href="/ru/geo/" hreflang="ru" lang="ru">Русский</a></li>');

test('a page must carry the link to its own translation with hreflang and lang', () => {
  assert.deepEqual(switcherProblems(GOOD, RU_LINK), []);
  assert.equal(switcherProblems('<a href="/ru/geo/">x</a>', RU_LINK).length, 1);
  assert.equal(switcherProblems(GOOD.replace('hreflang="ru"', 'hreflang="en"'), RU_LINK).length, 1);
  assert.equal(switcherProblems(`<!-- ${GOOD} -->`, RU_LINK).length, 1);
});

test('a switcher without a translation has no empty item', () => {
  assert.equal(switcherProblems(menu('<li><span>English</span></li><li></li>'), []).length, 1);
});
