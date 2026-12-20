---
title: "SPA and AI search: what to check"
sidebar:
  order: 8
description: My React site looked fine in a browser and showed "Loading..." to anything that does not run JavaScript. Five things I check on a single-page app now, with the commands for an agent.
updated: 2026-12-20
sources:
  - curl, site smolevich.com, measured 2026-12-20
  - Readability 0.6.0, site smolevich.com, measured 2026-12-20
  - Playwright, site smolevich.com, measured 2026-12-20
  - PageSpeed Insights mobile, site smolevich.com, measured 2026-12-20
  - Lighthouse 13.9.1 mobile, site smolevich.com, measured 2026-12-20
  - AI crawlers do not run JavaScript, a study by Vercel and MERJ — https://vercel.com/blog/the-rise-of-the-ai-crawler
  - The 12800-byte default for progressiveChunkSize in React 19.2.3 — https://github.com/facebook/react/blob/v19.2.3/packages/react-server/src/ReactFizzServer.js#L420
  - renderToString passes Infinity for the same threshold — https://github.com/facebook/react/blob/v19.2.3/packages/react-dom/src/server/ReactDOMLegacyServerImpl.js#L72
  - The prerender API and its options — https://react.dev/reference/react-dom/static/prerender
  - hydrateRoot and what a hydration mismatch is — https://react.dev/reference/react-dom/client/hydrateRoot
  - React error 418, server and client HTML differ — https://react.dev/errors/418
  - The text extractor Firefox Reader View uses — https://github.com/mozilla/readability
  - The 2.5-second line for a good LCP — https://web.dev/articles/lcp
  - The 200 ms line for Total Blocking Time — https://developer.chrome.com/docs/lighthouse/performance/lighthouse-total-blocking-time
---

## What we are solving

My personal site, smolevich.com, is a React single-page app — an SPA, where the browser builds the page with JavaScript. I prerender every route at build time, so the HTML should already hold the text. In a browser it looked perfect.

On 20 December 2026 an outside audit fetched all 50 pages from the sitemap without JavaScript. 29 of them showed one word: "Loading...". The crawlers behind ChatGPT, Claude and Perplexity do not run JavaScript, according to a study by Vercel and MERJ. For them those 29 pages were empty.

The same day I fixed that and three more problems of the same family. Below is what each one looked like, how I found it, and the check that now catches it.

## Steps

### 1. What does a crawler without JavaScript get

Fetch the page the way a crawler does and look for a sentence you can see on screen:

```bash
curl -s https://smolevich.com/ru/ | grep -c 'a sentence from the page'
```

Then run Readability over the same HTML. Readability is the library behind Firefox Reader View: it takes a page and returns only the main text. I use it as a stand-in for a fetcher that keeps the text and drops the rest. On my broken pages it returned only "Loading...".

The text was in the HTML, so a grep for a sentence finds it and shows nothing wrong. It sat in a hidden block, and that is the next step.

### 2. Is the text hidden behind "Loading..."

I had switched the build from `renderToString` to `prerender` from `react-dom/static`, React 19. Prerender is the build step that turns each route into static HTML. The new function splits big blocks out by default.

The blocks in question are Suspense blocks — parts of the page React may show later, with a fallback until then. When a block is bigger than `progressiveChunkSize`, 12,800 bytes by default, prerender cuts it out and leaves `<template id="B:0">` plus the fallback in its place, which on my site said "Loading...".

The real content goes into a separate `<div hidden id="S:0">`, and a small inline script, `$RC`, swaps it in. Without JavaScript the swap never happens.

`renderToString` passes `Infinity` for that threshold, so before the switch nothing was cut. Russian pages crossed the line more often, because Cyrillic takes two bytes per letter in UTF-8.

The fix is one option:

```js
await prerender(tree, { progressiveChunkSize: Infinity });
```

And a test over the built `dist/`, because my old tests compared `textContent`, and that includes hidden text. It fails if a page has any of the three markers inside `#root`:

```bash
grep -rlE '<template id="B:|hidden id="S:|\$RC\(' dist --include=index.html
```

A block can also be cut below the size limit, when it holds stylesheets with `precedence` or images React waits for. The same grep catches that. After the fix: 0 of 50 pages with markers, measured by me in the evening of 20 December.

### 3. Does JavaScript add a second title

Four pages — both blog indexes, the AI bot page and the benchmark methodology — were not hydrated. Hydration is React attaching to the HTML that is already there. These pages used `createRoot` instead, which throws the HTML away and draws the page again.

So after JavaScript each of them had two `title` tags, two `description` tags and two `canonical` links. On the bot page the two titles even differed. A crawler that does run JavaScript, like Google, then gets two answers to the same question and has to pick one of them on its own.

The fix had two parts. I switched them to `hydrateRoot`, and the build now puts the page's starting data into the HTML. Before that, the bot page fetched its leaderboard from the API in the browser, and the blog index built its post list in `useEffect`, so the prerendered HTML had an empty list.

Hydration then failed with React error #418 — the HTML from the server does not match what the browser draws. Two things differed.

Dates were formatted with `Intl` and came out differently on the build machine and in the browser, and the API address was the dev one at build time and the production one in the browser. I now format dates in UTC by hand and use the production address on both sides.

After the fix, Playwright counted one `title`, one `description` and one `canonical` on each of the 50 pages, and no console errors.

### 4. Does a heavy chunk load before anyone scrolls

My GPU-market article has a 3D scheme built on three.js. It was lazy: an `IntersectionObserver` with `rootMargin: '300px'` loaded the chunk when the scheme came near the screen.

On a phone the placeholder already sits on the first screen, so the observer fired the moment the page opened and the chunk loaded with no scroll at all. The audit measured Total Blocking Time — how long the main thread was too busy to answer a tap — at 140 to 310 ms over four runs. Lighthouse treats 200 ms as the line.

Now the observer starts only after the first `scroll`, `wheel`, `touchmove` or `keydown`. A "Show 3D scheme" button was the other option, and I dropped it because it adds a click for every reader and new copy in two languages.

### 5. Did LCP actually move

LCP, Largest Contentful Paint, is when the biggest piece of the page appears. Google calls 2.5 seconds or less good.

| Page | Before, PageSpeed Insights | After, local Lighthouse |
|---|---|---|
| `/blog/` | 2.9 s | 0.92–0.99 s |
| `/smolevich-ai-bot/` | 2.7 s | 1.06 s |
| `/benchmark-methodology/` | 3.5 s | 0.91–0.92 s |

The two columns come from different methods, so read the direction and not the ratio. The "before" figures are one PageSpeed Insights mobile run per page, from the audit.

For "after" the PageSpeed API refused me on a daily quota, so I ran Lighthouse 13.9.1 locally, mobile profile, three runs per page. PageSpeed runs Lighthouse too, but on Google's servers, so the same page gets different numbers there.

On the GPU article the same local Lighthouse gave Total Blocking Time 0 ms in all three runs.

## What did not work

- **A grep for the text**. The words were in the HTML, so a grep for a sentence passed. They were inside `hidden`, and only Readability and the three markers showed the problem.
- **My own tests**. They compared `textContent` of the prerendered root against the page. `textContent` reads hidden nodes too, so 29 broken pages passed every test.
- **A comment in my own build script**. It said `prerender` waits for lazy pages, which is true. It still leaves "Loading..." for every block above the threshold, and the comment made the build look safe.
- **Hydrating the data pages as they were**. Switching `createRoot` to `hydrateRoot` alone gave error #418, because the dates and the API address differed between the build and the browser.
- **Measuring "after" the way the audit measured "before"**. The PageSpeed Insights API answered with a daily quota error for all twelve runs, so the table mixes two methods.

## Verify

- `curl -s <page> | grep -cE '<template id="B:|hidden id="S:|\$RC\('` prints 0 on every page from your sitemap.
- Readability over the raw HTML returns your real text, not "Loading...". On my site the shortest page gave 446 characters.
- In a browser after JavaScript, `document.querySelectorAll('title').length` is 1, and the same for `meta[name="description"]` and `link[rel="canonical"]`.
- The console has no "Minified React error #418" and no "Hydration failed".
- DevTools → Network on a phone profile, no scroll: the heavy chunk is absent. On my GPU article `GpuMarket-*.js` loaded 0 times before the scroll and once after it.
- PageSpeed Insights, mobile, three runs: LCP under 2.5 s, Total Blocking Time under 200 ms.

## Instructions for your agent

Give these to Claude Code, Codex or any agent with a shell. Replace `https://example.com` with your site; the scripts need Node and `npm i playwright jsdom @mozilla/readability` in an empty folder.

**1. All URLs from the sitemap, and markers without JavaScript.**

```bash
SITE=https://example.com
curl -s $SITE/sitemap.xml | grep -o '<loc>[^<]*</loc>' | sed 's/<[^>]*>//g' > urls.txt
while read -r u; do
  n=$(curl -s "$u" | grep -cE '<template id="B:|hidden id="S:|\$RC\(|Loading\.\.\.')
  echo "$n $u"
done < urls.txt | sort -rn | head
```

Any line that does not start with 0 is a page a crawler sees half-empty. A page that really prints the word Loading will show up too, so open it and look.

**2. What Readability extracts without JavaScript.** Save as `readability.mjs`, run `node readability.mjs urls.txt`.

```js
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';

for (const url of readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean)) {
  const html = await (await fetch(url)).text();
  const text = new Readability(new JSDOM(html, { url }).window.document).parse()?.textContent ?? '';
  console.log(text.trim().length, url, JSON.stringify(text.trim().slice(0, 60)));
}
```

A short length or a "Loading" preview means the text is not reachable without JavaScript.

**3. Head tags and hydration errors after JavaScript.** Save as `after-js.mjs`, run `node after-js.mjs urls.txt`.

```js
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const browser = await chromium.launch();
for (const url of readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean)) {
  const page = await browser.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: 'networkidle' });
  const tags = await page.evaluate(() => ['title', 'meta[name="description"]', 'link[rel="canonical"]']
    .map((s) => document.querySelectorAll(s).length).join('/'));
  console.log(tags, errors.some((e) => /#418|Hydration/i.test(e)) ? 'HYDRATION' : 'ok', url);
  await page.close();
}
await browser.close();
```

Anything other than `1/1/1 ok` needs a look.

**4. A heavy chunk before the first scroll.** Save as `lazy.mjs` and set the chunk name pattern for your bundle.

```js
import { chromium } from 'playwright';

const [url, pattern] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 823 }, isMobile: true });
let hits = 0;
page.on('request', (r) => { if (new RegExp(pattern).test(r.url())) hits++; });
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
console.log('before scroll:', hits);
await page.mouse.wheel(0, 600);
await page.waitForTimeout(4000);
console.log('after scroll:', hits);
await browser.close();
```

Run it as `node lazy.mjs https://example.com/article/ 'Scene-.*\.js'`. Before the scroll it should print 0.

**5. In the repository, after the build.** If the site prerenders with React, add the grep from step 2 of Steps as a test over `dist/` and fail the build on any match.

Related: crawler access is in [AI crawlers and llms.txt](/geo/llms-txt-and-crawlers/), and a duplicate JSON-LD graph after JavaScript on the same site is in [One person, many sites](/geo/one-person-many-sites/).
