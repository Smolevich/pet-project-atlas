---
name: start
description: Route a live pet project through the atlas — run the existing SEO and GEO audits, merge them into one prioritised list, link the page that explains each item, and name three things to do this week. Use when the user says "nobody finds my project", "where do I start with SEO", "audit my site and tell me what to do first", "прогони проект по атласу", or gives a address and asks what to fix.
user-invocable: true
allowed-tools:
  - Read
---

# /laviolab-atlas:start

**This skill runs no checks of its own.** It calls audit skills that already exist and orders their
output against the atlas route. Every finding below comes from `seo-audit` or `geo-audit`. If you find
yourself fetching `robots.txt` by hand, you have left this skill — stop and call the audit instead.

Atlas pages are named here by their path, such as `indexing/submit-and-verify`. Open one with the
`get_page` tool that comes with this plugin, and give the reader the link it returns.

## 1. Ask two questions

Ask both before running anything, and wait for the answers:

1. **The address of the live site.** Not a staging host, not localhost. The audits read what search reads.
2. **The language the audience searches in.** It decides which results pages matter and what language
   the recommended pages are written in. It is not the language of the interface.

If the project has no public address — it lives only in Telegram, in a store, or in an app — say so and go
straight to search inside the platform (atlas page `distribution/in-platform-visibility`).
The audits below need a page to fetch.

## 2. Check the audits are available

Look for `seo-audit` and `geo-audit` among the skills available here first. If one is not
listed, look for its skill file in every skill folder of the home directory and of the current project
before calling it missing. Every folder, not one: a package is often kept in one folder and linked into
another, and a project can have its own. A skill missing from one place may still be in another.

If either is missing everywhere, **say so and stop**. Do not substitute your own checks — a hand-rolled
audit is a worse audit that looks like a real one. **Do not add them to the machine yourself either**, not even when
a tool would let you: they are third-party code, and putting it on the user's machine is the user's
decision. Do not give them a command to paste either. Name each package and who maintains it, and tell
the user to read its source and follow its own README:

- `seo-audit`: the `marketingskills` package, maintained by coreyhaines31
- `geo-audit`: the `geo-seo-claude` package, maintained by zubair-trabzada

Neither is part of this plugin. Once the user has added them, they run this command again.

That is the whole answer when an audit is missing. End it there: no questions about the site, no
"meanwhile" tip, no list, no route. The closing line about tagging links in section 6 belongs to a
finished run, not to this one.

What each tool is and where it comes from: the atlas page `tools/skills`.

## 3. Run them, in this order

1. **`seo-audit`** on the address. Fetch, block, canonical, indexing, on-page, speed.
2. **`geo-audit`** on the same address. Crawler access, citability, schema, `llms.txt`, platform readiness.

SEO first. Access and indexing decide whether anything else is even read. A citability score for a page
no crawler can fetch is a score of a document nobody has.

Keep both raw reports. You will cite lines out of them, not summarise them into adjectives.

## 4. Merge into one list

One list, not two. Drop the composite scores — a score moves when anything moves and tells the reader
nothing to do. Keep the individual findings.

Order by this rule, top down. The first rung that is broken outranks everything below it:

1. **Fetchable** — the page returns body text to a plain client. Any crawler, search or AI, that gets
   a 4xx, a 5xx, a challenge page or an empty body is on this rung, whatever produced it: a CDN or
   WAF rule answering 403 to `ChatGPT-User` is a fetch failure, not a directive.
2. **Allowed** — the page is fetched but tells the crawler to stay out: `robots.txt`, `noindex`,
   `X-Robots-Tag`.
3. **Indexed** — submitted, discovered, in the index.
4. **Findable** — the pages answer phrases people actually type.
5. **Quotable** — an assistant can lift a passage and attribute it.
6. **Attributed** — you can say which link sent the person.

Deduplicate across the two reports. Both audits flag crawler access; that is one row, not two.

Drop anything the audits report that this project cannot act on this month. A finding nobody will do is
noise in the list.

## 5. Link the page for every item

Each row gets exactly one atlas link. Route by symptom:

| Finding | Page |
|---|---|
| Not fetchable, blocked, `noindex`, wrong canonical | Google does not see your site (atlas page `indexing/why-google-does-not-see-you`) |
| Not submitted, no sitemap, stale addresses, only the home page indexed | Submit and verify (atlas page `indexing/submit-and-verify`) |
| Text only after JavaScript, a second `title` or `description` after render, slow first paint on a single-page app | SPA and AI search: what to check (atlas page `geo/spa-and-ai-search`) |
| Blocked by a firewall or CDN rule (403), or crawler hits that may be fakes | Real crawler or fake one (atlas page `geo/real-or-fake-crawlers`) |
| Site sits behind Cloudflare and you do not know what the free plan blocks or caches | What Cloudflare's free plan gives a side project (atlas page `indexing/cloudflare-free`) |
| Several own sites with no `sameAs` or links between them, entity not tied together | One person, many sites (atlas page `geo/one-person-many-sites`) |
| A fix is live but the search result still shows the old page | Edited pages wait for their next crawl (atlas page `indexing/edited-pages-wait`) |
| Cannot tell whether assistants name the site | Checking whether assistants name you (atlas page `geo/asking-the-assistants`) |
| AI crawler blocked, or a published `llms.txt` gone stale | AI crawlers and llms.txt (atlas page `geo/llms-txt-and-crawlers`) |
| Low citability, no JSON-LD, no `sameAs`, assistants cite competitors | Why AI answers cite someone else (atlas page `geo/citable-pages`) |
| No impressions, pages target phrases nobody types, pages compete | What to write about (atlas page `content/keyword-clusters`) |
| Thin page, no answer up top, no failures block, weak titles | What a page is made of (atlas page `content/page-templates`) |
| Page two everywhere, no external links, no mentions | Where the first links come from (atlas page `distribution/catalogs`) |
| The product lives in a messenger or a store | Search inside the platform (atlas page `distribution/in-platform-visibility`) |
| Cannot say which numbers to read, activation unnamed | The numbers worth reading weekly (atlas page `analytics/what-to-measure`) |
| Links untagged, everything reads as direct | Where the user came from (atlas page `analytics/attribution`) |
| It works and costs more than it earns | What one user costs (atlas page `money/unit-economics`) |

A finding with no page in this table still goes in the list, marked as having no atlas page yet. Do not
invent a address to fill the column. It keeps its rung: a slow page is still **Findable** and sits above every
**Quotable** row, not at the bottom because the link column is empty.

Output one markdown table: rank, finding, the audit line it came from, the page.

## 6. Close with three things for this week

Exactly three. Not five, not a backlog.

- Take them off the top of the merged list, highest broken rung first.
- Each one is a thing a person finishes in an evening. "Improve content" is not one.
- Each one names how you will know it worked — a command, a report, a number.

Add one line the author cannot get from an audit: **tag your outbound links today if they are not
tagged.** Attribution is the only item on the route that cannot be reconstructed later, so an untagged
week is a week of arrivals nobody will ever classify. That is
attribution (atlas page `analytics/attribution`).

Then point at the full route for what comes after this week: the atlas page `start`.

## Rules

- Do not invent findings. Everything in the list traces to a line in one of the two reports.
- Do not report a score as an outcome. Report what to change.
- If an audit fails to run, say which one and why. A half audit presented as a whole one is the failure
  mode this skill exists to avoid.
