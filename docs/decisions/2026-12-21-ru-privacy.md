# Russian privacy page at /ru/privacy/

21 December 2026.

## Problem
Search Console reported `https://atlas.smolevich.com/ru/privacy/` as 404.

## What we decided and why
- Nothing in the code linked to `/ru/privacy/`. The Starlight language switcher on `/privacy/` does: it builds
  `/ru/<same path>/` for every page without asking whether a translation exists. That is how Google found it.
- The English page exists, and the terms already have a Russian pair in `src/pages/ru/terms.astro`. Privacy got
  the same: `src/pages/ru/privacy.astro` is a full translation of `/privacy/` with the same section anchors; the
  data section keeps the `kakie-dannye-my-sobiraem` anchor. Hiding the switcher on one page would mean a theme
  override for a single page; a translation is simpler and useful to readers.
- The route middleware (`src/routeData.ts`) and the sitemap pick up `src/pages/ru/*.astro` on their own, so the
  hreflang pair and the sitemap entry come without extra code.
- The Russian footer now links to `/ru/privacy/` and `/ru/privacy/#kakie-dannye-my-sobiraem`.
- The Russian block on the English `/privacy/` stays: outside links may point at its anchor.
- Both versions carry the same date, 20 December 2026.
- A test in `scripts/lib/locales.test.mjs` requires a Russian pair for every root-locale page component.
  Without the new page it fails with `[ '/privacy/' ]`.
