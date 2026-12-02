import type { APIRoute } from 'astro';
import { analyticsDictionary } from '../../scripts/lib/site-clicks.mjs';

// The click dictionary for the dashboard (analytics.smolevich.com): labels of the clicks the
// visit counter records and the site's goal. Public: names of links, nothing about visitors.
export const GET: APIRoute = () =>
  new Response(`${JSON.stringify(analyticsDictionary, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
