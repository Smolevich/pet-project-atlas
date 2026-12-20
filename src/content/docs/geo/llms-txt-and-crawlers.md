---
title: AI crawlers and llms.txt
sidebar:
  order: 1
description: Which AI agents visit a site, who owns them, where access is really decided, and what belongs in llms.txt.
updated: 2026-12-20
sources:
  - Cloudflare GraphQL Analytics, site atlas.smolevich.com, measured 2026-08-13
  - nginx access log, dataset 2026-07-19..2026-08-12, measured 2026-08-12
  - RFC 9309, the robots.txt standard — https://www.rfc-editor.org/rfc/rfc9309.html
  - OpenAI crawlers and what each does, checked 2026-12-20 — https://developers.openai.com/api/docs/bots
  - Anthropic crawlers and how to block them — https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler
  - Perplexity crawlers — https://docs.perplexity.ai/docs/resources/perplexity-crawlers
  - Google's crawlers and their user agents — https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers
  - Google on AI features and snippets — https://developers.google.com/search/docs/appearance/ai-features
  - The Search generative AI control — https://support.google.com/webmasters/answer/16908024
  - Google announces the new owner controls — https://blog.google/products-and-platforms/products/search/new-controls-website-owners/
  - The llms.txt specification — https://llmstxt.org/
  - Known Agents, formerly Dark Visitors, a directory of AI agents — https://knownagents.com/
  - Cloudflare's AI Crawler and Agent access policies, checked 2026-11-14 — https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/
  - How Cloudflare classifies bots — https://developers.cloudflare.com/bots/concepts/bot/
  - Cloudflare's managed robots.txt — https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/
  - Managing AI crawlers at the edge — https://developers.cloudflare.com/ai-crawl-control/features/manage-ai-crawlers/
  - What pay per crawl is — https://developers.cloudflare.com/ai-crawl-control/features/pay-per-crawl/what-is-pay-per-crawl/
  - What a Cloudflare rule action does — https://developers.cloudflare.com/ruleset-engine/rules-language/actions/
  - Security Events, where a block shows up — https://developers.cloudflare.com/waf/analytics/security-events/
---

## What we are solving

You decide who may read the site, and on most projects that decision gets made by accident, in a panel nobody opened. A crawler that never reaches you cannot cite you, and how good the page is stops mattering there.

The trap sits in the phrase "AI bot": three different jobs hide behind those two words, and saying no to each of them costs you a different amount.

## Steps

Sort the agents by job first, and decide afterwards. A search crawler, a training crawler and a fetcher acting for a user are three separate calls.

| User agent | Owner | Job | What a block costs |
|---|---|---|---|
| `OAI-SearchBot` | OpenAI | Search index | You are gone from ChatGPT search results |
| `ChatGPT-User` | OpenAI | Fetch on user request | Little — OpenAI documents that robots.txt may not apply to it |
| `GPTBot` | OpenAI | Training corpus | Nothing in today's answers |
| `OAI-AdsBot` | OpenAI | Checks landing pages submitted as ads on ChatGPT | Nothing, unless you submit ads on ChatGPT |
| `Claude-SearchBot` | Anthropic | Search index | You are gone from Claude's web results |
| `Claude-User` | Anthropic | Fetch on user request | A URL your reader pastes will not open in the chat |
| `ClaudeBot` | Anthropic | Training corpus | Nothing in today's answers |
| `PerplexityBot` | Perplexity | Search index | You are gone from the engine with the clearest attribution |
| `Perplexity-User` | Perplexity | Fetch on user request | Little — Perplexity documents that it generally ignores robots.txt |
| `Google-Extended` | Google | Control token | Out of Gemini training and Vertex AI grounding |
| `GoogleOther` | Google | Assorted internal fetches | Little in AI answers |
| `CCBot` | Common Crawl | Open corpus for training | Nothing in today's answers |

OpenAI publishes the addresses of each of its four agents, one JSON file per agent: [gptbot.json](https://openai.com/gptbot.json), [searchbot.json](https://openai.com/searchbot.json), [chatgpt-user.json](https://openai.com/chatgpt-user.json) and [adsbot.json](https://openai.com/adsbot.json). A name in the log is a claim, and the address is what checks it. I opened all four on 2026-12-20 and each answered 200.

### What goes in robots.txt when you want nothing unusual

Four lines, and on most projects the file ends there.

```text
User-agent: *
Allow: /

Sitemap: https://example.com/sitemap-index.xml
```

That is what this site serves: a name appears only when I want to block it. Allow-lists have to be maintained, and vendors ship new names faster than anyone re-reads the file.

Read what the live domain serves, not what sits in your repository, because a CDN can rewrite this file on the way out.

```bash
curl -sS https://example.com/robots.txt
```

Cloudflare's managed version sits on the zone's **Security Settings** page, under the **Bot traffic** filter, on every plan. It prepends its own `Disallow` lines above yours, and a Free-plan domain with no file of its own gets Cloudflare's Content Signals Policy instead.

Search agents, and agents a person triggered, decide whether you exist in an answer today. The training group is a values call. That is the only case where I would type a name at all.

### Which of your rules actually bind anybody

A crawler honours `robots.txt`. A fetcher does not always. The gap between them is wide enough to ruin a diagnosis.

OpenAI writes that because the action is initiated by a user, robots.txt rules may not apply, and Perplexity says its user agent generally ignores the file for the same reason. Anthropic is the exception. It says its bots honour the file.

So the same `Disallow` line behaves three different ways at three vendors. Nothing in your file will tell you that. Only the vendor's documentation does.

### Google-Extended switches off something else

It is a control token with no user agent of its own, so it never appears in a log, and it carries no ranking signal. It covers training of the Gemini models and Grounding with Google Search on Vertex AI.

Blocking it changes nothing in Google Search. AI Overviews is part of Search, and plain `Googlebot` does the crawling for it.

### Getting out of AI Overviews for real

There is a dedicated control, in Search Console under Settings → Search generative AI. It covers AI Overviews, AI Mode and the generative features in Discover, and Google states it is not used as a ranking signal elsewhere in Search.

`nosnippet`, `data-nosnippet` and `max-snippet` keep you out too. They also take your ordinary Search snippet with them. The dedicated control does not charge that, but it is rolling out to a subset of owners, so it may not be in your property yet.

### If you do name agents, the order of the groups decides

RFC 9309 says a crawler obeys one group, the one whose name matches it best, so a generous `User-agent: *` further down does not rescue an agent you blocked above it.

The rule cuts both ways. Here is the half that bites: one stale group silently overrides the wildcard under it. That is why I keep no per-agent allow list at all.

### Where the block actually lives

Three layers sit under `robots.txt`: `X-Robots-Tag`, the meta tag, and the edge. None of them show in the file, so a CDN toggle, a WAF rule or a rate limit answers 403 while you keep editing a file nobody reads. A WAF is a firewall that matches HTTP requests.

On Cloudflare the control is **AI Crawler and Agent access policies** — it used to be called **Configure AI bot policies**. It sits under **Security** → **Settings**, filter **Bot traffic**, on every plan including Free.

It sorts agents into Search, Agent and Training, and each group takes Allow, Block, or Block on pages with ads. Training also takes Disallow, which only writes the refusal into `robots.txt`.

Which agents land in each group is Cloudflare's own list, and it changes without you. Block is terminating: Cloudflare answers 403 from its own network and your server never sees the request.

When I checked Cloudflare's documentation on 2026-11-14, a new domain arrived with Allow on all three groups, Search, Agent and Training. In August the announced default was a block on Training and Agent, so read the panel itself and do not trust a date from someone's page, mine included.

The same panel can charge instead of refusing: pay per crawl answers 402, and it is in closed beta.

### A name in the log is a claim, not an identity

Anyone can send a user agent string. I sent myself a pile of them: a `curl` loop put vendor names into my own access log, and for two weeks I read them back as visits.

Vendors publish IP ranges and reverse DNS for their crawlers, so check a client against those before a log line becomes evidence. What that cost me is in [who actually crawls you](/geo/who-actually-crawls-you/).

### Is llms.txt worth writing

The short answer turns on one thing: do you have documentation where an agent would struggle to find the right page on its own.

```mermaid
flowchart TD
  A{"What are you<br/>shipping?"}
  A -->|"documentation"| B{"Does the sitemap say<br/>what to read first?"}
  A -->|"a landing page or product"| C["Do not write it"]
  B -->|"no"| D["Write llms.txt"]
  B -->|"yes"| C
  C --> E["Same ten minutes —<br/>into robots.txt and sitemap"]
```

So `llms.txt` solves exactly one problem: saying in words which of your pages to read first. If you have five pages and they are already in plain sight, there is no problem to solve.

The file costs ten minutes. No vendor commits to reading it, and here is what mine got in 16 days:

| Who fetched `llms.txt` | Requests |
|---|---|
| my own `curl` | 44 |
| `SiteAuditBot` (Semrush) | 1 |
| AI agents | 0 |
| **total** | **45** |

For comparison: `robots.txt` was fetched 56 times in the same window. Those were real crawlers.

Two caveats, without which that zero cannot be read. Logrotate keeps 14 daily archives, so 20 to 28 July did not survive. And a request the edge refuses never reaches nginx, so it never enters the table above at all.

So I went and read both sides for one day:

| | Cloudflare | nginx |
|---|---|---|
| Requests | 668 | 672 |
| 200 | 651 | 648 |
| 404 | 13 | 13 |
| **403** | **0** | **0** |

The counts agree, with no 403 on either side, so my edge refuses nobody. The four-request gap is my nginx window running an hour wider — Cloudflare's free plan serves this dataset a day at a time, so the windows never matched exactly.

That is the check to run. If the edge were refusing anyone, Cloudflare's counter would sit well above the server's, and that gap would be your answer. The full read is in [who actually crawls you](/geo/who-actually-crawls-you/).

So on a small marketing site you bet ten minutes against a measured payoff of 0, while on forty pages of docs the bet is reasonable. Anywhere else those ten minutes go to `robots.txt` and the sitemap, which every agent does read.

The format itself is short: an H1 on the first line, a one-sentence blockquote under it, absolute links, and a description after every colon. `robots.txt` says which paths to stay out of. `llms.txt` says what is worth reading, in your own words.

```markdown
# Project name

> One sentence about what this is and who it is for.

## Docs

- [Page title](https://example.com/page): what it covers and when it helps.

## Optional

- [Secondary page](https://example.com/extra): safe to skip under a tight context budget.
```

### Who actually came, which only the log will tell you

Support for `llms.txt` is a convention, not a standard anyone enforces, so the only honest answer about your own visitors lives in the access log.

```bash
zcat -f /var/log/nginx/example.access.log* \
  | grep -icE 'chatgpt-user|oai-searchbot|gptbot|perplexity|claude-user|claudebot|meta-externalagent'
```

My log is counted out in [who actually crawls you](/geo/who-actually-crawls-you/), along with the limit of this method: a request the edge blocked never reaches your server, so it never becomes a line. Grep for an agent Cloudflare refuses and the log reads as though nobody came.

Those requests are counted on the other side of the block: Cloudflare counts them under **AI Crawl Control**, in the **Crawlers** and **Metrics** tabs. The block itself lands under **Analytics** → **Events**, and Free plans keep 24 hours of it.

## What did not work

- **Blocking everything to save bandwidth**. The block sat at the edge, in the CDN's AI-bot setting, not in `robots.txt` where I looked. It covers fetchers too, so a reader who pasted the URL into a chat was told the page could not be opened.
- **Losing the citation along with the bill**. The busiest AI agent in my log took 341 requests in 16 days — [who actually crawls you](/geo/who-actually-crawls-you/). It is `ChatGPT-User`, a human triggers it, and I cannot prove that human was not me. Turning the traffic off is easy; getting back into the answer is not.
- **Making `llms.txt` a required item**. This page said publish it and the route repeated the instruction, then my log recorded 0 fetches by any AI agent in 16 days. The condition now is one thing: you ship developer docs.
- **Allowing agents by name in `robots.txt`**. The route asked readers to list every agent by name, while this site has always served `User-agent: *` and `Allow: /`. A named list expires on you, and RFC 9309 lets a stale group override the wildcard under it.
- **Disallowing `Google-Extended` to get out of AI Overviews**. That line governs something else: training of the Gemini models, and whether Gemini pulls your pages into its own answer. AI Overviews are crawled by plain `Googlebot`, so my rule changed nothing. The switch was in Search Console, under Settings → Search generative AI.
- **Steering AI Overviews with `nosnippet`**. That was the advice here until 3 June 2026, when Google shipped the Search Console control. Snippet directives also cost you the ordinary Search snippet; the dedicated control does not.
- **Trusting a vendor page that had stopped moving**. Google's own `ai-features` documentation still lists only the snippet directives, and it was last updated 2025-12-10. My page was faithfully reproducing a source, and the source had gone stale.
- **Writing `Disallow` for `ChatGPT-User` and calling it a block**. OpenAI documents that a user-initiated fetch may ignore robots.txt, and Perplexity says the same. I was politely asking a client whose vendor had told it not to listen.
- **Editing `robots.txt` while the edge did the blocking**. The file allowed every agent by name, the bot-protection rule in front of it returned 403, and the log showed no successful fetches. That rule is invisible everywhere except the CDN's own security events.
- **Listing outlines in `llms.txt`**. A line there promises the page behind it is written. A link to a page you never wrote teaches the reader — human or model — to ignore the whole file.
- **Treating `robots.txt` as enforcement**. It is a request, not a lock. A well-behaved crawler honours it. A scraper does not, and only the edge can stop one.

## Verify

Run `geo-crawlers` from [Tools](/tools/). It reads `robots.txt`, the meta tags and the response headers, and gives back an access map per agent. That is how you catch a rule you forgot you wrote.

Run `geo-llmstxt` from the same place. It validates an existing file or drafts one from the site structure, and it flags links that lead nowhere.

Then check from outside:

- Find out what sits in front of your origin at all.

  ```bash
  curl -sI https://example.com | grep -iE '^(server|via|cf-ray):'
  ```

  A `cf-ray` header means Cloudflare, and Vercel, Netlify and Fastly announce themselves the same way. With nothing in front, only your firewall and web server can refuse a crawler, and the checks below move there.
- On Cloudflare, open **Security Settings** and read what **AI Crawler and Agent access policies** is set to. A default you never chose is still your setting.
- On Cloudflare, open **Analytics** → **Events** and filter the action to Block: agents refused there appear in no log on your own box. Other platforms keep their own edge log, and with none, a request either reached your server or vanished where you cannot see it.
- Request a page as a crawler, from a network that is not yours, and check for 200.

  ```bash
  curl -s -o /dev/null -w '%{http_code}\n' -A 'OAI-SearchBot' https://example.com/
  ```
- If you published `llms.txt`, fetch it the same way and confirm every link in it returns 200.
- Ask an assistant to open one of your URLs. If it cannot, the block is real. The checks above tell you which layer holds it.
- Write down the minute you did that. It lands in your log as `ChatGPT-User` or `Claude-User`, from the vendor's address. You cannot tell it apart from a stranger's visit.

Access is only the gate. What gets quoted once you are through it is a separate problem: [why AI answers cite someone else](/geo/citable-pages/).
