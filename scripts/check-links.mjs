#!/usr/bin/env node
/**
 * Проверяет, что каждая внутренняя ссылка собранного сайта во что-то попадает.
 * Внешняя сеть не нужна: dist лежит рядом и весь целиком помещается в память.
 *
 * Из-за отсутствия такой проверки favicon отдавал 404 на 47 страницах, а CI был
 * зелёный.
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { originalPath, russianPath } from './lib/locales.mjs';
import { extractAnchorHrefs, extractHrefs, extractIds, findBrokenAnchors, findBrokenLinks, findOrphans, switcherProblems } from './lib/links.mjs';

async function walk(dir, base = dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(full, base)));
    } else {
      files.push(path.relative(base, full).split(path.sep).join('/'));
    }
  }
  return files;
}

/** Адрес страницы по её файлу: 'ru/geo/index.html' -> '/ru/geo/'. */
const pathnameOf = (file) => `/${file.replace(/index\.html$/, '')}`;

function originOf(html) {
  const canonical = html.match(/<link[^>]*\brel=["']canonical["'][^>]*\bhref=["']([^"']+)["']/i);
  return canonical ? new URL(canonical[1]).origin : null;
}

async function main() {
  const dist = process.argv[2] ?? 'dist';
  const files = await walk(dist);

  const home = await readFile(path.join(dist, 'index.html'), 'utf8');
  const origin = originOf(home);
  if (!origin) {
    console.error(`${dist}/index.html: нет canonical, домен сайта взять неоткуда.`);
    process.exit(1);
  }

  // Страница 404 сама себя не проверяет: её canonical и hreflang указывают на
  // /404/, адрес, которого по смыслу не существует. Навигация у неё та же, что
  // на остальных 46 страницах, и там она проверяется.
  const scanned = files.filter((name) => name.endsWith('.html') && name !== '404.html');

  const pages = [];
  const htmlByPath = new Map();
  for (const file of scanned) {
    const html = await readFile(path.join(dist, file), 'utf8');
    htmlByPath.set(pathnameOf(file), html);
    pages.push({
      pathname: pathnameOf(file),
      hrefs: extractHrefs(html),
      anchors: extractAnchorHrefs(html),
      ids: extractIds(html),
    });
  }

  const broken = findBrokenLinks(pages, new Set(files), origin);
  for (const link of broken) {
    console.error(`${link.from}: ссылка ${link.href} ведёт в никуда — нет ${link.target}`);
  }

  const brokenAnchors = findBrokenAnchors(pages, origin);
  for (const link of brokenAnchors) {
    console.error(`${link.from}: ссылка ${link.href} ведёт на отсутствующий якорь ${link.target}`);
  }

  const sitemaps = files.filter((name) => /^sitemap-\d+\.xml$/.test(name));
  const listed = [];
  for (const file of sitemaps) {
    const xml = await readFile(path.join(dist, file), 'utf8');
    listed.push(...[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, loc]) => new URL(loc).pathname));
  }
  if (!listed.length) {
    console.error(`${dist}: карта сайта пуста, проверять входящие ссылки не по чему.`);
    process.exit(1);
  }
  const orphans = findOrphans(pages, listed, origin);
  for (const pathname of orphans) {
    console.error(`${pathname}: в карте сайта, но по ссылкам <a> с главной не дойти`);
  }

  // Карта сайта перечисляет только написанные страницы, поэтому перевод есть ровно там, где он в ней.
  const written = new Set(listed);
  htmlByPath.set('/404/', await readFile(path.join(dist, '404.html'), 'utf8'));
  let switcher = 0;
  for (const [pathname, html] of htmlByPath) {
    const russian = pathname.startsWith('/ru/');
    const target = russian ? originalPath(pathname) : russianPath(pathname);
    const expected = written.has(target) ? [{ href: target, lang: russian ? 'en' : 'ru' }] : [];
    for (const problem of switcherProblems(html, expected)) {
      console.error(`${pathname}: ${problem}`);
      switcher += 1;
    }
  }

  const total = pages.reduce((sum, page) => sum + page.hrefs.length, 0);
  const problems = broken.length + brokenAnchors.length + orphans.length + switcher;
  console.log(`Страниц: ${pages.length}. Ссылок: ${total}. Битых: ${broken.length + brokenAnchors.length}. Без входящих: ${orphans.length}. Ошибок переключателя: ${switcher}.`);
  process.exit(problems ? 1 : 0);
}

await main();
