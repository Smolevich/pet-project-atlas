// Сверка собранного dist/ с src/seo/site.json: meta, OG, Twitter, JSON-LD и разрешение @id.
// Запуск: node scripts/seo-built.check.mjs dist (после npm run build; в CI — отдельным шагом).
// Не *.test.mjs намеренно: `npm test` идёт до сборки, а этой проверке нужен dist/.
import { readFileSync, readdirSync, statSync } from 'node:fs';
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

function graphOf(html) {
  const raw = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1];
  return raw ? JSON.parse(raw)['@graph'] : null;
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
  if (!html.includes('og:title')) continue; // редиректы и служебные страницы без head сайта
  const rel = file.slice(dist.length + 1);
  const isRu = rel === 'ru/index.html' || rel.startsWith('ru/');
  const lang = site.langs[isRu ? 'ru' : 'en'];

  const og = site.ogImage;
  for (const [attr, name, want] of [
    ['property', 'og:image', og.url],
    ['property', 'og:image:width', String(og.width)],
    ['property', 'og:image:height', String(og.height)],
    ['property', 'og:image:alt', lang.ogAlt],
    ['name', 'twitter:image', og.url],
    ['name', 'twitter:card', site.twitterCard],
    ['property', 'og:site_name', lang.siteName],
  ]) {
    const got = meta(html, attr, name);
    if (got !== want) fail(rel, `${name}: ${got} != ${want}`);
  }

  const graph = graphOf(html);
  if (!graph) {
    // 404 и подобные: без графа.
    if (!rel.startsWith('404')) fail(rel, 'нет JSON-LD');
    continue;
  }
  for (const node of graph) if (node['@id']) defined.add(node['@id']);

  const isHome = rel === 'index.html' || rel === 'ru/index.html';
  const org = graph.find((n) => n['@type'] === 'Organization');
  if (isHome && !org) fail(rel, 'на главной нет Organization');
  if (!isHome && org) fail(rel, 'Organization не на главной');
  if (org) {
    const o = site.organization;
    const want = {
      '@id': o['@id'], name: lang.siteName, url: o.url, image: o.image, description: lang.orgDescription,
      slogan: lang.slogan, email: o.email, foundingDate: o.foundingDate, founder: o.founder,
      parentOrganization: o.parentOrganization, sameAs: o.sameAs, knowsAbout: o.knowsAbout, areaServed: o.areaServed,
    };
    for (const [k, v] of Object.entries(want)) {
      if (JSON.stringify(org[k]) !== JSON.stringify(v)) fail(rel, `Organization.${k} расходится с site.json`);
    }
    if ('telephone' in org) fail(rel, 'телефон не публикуется');
  }
  collectRefs(graph, rel);
}

// @id разрешается среди узлов сайта; внешние узлы студии и людей — только по хосту.
for (const { id, file } of refs) {
  const host = new URL(id).hostname;
  const external = EXTERNAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)) && host !== new URL(site.url).hostname;
  if (!external && !defined.has(id)) fail(file, `@id не разрешается: ${id}`);
}
if (!defined.has(site.organization['@id'])) fail('dist', 'Organization нигде не определена');

if (errors.length) {
  console.error(`seo: ${errors.length} расхождений\n${errors.slice(0, 40).join('\n')}`);
  process.exit(1);
}
console.log(`seo: dist сверён с src/seo/site.json, @id разрешены (${refs.length} ссылок)`);
