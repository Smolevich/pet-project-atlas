import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  articleNode,
  breadcrumbNode,
  howToNode,
  isoDate,
  pageGraph,
  routeTopics,
  websiteNode,
} from './schema.mjs';

const SITE = 'https://atlas.smolevich.com/';
const RU = 'https://atlas.smolevich.com/ru/';

const page = {
  url: 'https://atlas.smolevich.com/money/unit-economics/',
  headline: 'What one user costs when the product calls an AI',
  description: 'Variable cost per action, fixed cost per month.',
  inLanguage: 'en',
  dateModified: '2026-08-10',
  section: { name: '7. Money', url: 'https://atlas.smolevich.com/money/' },
  steps: [
    {
      name: 'Measure one action',
      url: 'https://atlas.smolevich.com/money/unit-economics/#measure-one-action',
    },
  ],
};

const webPage = {
  url: page.url,
  name: page.headline,
  description: page.description,
  inLanguage: 'en',
};
const graphOf = (options) => pageGraph({ siteRoot: SITE, siteName: 'Pet Project Atlas', webPage, ...options });
const typed = (graph, type) => graph['@graph'].find((node) => node['@type'] === type);

test('автор — компактный узел smolevich.com/#person на каждой странице, без биографии', () => {
  for (const graph of [graphOf({ localeRoot: SITE, page }), graphOf({ localeRoot: SITE, homeLang: 'en' })]) {
    assert.deepEqual(
      graph['@graph'].filter((node) => node['@type'] === 'Person'),
      [{ '@type': 'Person', '@id': 'https://smolevich.com/#person', name: 'Stanislav Shupilkin', url: 'https://smolevich.com/' }],
    );
  }
  const graph = graphOf({ localeRoot: SITE, page });
  assert.deepEqual(typed(graph, 'TechArticle').author, { '@id': 'https://smolevich.com/#person' });
  assert.deepEqual(typed(graph, 'WebSite').author, { '@id': 'https://smolevich.com/#person' });
});

test('один WebSite на весь сайт: @id и состав одинаковы на en и ru, главной и внутренней', () => {
  const nodes = [
    graphOf({ localeRoot: SITE, homeLang: 'en' }),
    graphOf({ localeRoot: RU, homeLang: 'ru' }),
    graphOf({ localeRoot: RU, page }),
  ].map((graph) => graph['@graph'].filter((node) => node['@type'] === 'WebSite'));
  assert.ok(nodes.every((list) => list.length === 1));
  assert.deepEqual(nodes[1][0], nodes[0][0]);
  assert.deepEqual(nodes[2][0], nodes[0][0]);
  assert.equal(nodes[0][0]['@id'], 'https://atlas.smolevich.com/#website');
});

test('WebSite по ТЗ: языки массивом, одно описание, темы — Thing, без creator и dateModified', () => {
  const web = typed(graphOf({ localeRoot: RU, homeLang: 'ru' }), 'WebSite');
  assert.equal(web.url, SITE);
  assert.equal(web.name, 'Pet Project Atlas');
  assert.deepEqual(web.alternateName, ['atlas.smolevich.com']);
  assert.equal(
    web.description,
    'A practical guide to launching and growing digital products: demand research, SEO, AI search, content, distribution, analytics and monetization.',
  );
  assert.deepEqual(web.inLanguage, ['en', 'ru']);
  assert.deepEqual(web.author, { '@id': 'https://smolevich.com/#person' });
  assert.deepEqual(web.publisher, { '@id': 'https://laviolab.com/#organization' });
  assert.ok(web.about.length > 0);
  assert.ok(web.about.every((topic) => topic['@type'] === 'Thing' && topic.name && !('@id' in topic) && !('url' in topic)));
  assert.ok(!('creator' in web));
  assert.ok(!('dateModified' in web));
});

test('корень сайта без слеша не уводит @id на несуществующий адрес', () => {
  const node = websiteNode({ siteRoot: 'https://atlas.smolevich.com', name: 'Atlas' });
  assert.equal(node['@id'], 'https://atlas.smolevich.com/#website');
  assert.equal(node.url, SITE);
});

test('статья ссылается на автора и на единый WebSite', () => {
  const node = articleNode({ ...page, siteRoot: SITE });
  assert.deepEqual(node.author, { '@id': 'https://smolevich.com/#person' });
  assert.deepEqual(node.isPartOf, { '@id': 'https://atlas.smolevich.com/#website' });
});

test('хлебные крошки ведут от корня через раздел к странице', () => {
  const node = breadcrumbNode({
    url: page.url,
    headline: page.headline,
    localeRoot: SITE,
    siteName: 'Pet Project Atlas',
    section: page.section,
  });
  assert.deepEqual(
    node.itemListElement.map(({ position, name, item }) => [position, name, item]),
    [
      [1, 'Pet Project Atlas', SITE],
      [2, '7. Money', 'https://atlas.smolevich.com/money/'],
      [3, page.headline, page.url],
    ],
  );
});

test('index раздела не повторяет один адрес дважды в хлебных крошках', () => {
  const url = 'https://atlas.smolevich.com/money/';
  const node = breadcrumbNode({
    url,
    headline: '7. Money',
    localeRoot: SITE,
    siteName: 'Pet Project Atlas',
    section: { name: '7. Money', url },
  });
  assert.deepEqual(node.itemListElement.map(({ item }) => item), [SITE, url]);
});

test('HowTo ссылается на видимые подшаги и ничего не придумывает о времени', () => {
  const node = howToNode(page);
  assert.equal(node['@type'], 'HowTo');
  assert.equal(node.step[0].url, page.steps[0].url);
  assert.equal('totalTime' in node, false);
  assert.equal('estimatedCost' in node, false);
});

test('страница без подшагов не получает пустой HowTo', () => {
  assert.equal(howToNode({ ...page, steps: [] }), null);
});

test('страница без updated не получает выдуманной даты', () => {
  const node = articleNode({ ...page, dateModified: undefined, siteRoot: SITE });
  assert.equal('dateModified' in node, false);
  assert.equal('datePublished' in node, false);
});

test('дата берётся из updated и остаётся тем же днём', () => {
  assert.equal(isoDate(new Date('2026-08-10')), '2026-08-10');
  assert.equal(isoDate(undefined), undefined);
});

test('страница с hero остаётся без статьи, но с сайтом, автором и студией', () => {
  const graph = graphOf({ localeRoot: SITE, page: null });
  assert.deepEqual(
    graph['@graph'].map((node) => node['@type']),
    ['WebSite', 'Person', 'Organization', 'WebPage'],
  );
});

test('обычная страница описана статьёй', () => {
  const graph = graphOf({ localeRoot: SITE, page });
  assert.equal(typed(graph, 'TechArticle').headline, page.headline);
  assert.equal(typed(graph, 'BreadcrumbList').itemListElement.length, 3);
  assert.equal(typed(graph, 'HowTo').step.length, 1);
});

test('контекст один на весь граф — блок в head остаётся одним', () => {
  const graph = graphOf({ localeRoot: RU, page });
  assert.equal(graph['@context'], 'https://schema.org');
  assert.equal(JSON.stringify(graph).match(/@context/g).length, 1);
});

test('атлас — WebSite без Organization: автор Стас, издатель — студия по @id', () => {
  const home = graphOf({ localeRoot: SITE, homeLang: 'en' });
  assert.ok(home['@graph'].every((n) => n['@type'] !== 'Organization' || n['@id'] === 'https://laviolab.com/#organization'));
  const web = typed(home, 'WebSite');
  assert.deepEqual(web.publisher, { '@id': 'https://laviolab.com/#organization' });
  assert.deepEqual(web.author, { '@id': 'https://smolevich.com/#person' });
  assert.ok(!('parentOrganization' in web));
  assert.ok(web.description && web.image);
  assert.equal(web.about.length, 6);
  assert.deepEqual(home['@graph'].find((n) => n['@id'] === 'https://laviolab.com/#organization'),
    { '@type': 'Organization', '@id': 'https://laviolab.com/#organization', name: 'LaVioLab', url: 'https://laviolab.com/' });
  assert.ok(!('sameAs' in web), 'source-code repo is not the resource');
});

test('компактный узел студии — на каждой странице, один', () => {
  for (const g of [graphOf({ localeRoot: SITE, homeLang: 'en' }), graphOf({ localeRoot: RU, page })]) {
    assert.deepEqual(g['@graph'].filter((n) => n['@id'] === 'https://laviolab.com/#organization'),
      [{ '@type': 'Organization', '@id': 'https://laviolab.com/#organization', name: 'LaVioLab', url: 'https://laviolab.com/' }]);
  }
});

const ruHome = { url: RU, name: 'Pet Project Atlas', description: 'Руководство.', inLanguage: 'ru', about: routeTopics('ru') };
const pageNodes = (graph) => graph['@graph'].filter((node) => /Page$/.test(node['@type']));

test('у каждой страницы ровно один узел страницы с собственным @id от canonical', () => {
  for (const graph of [graphOf({ localeRoot: SITE, page }), graphOf({ localeRoot: RU, homeLang: 'ru', webPage: ruHome })]) {
    const nodes = pageNodes(graph);
    assert.equal(nodes.length, 1);
    assert.equal(nodes[0]['@id'], `${nodes[0].url}#webpage`);
  }
});

test('страница статьи: язык строкой, сайт по @id, главная сущность — статья', () => {
  const node = typed(graphOf({ localeRoot: SITE, page }), 'WebPage');
  assert.deepEqual(
    { url: node.url, name: node.name, inLanguage: node.inLanguage, isPartOf: node.isPartOf, mainEntity: node.mainEntity },
    {
      url: page.url,
      name: page.headline,
      inLanguage: 'en',
      isPartOf: { '@id': 'https://atlas.smolevich.com/#website' },
      mainEntity: { '@id': `${page.url}#article` },
    },
  );
});

test('все @id, на которые ссылается узел страницы, определены в том же графе', () => {
  const graph = graphOf({ localeRoot: SITE, page });
  const defined = new Set(graph['@graph'].map((node) => node['@id']));
  const node = typed(graph, 'WebPage');
  for (const key of ['isPartOf', 'mainEntity', 'breadcrumb']) assert.ok(defined.has(node[key]['@id']), key);
});

test('дата страницы — та же updated, что у статьи, и без неё не появляется', () => {
  assert.equal(typed(graphOf({ localeRoot: SITE, page }), 'WebPage').dateModified, '2026-08-10');
  const undated = graphOf({ localeRoot: SITE, page: { ...page, dateModified: undefined } });
  assert.equal('dateModified' in typed(undated, 'WebPage'), false);
});

test('главная без статьи: темы на языке страницы, без mainEntity, крошек, даты и картинки', () => {
  const node = typed(graphOf({ localeRoot: RU, homeLang: 'ru', webPage: ruHome }), 'WebPage');
  assert.deepEqual(node.about.map((topic) => [topic['@type'], topic.name]).slice(0, 2), [['Thing', 'Спрос'], ['Thing', 'Индексация']]);
  for (const key of ['mainEntity', 'breadcrumb', 'dateModified', 'primaryImageOfPage']) assert.equal(key in node, false, key);
});

test('темы главной — семь шагов маршрута без номеров', () => {
  assert.deepEqual(routeTopics('en'), ['Demand', 'Indexing', 'AI search', 'Content', 'Distribution', 'Analytics', 'Money']);
});

test('404 остаётся без узла страницы: по его canonical ничего нет', () => {
  assert.deepEqual(pageNodes(graphOf({ localeRoot: SITE, webPage: null })), []);
});
