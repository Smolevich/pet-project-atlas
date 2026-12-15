---
title: One person, many sites
sidebar:
  order: 7
description: How to mark up several sites by one author so search engines and assistants see one person and one studio, not strangers with similar names.
updated: 2026-12-15
sources:
  - curl, site voice.smolevich.com, measured 2026-12-15
  - curl, site smolevich.com, measured 2026-12-15
  - Person, the schema.org type and its properties — https://schema.org/Person
  - Organization and its founder property — https://schema.org/Organization
  - ServiceChannel and availableLanguage — https://schema.org/ServiceChannel
  - Schema Markup Validator — https://validator.schema.org/
  - Google's Rich Results Test — https://search.google.com/test/rich-results
---

## What we are solving

I run 7 sites: a personal site, a few products and a studio site. Each one described me in its own way. One said "Founder at Voice AI", another listed the studio as one of my profiles, a third invented its own ID for me.

A search engine reading that sees several people with similar names. An assistant asked "who built this" has to guess.

Think of it as business cards. Seven cards with "Stan", "Stanislav" and a nickname do not prove they belong to one person. Put the same passport number and the same "find me here" list on every card, and anyone collecting them knows at once.

In schema.org markup the passport number is `@id`. The "find me here" list is `sameAs`. You issue the passport once, on the main site, and every other site points at it.

## Steps

1. Pick one `@id` for yourself and never change it: your main site plus `#person`, for example `https://smolevich.com/#person`. Not `#founder`, not `#author`, not an ID on the product's own domain.

2. Put a short `Person` with that `@id` on every site. The full biography lives on the main site only. The copy carries the same `url`, `alternateName` and `sameAs`, letter for letter.

   ```json
   {
     "@type": "Person",
     "@id": "https://smolevich.com/#person",
     "name": "Stanislav Shupilkin",
     "alternateName": ["Станислав Шупилкин", "Smolevich"],
     "url": "https://smolevich.com/",
     "affiliation": { "@id": "https://laviolab.com/#organization" },
     "sameAs": ["https://github.com/Smolevich", "https://www.linkedin.com/in/…"]
   }
   ```

3. Keep `sameAs` to outside profiles: social networks, GitHub, directories. Not your own `url`, and not your studio's site. The studio goes into `affiliation`.

4. Let products point at you. The product's `Organization` gets `founder` as a bare reference. Drop `jobTitle` and `worksFor` from the person on product sites, because you have more than one product.

   ```json
   {
     "@type": "Organization",
     "@id": "https://voice.smolevich.com/#org",
     "founder": { "@id": "https://smolevich.com/#person" },
     "parentOrganization": { "@id": "https://laviolab.com/#organization" }
   }
   ```

5. Give each site one `WebSite` node with `@id` set to `https://domain/#website`. The node stays the same on every language version: the language changes the page text, not the sign over the door.

6. Give each page one page node. Use `WebPage`, `AboutPage` for an about page, `ProfilePage` for a personal page. The `@id` is the canonical URL plus `#webpage`. `inLanguage` is this page's language, and `isPartOf` points at the site's `#website`.

7. Any second mention of a node is a reference, `{"@id": "…"}`, never a second full copy. Every node you reference has to exist somewhere on the page, at least with `@type` and `name`.

8. If you sell a service, keep its languages apart from the site's languages. They go on the chain `Service → availableChannel → ServiceChannel → availableLanguage`.

## What did not work

A product site had its own `Person` with a local `#founder` ID. To a crawler that is a second person. I replaced it with the shared `#person` reference.

The personal site's React code added a second copy of the whole graph after load, on top of the one already in the HTML. The raw HTML looked fine. Only a headless browser showed two graphs, so now I compare before and after JavaScript.

An old unit test still expected the previous `sameAs` list. The pull request checks did not run it, so the merge went green and the deploy failed. Now the markup and its test change in the same pull request.

I put `affiliation` on a `Service`. The property belongs to people and organizations, and the validator flagged it on every service page. The fix went into the shared template, because a page-by-page fix would come back with the next new service.

Both validators sit behind Google, which answers frequent requests with a captcha. A script cannot get past it, so a person runs that last check by hand.

## Verify

Read the raw HTML first. Crawlers and most AI fetchers do not run JavaScript.

```bash
curl -s https://voice.smolevich.com/about \
  | grep -o '"@type":"[A-Za-z]*"' | sort | uniq -c
```

On every page you should see one `WebSite`, one page node, and the person under the shared `@id`.

Then open the page in a headless browser and collect every JSON-LD `<script>` block. If there are more after JavaScript than in the raw HTML, something adds a duplicate.

Walk `sitemap.xml` and count nodes on each URL, not only on the home page. Compare `@id`, `url`, `alternateName` and `sameAs` for the person across all sites.

Finish with the [Schema Markup Validator](https://validator.schema.org/) and Google's [Rich Results Test](https://search.google.com/test/rich-results). The goal is no errors on any page.
