/**
 * Проверка внутренних ссылок по собранному сайту. Чистая часть: вытащить ссылки
 * из HTML, решить, какая внутренняя, и посчитать, какому файлу она соответствует.
 * Обход dist и чтение файлов — в scripts/check-links.mjs.
 *
 * Якоря (#heading) не проверяются: ссылка ведёт на существующую страницу, а есть
 * ли там такой заголовок — отдельная задача и отдельный проход.
 */

import { decodeAttribute } from './llms.mjs';

const NON_HTTP = /^(?:mailto|tel|javascript|data|ftp):/i;

/** Все href из документа, в порядке появления. */
export function extractHrefs(html) {
  return [...html.matchAll(/\bhref=["']([^"']*)["']/gi)].map((match) => decodeAttribute(match[1]));
}

/** Все id элементов документа. Нужны отдельно от href: ссылка на страницу
 * может существовать, а названный в ней заголовок — уже нет. */
export function extractIds(html) {
  return [...html.matchAll(/\bid=["']([^"']*)["']/gi)].map((match) => decodeAttribute(match[1]));
}

function internalUrl(href, { origin, from = '/' }) {
  const value = href.trim();
  if (!value || NON_HTTP.test(value) || value.startsWith('//')) return null;

  const url = new URL(value, `${origin}${from}`);
  return url.origin === origin ? url : null;
}

/**
 * Путь внутри сайта или null, если ссылка ведёт наружу.
 * Абсолютный адрес на собственный домен считается внутренним: hreflang и canonical
 * пишутся именно так, и промахиваются они так же молча.
 */
export function internalPath(href, { origin, from = '/' }) {
  const value = href.trim();
  if (!value || value.startsWith('#')) return null;
  return internalUrl(value, { origin, from })?.pathname ?? null;
}

/**
 * Файлы, любой из которых закрывает ссылку. Статический хостинг отдаёт
 * `/tools/` из `tools/index.html`, а `/tools` — из него же или из `tools.html`.
 */
export function candidateFiles(pathname) {
  const path = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (!path) return ['index.html'];
  if (path.endsWith('/')) return [`${path}index.html`];
  return [path, `${path}/index.html`, `${path}.html`];
}

/**
 * Битые ссылки: у какой страницы, какая ссылка, во что она должна была попасть.
 * `pages` — [{ pathname, hrefs }], `files` — множество путей относительно dist.
 */
export function findBrokenLinks(pages, files, origin) {
  const broken = [];
  for (const page of pages) {
    for (const href of page.hrefs) {
      const target = internalPath(href, { origin, from: page.pathname });
      if (target === null) continue;
      if (candidateFiles(target).some((file) => files.has(file))) continue;
      broken.push({ from: page.pathname, href, target });
    }
  }
  return broken;
}

function decodedHash(hash) {
  if (!hash || hash === '#') return '';
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return hash.slice(1);
  }
}

function pageAt(pages, pathname) {
  return pages.get(pathname) ?? pages.get(pathname.endsWith('/') ? pathname.slice(0, -1) : `${pathname}/`);
}

/**
 * Битые якоря во внутренних ссылках. Якорь проверяется только у HTML-страниц:
 * fragment у PDF или другого файла имеет смысл для его собственного просмотрщика.
 */
export function findBrokenAnchors(pages, origin) {
  const byPath = new Map(pages.map((page) => [page.pathname, new Set(page.ids ?? [])]));
  const broken = [];

  for (const page of pages) {
    for (const href of page.hrefs) {
      const target = internalUrl(href, { origin, from: page.pathname });
      const id = target && decodedHash(target.hash);
      if (!target || !id) continue;

      const ids = pageAt(byPath, target.pathname);
      if (!ids || ids.has(id)) continue;
      broken.push({ from: page.pathname, href, target: `${target.pathname}#${id}` });
    }
  }
  return broken;
}

/** href обычных ссылок: <link> из head поисковик переходом не считает. */
export function extractAnchorHrefs(html) {
  return [...html.matchAll(/<a\s[^>]*?(?<=\s)href=["']([^"']*)["']/gi)].map((match) => decodeAttribute(match[1]));
}

/**
 * Пути из `expected`, до которых не дойти по ссылкам с главной. Ссылка со страницы,
 * на которую саму никто не ведёт, не в счёт: обходчик её не увидит.
 */
export function findOrphans(pages, expected, origin) {
  const byPath = new Map(pages.map((page) => [page.pathname, page]));
  const linked = new Set();
  const queue = ['/'];
  for (const from of queue) {
    for (const href of byPath.get(from)?.anchors ?? []) {
      const target = internalPath(href, { origin, from });
      if (!target || target === from || linked.has(target)) continue;
      linked.add(target);
      queue.push(target);
    }
  }
  return expected.filter((pathname) => !linked.has(pathname));
}

const attribute = (tag, name) => decodeAttribute(tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? '');

/**
 * Что не так с переключателем языка на странице. `expected` — ссылки на переводы, которые
 * на ней обязаны быть: [{ href, lang }]. Каждый экземпляр (шапка, меню) проверяется сам.
 */
export function switcherProblems(html, expected) {
  const menus = [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<details[^>]*\sdata-lang-menu[^>]*>([\s\S]*?)<\/details>/g)];
  if (!menus.length) return ['нет переключателя языка'];
  const want = expected.map(({ href, lang }) => `${href} hreflang=${lang} lang=${lang}`).sort().join('; ');
  return menus.flatMap(([, menu]) => {
    const items = [...menu.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(([, item]) => item);
    const got = [...menu.matchAll(/<a\s[^>]*>/g)]
      .map(([tag]) => `${attribute(tag, 'href')} hreflang=${attribute(tag, 'hreflang')} lang=${attribute(tag, 'lang')}`)
      .sort()
      .join('; ');
    const problems = items.some((item) => !item.trim()) ? ['пустой пункт в переключателе'] : [];
    return got === want ? problems : [...problems, `ссылки [${got}], ожидались [${want}]`];
  });
}
