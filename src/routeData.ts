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
import {
  dropUnwrittenAlternates,
  hasRussianVersion,
  pointAtOriginal,
  writtenTranslations,
} from '../scripts/lib/locales.mjs';

// Русские страницы-компоненты (src/pages/ru/terms.astro) — такие же переводы,
// как документы коллекции: им нужна та же пара hreflang, что в sitemap.
const RU_PAGES = Object.keys(import.meta.glob('./pages/ru/**/*.astro')).map((file) => file.replace('./pages/', ''));
const WRITTEN = writtenTranslations([...(await getCollection('docs')).map((entry) => entry.id), ...RU_PAGES]);

export const onRequest = defineRouteMiddleware((context) => {
  const route = context.locals.starlightRoute;
  const isFallback = Boolean(route.isFallback);

  route.head = dropUnwrittenAlternates(route.head, {
    isFallback,
    hasRussian: hasRussianVersion(context.url.pathname, WRITTEN),
  });

  if (isFallback) route.head = pointAtOriginal(route.head);

  route.head = siteHeadTags(route.head, { notFound: route.entry.id === '404' });

  // Starlight links the site title to "/ru"; the server answers that with a 301 to "/ru/",
  // so every Russian page sent crawlers into a redirect.
  if (!route.siteTitleHref.endsWith('/')) route.siteTitleHref += '/';
});
