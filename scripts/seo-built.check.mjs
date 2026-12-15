// Сверка собранного dist/ с src/seo/site.json: meta, OG, Twitter, JSON-LD и разрешение @id.
// Запуск: node scripts/seo-built.check.mjs dist (после npm run build; в CI — отдельным шагом).
// Не *.test.mjs намеренно: `npm test` идёт до сборки, а этой проверке нужен dist/.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import site from '../src/seo/site.json' with { type: 'json' };

const dist = process.argv[2] ?? 'dist';
const EXTERNAL_HOSTS = ['smolevich.com', 'laviolab.com'];
const errors = [];
const fail = (file, msg) => errors.push(`${file}: ${msg}`);

function htmlFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? htmlFiles(path) : path.endsWith('.html') ? [path] : [];
  });
}

const meta = (html, attr, name) =>
  html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`))?.[1];

// Все узлы из всех блоков ld+json страницы: FAQ пишет свой блок в теле.
function allLdNodes(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].flatMap(([, raw]) => {
    const data = JSON.parse(raw);
    return data['@graph'] ?? [data];
  });
}

const w = site.website;
const expectedWebsite = {
  '@type': 'WebSite',
  '@id': `${site.url}/#website`,
  url: `${site.url}/`,
  name: site.langs.en.siteName,
  alternateName: w.alternateName,
  description: w.description,
  inLanguage: w.inLanguage,
  image: w.image,
  about: w.about.map((name) => ({ '@type': 'Thing', name })),
  author: { '@id': site.authorId },
  publisher: w.publisher,
};

function graphOf(html) {
  const raw = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1];
  return raw ? JSON.parse(raw)['@graph'] : null;
}

// Узел страницы (PP-2295): ровно один на страницу. FAQPage-секции с #faq и без url — не он.
const PAGE_TYPES = new Set(['WebPage', 'AboutPage', 'ProfilePage', 'CollectionPage']);
const isPageNode = (n) => PAGE_TYPES.has(n['@type']) || (/Page$/.test(n['@type']) && 'url' in n);
const unescape = (text) => text.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>');

function checkPageNode(rel, html, graph, canonical) {
  const nodes = allLdNodes(html).filter(isPageNode);
  if (rel === '404.html') return nodes.length && fail(rel, 'у 404 нет страницы, которую описывать');
  if (nodes.length !== 1) return fail(rel, `узел страницы: ${nodes.length} шт., ожидался один`);
  const node = nodes[0];
  const title = unescape(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
  const want = {
    '@id': `${canonical}#webpage`,
    url: canonical,
    description: unescape(meta(html, 'name', 'description') ?? ''),
    inLanguage: html.match(/<html lang="([^"]+)"/)?.[1],
  };
  for (const [k, v] of Object.entries(want)) {
    if (node[k] !== v) fail(rel, `WebPage.${k} ${JSON.stringify(node[k])} != ${JSON.stringify(v)}`);
  }
  if (!title.startsWith(node.name)) fail(rel, `WebPage.name «${node.name}» не из <title> «${title}»`);
  if (JSON.stringify(node.isPartOf) !== JSON.stringify({ '@id': expectedWebsite['@id'] })) fail(rel, 'WebPage.isPartOf не ведёт на #website');
  // Ссылки узла страницы разрешаются в графе этой же страницы, а не где-то на сайте.
  const here = new Set(graph.map((n) => n['@id']));
  for (const key of ['mainEntity', 'breadcrumb', 'primaryImageOfPage']) {
    const id = node[key]?.['@id'];
    if (id && !here.has(id)) fail(rel, `WebPage.${key} ${id} не определён на этой странице`);
  }
  const article = graph.find((n) => n['@type'] === site.pages.article.schemaType);
  if (article && node.mainEntity?.['@id'] !== article['@id']) fail(rel, 'WebPage.mainEntity не ведёт на статью страницы');
  if (node.dateModified !== article?.dateModified) fail(rel, 'WebPage.dateModified расходится с датой статьи');
}

const defined = new Set();
const refs = [];
const collectRefs = (node, file) => {
  if (Array.isArray(node)) return node.forEach((n) => collectRefs(n, file));
  if (!node || typeof node !== 'object') return;
  const keys = Object.keys(node);
  if (keys.length === 1 && keys[0] === '@id') refs.push({ id: node['@id'], file });
  else Object.values(node).forEach((n) => collectRefs(n, file));
};

for (const file of htmlFiles(dist)) {
  const html = readFileSync(file, 'utf8');
  const rel = file.slice(dist.length + 1);
  // Версии Astro и Starlight наружу не отдаём: их никто не читает.
  if (html.includes('name="generator"')) fail(rel, 'meta generator в head');
  // Карта сайта объявлена только в robots.txt, одинаково на всех сайтах.
  if (html.includes('rel="sitemap"')) fail(rel, 'link rel=sitemap в head');
  // Ссылка на Markdown-копию — абсолютная и ведёт на собранный файл.
  const twin = html.match(/<link rel="alternate" type="text\/markdown" href="([^"]+)"/)?.[1];
  if (twin && !(twin.startsWith(`${site.url}/`) && existsSync(join(dist, new URL(twin).pathname)))) {
    fail(rel, `Markdown-копия ${twin} не собрана или адрес не абсолютный`);
  }
  // Маячок Cloudflare Web Analytics: ровно один на странице и обязательно с defer.
  const beacons = html.match(/<script\b[^>]*static\.cloudflareinsights\.com\/beacon\.min\.js[^>]*>/g) ?? [];
  if (html.includes('og:title') && (beacons.length !== 1 || !/\sdefer(\s|=|>)/.test(beacons[0]))) {
    fail(rel, `маячок Cloudflare: ${beacons.length} шт., ожидался один с defer`);
  }
  if (!html.includes('og:title')) continue; // редиректы и служебные страницы без head сайта
  const isRu = rel === 'ru/index.html' || rel.startsWith('ru/');
  const lang = site.langs[isRu ? 'ru' : 'en'];

  // Видимая ссылка на главную студии: русские страницы ведут на /ru/, английские на корень.
  const studioHome = isRu ? 'https://laviolab.com/ru/' : 'https://laviolab.com/';
  for (const [, href] of html.matchAll(/href="(https:\/\/laviolab\.com(?:\/ru)?\/)"/g)) {
    if (href !== studioHome) fail(rel, `ссылка на студию ${href}, ожидалось ${studioHome}`);
  }
  // Строка копирайта, единая на сайтах студии (PP-920).
  const copyright = isRu
    ? /© 2026 Pet Project Atlas разработано <a href="https:\/\/laviolab\.com\/ru\/geo-prodvizhenie\/"[^>]*>LaVioLab<\/a>\. Все права защищены\./
    : /© 2026 Pet Project Atlas developed by <a href="https:\/\/laviolab\.com\/ru\/geo-prodvizhenie\/"[^>]*>LaVioLab<\/a>\. All rights reserved\./;
  if (!copyright.test(html)) fail(rel, 'нет строки копирайта «© 2026 Pet Project Atlas … LaVioLab» в подвале');

  // Язык карточки — язык текста: fallback-страница под /ru/ отдаёт английский и ведёт og:url на оригинал.
  const ogUrl = meta(html, 'property', 'og:url');
  const canonical = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
  if (ogUrl !== canonical) fail(rel, `og:url ${ogUrl} != canonical ${canonical}`);
  const card = site.langs[ogUrl && new URL(ogUrl).pathname.startsWith('/ru/') ? 'ru' : 'en'];
  const alternates = [...html.matchAll(/<link rel="alternate" hreflang="(\w+)"/g)]
    .map(([, h]) => h)
    .filter((h) => h in site.langs && site.langs[h] !== card)
    .map((h) => site.langs[h].ogLocale);
  const gotAlternates = [...html.matchAll(/<meta property="og:locale:alternate" content="([^"]*)"/g)].map(([, v]) => v);
  if (JSON.stringify(gotAlternates) !== JSON.stringify(alternates)) {
    fail(rel, `og:locale:alternate ${gotAlternates} != ${alternates}`);
  }
  const isHomePage = rel === 'index.html' || rel === 'ru/index.html';
  if (isHomePage && meta(html, 'property', 'og:title') !== html.match(/<title>([^<]*)<\/title>/)?.[1]) {
    fail(rel, 'og:title главной расходится с <title>');
  }
  if (isHomePage && meta(html, 'property', 'og:type') !== 'website') fail(rel, 'og:type главной не website');

  const og = site.ogImage;
  for (const [attr, name, want] of [
    ['property', 'og:image', card.ogImage],
    ['property', 'og:image:type', og.type],
    ['property', 'og:image:width', String(og.width)],
    ['property', 'og:image:height', String(og.height)],
    ['property', 'og:image:alt', card.ogAlt],
    ['property', 'og:locale', card.ogLocale],
    ['name', 'twitter:image', card.ogImage],
    ['name', 'twitter:card', site.twitterCard],
    ['property', 'og:site_name', lang.siteName],
  ]) {
    const got = meta(html, attr, name);
    if (got !== want) fail(rel, `${name}: ${got} != ${want}`);
  }
  for (const field of ['title', 'description', 'image']) {
    const tw = meta(html, 'name', `twitter:${field}`);
    const ogv = meta(html, 'property', `og:${field}`);
    if (tw === undefined || tw !== ogv) fail(rel, `twitter:${field} ${tw} != og:${field} ${ogv}`);
  }

  const graph = graphOf(html);
  if (!graph) {
    // 404 и подобные: без графа.
    if (!rel.startsWith('404')) fail(rel, 'нет JSON-LD');
    continue;
  }
  for (const node of graph) if (node['@id']) defined.add(node['@id']);

  if (graph.some((n) => n['@type'] === 'Organization' && n['@id'] !== site.website.studio['@id'])) fail(rel, 'своей Organization нет: атлас — WebSite');
  const studio = graph.find((n) => n['@id'] === site.website.studio['@id']);
  if (studio && JSON.stringify(studio) !== JSON.stringify(site.website.studio)) fail(rel, 'узел студии не компактный');
  // Один WebSite на весь сайт: тот же @id и состав на каждой странице, во всех блоках ld+json.
  const sites = allLdNodes(html).filter((n) => n['@type'] === 'WebSite');
  if (sites.length !== 1) fail(rel, `WebSite: ${sites.length} шт., ожидался один`);
  else if (JSON.stringify(sites[0]) !== JSON.stringify(expectedWebsite)) fail(rel, 'WebSite расходится с site.json');
  for (const node of graph) {
    if (node.isPartOf && JSON.stringify(node.isPartOf) !== JSON.stringify({ '@id': expectedWebsite['@id'] })) {
      fail(rel, `${node['@type']}.isPartOf ${JSON.stringify(node.isPartOf)} не ведёт на ${expectedWebsite['@id']}`);
    }
  }
  checkPageNode(rel, html, graph, canonical);
  collectRefs(graph, rel);
  // Свои Person, Organization, WebSite, Service и Blog, на которые ссылается страница, определены в её же графе, по разу (ТЗ Любы 6395, 6399).
  const ownId = /^https:\/\/([a-z0-9-]+\.)?(laviolab|smolevich)\.com\/([^#]*\/)?#(organization|website|person|liubov|service|blog)$/;
  const pageIds = graph.map((n) => n['@id']).filter(Boolean);
  for (const { id } of refs.filter((r) => r.file === rel)) if (ownId.test(id) && !pageIds.includes(id)) fail(rel, `свой узел не определён на странице: ${id}`);
  for (const id of new Set(pageIds)) if (ownId.test(id) && pageIds.filter((x) => x === id).length > 1) fail(rel, `узел повторяется: ${id}`);
}

// @id разрешается среди узлов сайта; внешние узлы студии и людей — только по хосту.
for (const { id, file } of refs) {
  const host = new URL(id).hostname;
  const external = EXTERNAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)) && host !== new URL(site.url).hostname;
  if (!external && !defined.has(id)) fail(file, `@id не разрешается: ${id}`);
}

if (errors.length) {
  console.error(`seo: ${errors.length} расхождений\n${errors.slice(0, 40).join('\n')}`);
  process.exit(1);
}
console.log(`seo: dist сверён с src/seo/site.json, @id разрешены (${refs.length} ссылок)`);
