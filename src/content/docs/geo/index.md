---
title: 3. AI search
sidebar:
  order: 0
description: People ask an assistant for a tool like yours and get a competitor. Crawler access first, then pages worth quoting.
---

Someone describes your problem to an assistant and gets a shortlist without you on it. A search page has ten slots and a scroll below them, so a weak position can still be found. An assistant's answer has room for a few sources, and outside them you are absent.

Eight pages, in this order.

[AI crawlers and llms.txt](/geo/llms-txt-and-crawlers/) is about access. Which agents exist, who owns them, where a block actually lives — it is often not in `robots.txt` at all — and what belongs in `llms.txt`.

[Why AI answers cite someone else](/geo/citable-pages/) is about the writing. Answer first, facts with dates, one checkable claim. Nobody else on the results page has that claim.

[Who actually crawls you](/geo/who-actually-crawls-you/) is my own logs. Which agents came, what they fetched, and how rarely anybody asked for `llms.txt`. I read my own log first, and only after that did I believe what other people write about access and about getting quoted.

[Real crawler or fake one](/geo/real-or-fake-crawlers/) checks the names in that log: Cloudflare confirms a crawler by the address it came from, and the page shows how to read that mark on the free plan and block everyone else with one rule.

[GEO claims that held up](/geo/fact-checked-claims/) is the reading list. I checked every claim in a GEO playbook against its primary source, and the page keeps only the ones that held, each with its link.

[Checking whether assistants name you](/geo/asking-the-assistants/) is the measurement. Ten fixed questions, six assistants, logged out, two runs a week apart, and why one answer proves nothing.

[One person, many sites](/geo/one-person-many-sites/) is about being recognised. If you run several sites, the same markup on each tells search and assistants they belong to one person and one studio.

[SPA and AI search: what to check](/geo/spa-and-ai-search/) is for sites built in JavaScript. My React site showed "Loading..." to every reader that does not run scripts, and the page lists the five checks I run now, with commands for an agent.

Start with access. If you never let a crawler in, it will not see the page, and then it does not matter how well the page is written.
