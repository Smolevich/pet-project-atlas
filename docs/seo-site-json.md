# One parameter file per site: `src/seo/site.json`

Site-level SEO values live in `src/seo/site.json`; nothing else in the repo repeats them by hand.

| Block | What it sets |
|---|---|
| `url`, `twitterCard` | site origin, `twitter:card` (Starlight sets the tag, the check compares it) |
| `ogImage` | `og:image:type`, width and height (all cards share them), `twitter:image` |
| `langs.<en, ru>` | per language: locale, `og:locale` (`ogLocale`, `en_US` form), site name, site description, JSON-LD WebSite description (`schemaDescription`), `og:image` card with text in that language (`ogImage`) and its `og:image:alt` |
| `website` | JSON-LD `WebSite` extras: `alternateName`, the compact studio node (home pages), image and `about` topics (home pages only), publisher (the studio by `@id`); no `sameAs`: the GitHub repo is source code, not the resource |
| `authorId` | `@id` of the author `Person` (smolevich.com); the node itself is not published here |
| `pages` | JSON-LD type of an article page (`TechArticle`) |

Generation: `astro.config.mjs` takes site URL, title and description from the file; `src/components/Head.astro`
writes the OG image tags and the JSON-LD graph through `scripts/lib/schema.mjs`. The site is a `WebSite`, not an
`Organization`: the home page of each language adds description, image and `about`; every page has the same publisher.

Page title, description and hreflang are not in the file: they come from page frontmatter and Starlight.
`scripts/lib/og.mjs` (called from `src/routeData.ts`) derives the rest of Open Graph from them: `og:title` is the
page `<title>` without the ` | Pet Project Atlas` suffix, `og:locale:alternate` follows the hreflang links (a page
without a translation gets none), `og:type` is `website` on the home pages and the legal pages, `article` on the rest.

Decisions (review PP-2271): no `Organization` and no `parentOrganization`; the author and creator are the person node on smolevich.com,
the publisher is the studio node on laviolab.com. Their `@id`s are references and are not changed here.

## Check

```
npm run build && npm run check:seo
```

`scripts/seo-built.check.mjs` reads `dist/`: OG and Twitter tags per language, the `WebSite` against the file (no `Organization`),
and every `@id` reference. References resolve against nodes defined anywhere on the site; external ones on
`smolevich.com` and `laviolab.com` are allowed. CI runs it after `check:links`. Unit tests are in
`scripts/lib/schema.test.mjs`.

To change a value, edit `site.json`, rebuild and run the check.
