import type { APIRoute } from 'astro';
import { getCollection, render } from 'astro:content';
import { analyticsDictionary, questionsOf } from '../../scripts/lib/site-clicks.mjs';

// The click dictionary for the dashboard (analytics.smolevich.com): labels of the clicks the
// visit counter records and the site's goal. Public: names of links, nothing about visitors.
// Built from the pages, so a new page, section or question brings its label along; the Russian
// text wins where there is one, since the dashboard is in Russian.
export const GET: APIRoute = async () => {
  const isRussian = (id: string) => /^ru(\/|$)/.test(id);
  const docs = (await getCollection('docs')).sort((a, b) => Number(isRussian(a.id)) - Number(isRussian(b.id)));
  const targets: [string, string][] = [
    ['privacy', 'Приватность'],
    ['terms', 'Условия'],
    ['anchor._top', 'Начало страницы'],
    ['anchor.mcp-server', 'MCP-сервер'],
    ['anchor.what-data-we-collect', 'Какие данные мы собираем'],
    ['anchor.kakie-dannye-my-sobiraem', 'Какие данные мы собираем'],
  ];
  for (const doc of docs) {
    targets.push([doc.id.split('/').at(-1)!, doc.data.title]);
    const { headings } = await render(doc);
    targets.push(...headings.map(({ slug, text }): [string, string] => [`anchor.${slug}`, `Раздел «${text}»`]));
  }
  const questions = docs.flatMap((doc) => questionsOf(doc.body ?? ''));
  const dictionary = analyticsDictionary({ targets: targets.filter(([name]) => /^[\x21-\x7e]+$/.test(name)), questions });
  return new Response(`${JSON.stringify(dictionary, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
