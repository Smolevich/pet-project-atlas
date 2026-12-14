/**
 * Правит <head> перед рендером: страница не должна обещать перевода, которого
 * нет. Starlight собирает hreflang по списку локалей, не спрашивая, написана ли
 * страница на этом языке, — поэтому каждый непереведённый адрес уходил в выдачу
 * как русская версия с английским текстом.
 *
 * Почему middleware, а не переопределённый Head.astro: head — часть route data,
 * а официальный способ её менять — routeMiddleware. Компонент получает уже
 * собранный массив и может только нарисовать его целиком.
 */

import { getCollection } from 'astro:content';
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { siteHeadTags } from '../scripts/lib/head.mjs';
import { markdownLink } from '../scripts/lib/markdown-pages.mjs';
import { openGraphTags } from '../scripts/lib/og.mjs';
import {
  dropUnwrittenAlternates,
  hasRussianVersion,
  pointAtOriginal,
  writtenTranslations,
} from '../scripts/lib/locales.mjs';

// Русские страницы-компоненты (src/pages/ru/terms.astro) — такие же переводы,
// как документы коллекции: им нужна та же пара hreflang, что в sitemap.
const RU_PAGES = Object.keys(import.meta.glob('./pages/ru/**/*.astro')).map((file) => file.replace('./pages/', ''));
const DOCS = (await getCollection('docs')).map((entry) => entry.id);
const WRITTEN = writtenTranslations([...DOCS, ...RU_PAGES]);
// Route data names the home page '' where the collection says 'index'.
const pageId = (id: string) => id.replace(/(^|\/)index$/, '');
const DOC_IDS = new Set(DOCS.map(pageId));

export const onRequest = defineRouteMiddleware((context) => {
  const route = context.locals.starlightRoute;
  const isFallback = Boolean(route.isFallback);

  route.head = dropUnwrittenAlternates(route.head, {
    isFallback,
    hasRussian: hasRussianVersion(context.url.pathname, WRITTEN),
  });

  if (isFallback) route.head = pointAtOriginal(route.head);

  route.head = siteHeadTags(route.head, { notFound: route.entry.id === '404' });

  // Articles are the docs pages; the home pages (splash), the 404 and the legal pages are not.
  const isDocPage = DOC_IDS.has(pageId(route.entry.id));
  const website = route.entry.data.template === 'splash' || !isDocPage || route.entry.id === '404';
  // A fallback page carries English text and points at the English original, so it shares its card.
  route.head = openGraphTags(route.head, { lang: route.entryMeta.lang, website });

  // A Markdown twin only for a written page of the docs collection that search engines may index:
  // not the 404, not an untranslated fallback, not noindex, not the legal pages in src/pages.
  const canonical = route.head.find((t) => t.tag === 'link' && t.attrs?.rel === 'canonical')?.attrs?.href;
  const closed = route.head.some((t) => t.tag === 'meta' && t.attrs?.name === 'robots' && String(t.attrs.content).includes('noindex'));
  if (isDocPage && !isFallback && !closed && route.entry.id !== '404' && typeof canonical === 'string') {
    route.head.push(markdownLink(canonical));
  }

  // The generator tags advertise the exact Astro and Starlight versions and nothing reads them.
  route.head = route.head.filter((t) => !(t.tag === 'meta' && t.attrs?.name === 'generator'));
  // Starlight adds <link rel="sitemap">; the sitemap is announced in robots.txt only, the same way on every site.
  route.head = route.head.filter((t) => !(t.tag === 'link' && t.attrs?.rel === 'sitemap'));

  // Starlight links the site title to "/ru"; the server answers that with a 301 to "/ru/",
  // so every Russian page sent crawlers into a redirect.
  if (!route.siteTitleHref.endsWith('/')) route.siteTitleHref += '/';
});
