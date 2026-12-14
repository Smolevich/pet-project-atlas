# One parameter file per site: `src/seo/site.json`

Site-level SEO values live in `src/seo/site.json`; nothing else in the repo repeats them by hand.

| Block | What it sets |
|---|---|
| `url`, `twitterCard` | site origin, `twitter:card` (Starlight sets the tag, the check compares it) |
| `ogImage` | `og:image:type`, width and height (all cards share them), `twitter:image` |
| `langs.<en, ru>` | per language: locale, `og:locale` (`ogLocale`, `en_US` form), site name, site description, `og:image` card with text in that language (`ogImage`) and its `og:image:alt` |
| `website` | the one JSON-LD `WebSite` node: `alternateName`, `description` (one, in English), `inLanguage` (all site languages), image, `about` topics (as `Thing`), publisher (the studio by `@id`); the compact studio node (home pages); no `sameAs`: the GitHub repo is source code, not the resource |
| `authorId` | `@id` of the author `Person` (smolevich.com); the node itself is not published here |
| `pages` | JSON-LD type of an article page (`TechArticle`) |

Generation: `astro.config.mjs` takes site URL, title and description from the file; `src/components/Head.astro`
writes the OG image tags and the JSON-LD graph through `scripts/lib/schema.mjs`. The site is a `WebSite`, not an
`Organization`: one node `https://atlas.smolevich.com/#website`, identical on every page in both languages; articles point
to it with `isPartOf`. No `creator` (it would repeat `author`) and no `dateModified` (dates belong to articles).

Every public page also has one `WebPage` node (PP-2295), built from the page itself, not from the file:
`@id` `<canonical>#webpage`, `url` = canonical, `name` = `<title>` without the site suffix, `description` = the page
description, `inLanguage` = the language of the text (a string), `isPartOf` → `#website`. Article pages point
`mainEntity` at their `#article` and `breadcrumb` at their `#breadcrumbs`, and repeat the article's `dateModified`
(from `updated:`; none without it). The home pages have no article: `about` lists the seven route sections in the
page's language (`routeTopics` from `scripts/lib/sections.mjs`). No `primaryImageOfPage`: the only image is the
social card. The 404 has no page node. FAQ blocks (`#faq`, no `url`) are sections of the page, not page nodes.

Page title, description and hreflang are not in the file: they come from page frontmatter and Starlight.
`scripts/lib/og.mjs` (called from `src/routeData.ts`) derives the rest of Open Graph from them: `og:title` is the
page `<title>` without the ` | Pet Project Atlas` suffix, `og:locale:alternate` follows the hreflang links (a page
without a translation gets none), `og:type` is `website` on the home pages and the legal pages, `article` on the rest.

Decisions (review PP-2271): no `Organization` and no `parentOrganization`; the author is the person node on smolevich.com,
the publisher is the studio node on laviolab.com. Their `@id`s are references and are not changed here.

## Check

```
npm run build && npm run check:seo
```

`scripts/seo-built.check.mjs` reads `dist/`: OG and Twitter tags per language, exactly one `WebSite` per page equal to the file (no `Organization`), `isPartOf` → `#website`, exactly one page node with the fields above whose references resolve on the same page,
and every `@id` reference. References resolve against nodes defined anywhere on the site; external ones on
`smolevich.com` and `laviolab.com` are allowed. CI runs it after `check:links`. Unit tests are in
`scripts/lib/schema.test.mjs`.

To change a value, edit `site.json`, rebuild and run the check.
