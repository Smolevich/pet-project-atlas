# One parameter file per site: `src/seo/site.json`

Site-level SEO values live in `src/seo/site.json`; nothing else in the repo repeats them by hand.

| Block | What it sets |
|---|---|
| `url`, `twitterCard` | site origin, `twitter:card` (Starlight sets the tag, the check compares it) |
| `ogImage` | `og:image`, its width and height, `twitter:image` |
| `langs.<en, ru>` | per language: locale, site name, site description, organization description, slogan, `og:image:alt` |
| `organization` | JSON-LD `Organization`: id, logo, email, contact point, `areaServed`, founding date, founder, parent, `sameAs`, `knowsAbout` |
| `authorId` | `@id` of the author `Person` (smolevich.com); the node itself is not published here |
| `pages` | JSON-LD type of an article page (`TechArticle`) |

Generation: `astro.config.mjs` takes site URL, title and description from the file; `src/components/Head.astro`
writes the OG image tags and the JSON-LD graph through `scripts/lib/schema.mjs`. The home page of each language
carries `Organization`; every other page points at it through `WebSite.publisher`.

Page title, description, `og:title` and hreflang are not in the file: they come from page frontmatter and Starlight.

Decisions: email is the studio's, `parentOrganization` is the studio, founder is the person node on laviolab.com,
`areaServed` is Serbia and Worldwide, no phone, no postal address. Their `@id`s are references and are not changed here.

## Check

```
npm run build && npm run check:seo
```

`scripts/seo-built.check.mjs` reads `dist/`: OG and Twitter tags per language, the `Organization` against the file,
and every `@id` reference. References resolve against nodes defined anywhere on the site; external ones on
`smolevich.com` and `laviolab.com` are allowed. CI runs it after `check:links`. Unit tests are in
`scripts/lib/schema.test.mjs`.

To change a value, edit `site.json`, rebuild and run the check.
