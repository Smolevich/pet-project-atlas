# The language switcher is made of links

2 January 2027.

## Problem
47 pages (/ru/) could not be reached from the home page by following links: the Starlight switcher is a
`<select>` and the only way from one language to another was its script.

## What we decided and why
- `LanguageSelect` is overridden: a `<details>` list that looks like the old picker, with `<a href hreflang lang>` items.
- A language the page is not written in gets no item, so no link leads to a missing page (the 404 page shows only its own).
- The switches are now counted as clicks, under their own names.
- `check:links` fails when a sitemap page cannot be reached by links from the home page.
- The query and the anchor are added to a link at the moment it is used; the served `href` stays clean.
- Every built page is checked for its own links to its translations.
