import type { AnalyticsParams } from './analytics';

/* Sends one visit, and every marked click, to the collector Worker.
 *
 * Shared verbatim by both LaVioLab sites: this file is the same, byte for
 * byte, in laviolab-site and in laviolab-home. `npm run check:shared` in
 * laviolab-site compares the two; change both together.
 *
 * The page no longer decides where a visit came from. It sends what only the
 * browser knows — `document.referrer` and the ad tags of the landing URL — and
 * the Worker classifies it with the one classifier both sites share
 * (src/lib/traffic-source.ts in laviolab-site). Until December 2026 each site
 * classified in the page, and the studio's copy fell behind: it never learned
 * the `paid` category.
 *
 * The endpoint is same-origin (`/api/arrival`, routed to the Worker by a
 * Cloudflare route) for two reasons: it keeps the request inside the CSP's
 * `connect-src 'self'`, and a first-party host is not on the blocklists that
 * strip third-party analytics — which is the whole point of collecting this
 * ourselves.
 *
 * Same-origin is not enough on its own: the lists also carry path rules that
 * match on any domain. Until October 2026 this posted to `/api/collect`, which
 * EasyPrivacy blocks everywhere (`/api/collect|$ping,xmlhttprequest`) — and
 * uBlock Origin, AdBlock and Brave ship EasyPrivacy on by default, so every
 * visitor with a blocker went uncounted. Before renaming this path, test the
 * new one against the lists: docs/traffic-analytics.md in laviolab-site has
 * the check. */
const COLLECT_ENDPOINT = '/api/arrival';

/* One visit per tab, not per page view. A visitor who lands from ChatGPT and
   then clicks through three articles came from ChatGPT once; logging each
   internal hop would inflate the count and bury the arrival. sessionStorage is
   per-tab and clears itself, which matches that definition exactly. */
const SESSION_FLAG_KEY = 'laviolab:traffic-logged';

/* Where this tab's visit began: the referrer, the ad tags and the landing
   page, exactly as they were sent with the visit. Every click in the tab
   carries them, so the collector can say which source and which landing page
   a click came from. It stays in the tab and dies with it; a click carries it
   to the collector and nothing else does. */
const ENTRY_KEY = 'laviolab:entry';

/* Set by the tab's first click on a goal (see `group` in analytics.ts). The
   first one is flagged so that "tabs that reached the goal" is counted in the
   same unit as visits: one person pressing two Telegram buttons is one tab,
   not two conversions. */
const GOAL_SENT_KEY = 'laviolab:goal-sent';

/* Marks a browser as ours. Opening any page with `?team=1` sets it and
   `?team=0` clears it. localStorage, not sessionStorage: it has to outlast the
   tab, since the point is that our own visits stop counting from then on. It
   is per origin, so each site needs it once.

   The collector by design keeps nothing that could tell one visitor from
   another, so it cannot recognise us by itself — in the first two weeks most
   of the "live" visits were the owner's own. This is us saying so instead. */
const TEAM_FLAG_KEY = 'laviolab:team';
const TEAM_PARAM = 'team';

/* Long enough for any real value, short enough to stay well inside the
   Worker's body limit with a referrer alongside. */
const MAX_TAG_LENGTH = 128;

export interface TrafficEntry {
  /* The raw referrer; empty when the browser sent none. */
  referrer: string;
  /* The landing URL's `utm_source` and `utm_medium`, lower-cased. The only
     parameters taken from the address: the rest could carry anything, and
     these two are all the classifier reads. */
  utm_source: string;
  utm_medium: string;
  /* The landing page, path only. */
  path: string;
}

export interface TrafficBeaconPayload extends TrafficEntry {
  /* Which locale's page they landed on, taken from <html lang>. */
  language: string;
  /* The browser says it is driven by a script (`navigator.webdriver`): a
     link checker, a screenshot service, a test run. Such a client can lie the
     other way, but a flag that only ever makes a row count less is safe to
     take from the page. The Worker files these under platform 'bot'. */
  automated: boolean;
  /* The browser carries our `?team=1` mark: the Worker files the visit as
     ours ('team'), whatever the referrer says. */
  team: boolean;
}

function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/^www\./, '');
}

function utmTag(url: URL | null, name: string): string {
  return (url?.searchParams.get(name) ?? '').trim().toLowerCase().slice(0, MAX_TAG_LENGTH);
}

/* The visit as the page sees it, or null for internal navigation: a referrer
   on this very site says nothing about where the visitor came from, and it
   reaches this function on every page view after the first. */
export function buildTrafficPayload(
  referrer: string,
  currentUrl: string,
  language: string,
  { automated = false, team = false }: { automated?: boolean; team?: boolean } = {},
): TrafficBeaconPayload | null {
  let url: URL | null = null;

  try {
    url = new URL(currentUrl);
  } catch {
    /* A malformed current URL is not worth failing the visit over; the
       referrer alone still classifies most of them. */
  }

  const trimmedReferrer = referrer.trim();

  if (url && trimmedReferrer) {
    try {
      if (normalizeHost(new URL(trimmedReferrer).hostname) === normalizeHost(url.hostname)) {
        return null;
      }
    } catch {
      /* Not a URL: the Worker files it as a referral from 'unknown'. */
    }
  }

  return {
    referrer: trimmedReferrer,
    utm_source: utmTag(url, 'utm_source'),
    utm_medium: utmTag(url, 'utm_medium'),
    path: url?.pathname ?? '/',
    language,
    automated,
    team,
  };
}

/* One click on an element marked with `data-analytics-event`. Sent to the same
   endpoint as the visit, told apart by `kind`. No identifier rides along, so
   the clicks of one visitor cannot be strung together; what a click does carry
   is where its tab arrived from, so clicks can be counted per source and per
   landing page. */
export interface SiteEventPayload {
  kind: 'event';
  event: string;
  /* Which of several same-named elements it was: see EVENT_DETAIL_PARAMS. */
  detail: string;
  path: string;
  language: string;
  /* `navigator.webdriver`, or a click the browser says no person made
     (`isTrusted` false: a script called .click()). Either way it is filed
     under robots. Neither site calls .click() on a marked element itself. */
  automated: boolean;
  team: boolean;
  /* The tab's arrival (see ENTRY_KEY); empty when the tab has none on record,
     e.g. it was opened before the entry was kept. */
  entry_referrer: string;
  entry_utm_source: string;
  entry_utm_medium: string;
  entry_path: string;
  /* The tab's first goal click (see GOAL_SENT_KEY). */
  first_goal: boolean;
}

/* The parameter that names the variant, first match wins: the placement of
   a button, the product or service of a card, the person and network of a
   profile link, the language switched to. imgtxtapp spells the placement of
   its Telegram buttons into the event name instead. */
const EVENT_DETAIL_PARAMS = ['placement', 'profile', 'to_language'];

const NO_ENTRY: TrafficEntry = { referrer: '', utm_source: '', utm_medium: '', path: '' };

export function buildEventPayload(
  eventName: string,
  params: AnalyticsParams,
  currentUrl: string,
  language: string,
  {
    automated = false,
    team = false,
    entry = NO_ENTRY,
    firstGoal = false,
  }: { automated?: boolean; team?: boolean; entry?: TrafficEntry | null; firstGoal?: boolean } = {},
): SiteEventPayload {
  const key = EVENT_DETAIL_PARAMS.find((k) => typeof params[k] === 'string' && params[k] !== '');
  const arrival = entry ?? NO_ENTRY;
  let path = '/';

  try {
    path = new URL(currentUrl).pathname;
  } catch {
    /* Keep the default, as for a visit. */
  }

  return {
    kind: 'event',
    event: eventName,
    detail: key ? String(params[key]) : '',
    path,
    language,
    automated,
    team,
    entry_referrer: arrival.referrer,
    entry_utm_source: arrival.utm_source,
    entry_utm_medium: arrival.utm_medium,
    entry_path: arrival.path,
    first_goal: firstGoal,
  };
}

function readSession(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    /* Private mode and blocked site data both throw here. */
    return null;
  }
}

function writeSession(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    /* Nothing to do — see readSession. */
  }
}

/* The mark as it stands, without touching the address bar. */
function readTeamFlag(): boolean {
  try {
    return window.localStorage.getItem(TEAM_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

/* Reads `?team=` into the flag and takes it back out of the address bar, so a
   copied link cannot mark someone else's browser. */
function resolveTeamFlag(): boolean {
  try {
    const url = new URL(window.location.href);
    const param = url.searchParams.get(TEAM_PARAM);

    if (param === '1') {
      window.localStorage.setItem(TEAM_FLAG_KEY, '1');
    } else if (param === '0') {
      window.localStorage.removeItem(TEAM_FLAG_KEY);
    }

    if (param !== null) {
      url.searchParams.delete(TEAM_PARAM);
      window.history.replaceState(window.history.state, '', url);
    }

    return window.localStorage.getItem(TEAM_FLAG_KEY) === '1';
  } catch {
    /* Blocked storage reads as "not marked": the visit is counted, which is
       what it would have been without this flag. */
    return false;
  }
}

function readEntry(): TrafficEntry | null {
  const raw = readSession(ENTRY_KEY);

  if (!raw) {
    return null;
  }

  try {
    const value = JSON.parse(raw) as Partial<TrafficEntry>;
    const text = (v: unknown) => (typeof v === 'string' ? v : '');

    return {
      referrer: text(value.referrer),
      utm_source: text(value.utm_source),
      utm_medium: text(value.utm_medium),
      path: text(value.path),
    };
  } catch {
    return null;
  }
}

export function sendTrafficBeacon(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  /* Before the session check: `?team=1` has to take effect, and leave the
     address bar, on whichever page it is opened, not only on a tab's first. */
  const team = resolveTeamFlag();

  /* Private mode and blocked site data read as "not yet logged". That
     over-counts those visits slightly, which is the better failure: the
     alternative is logging none of them. */
  if (readSession(SESSION_FLAG_KEY) === '1') {
    return;
  }

  const payload = buildTrafficPayload(
    document.referrer,
    window.location.href,
    document.documentElement.lang.trim().toLowerCase(),
    { automated: navigator.webdriver === true, team },
  );

  /* Internal navigation is never sent. It is also not marked as logged, so
     the arrival still gets recorded if this tab was opened from a link and
     the flag was lost. */
  if (!payload) {
    return;
  }

  const entry: TrafficEntry = {
    referrer: payload.referrer,
    utm_source: payload.utm_source,
    utm_medium: payload.utm_medium,
    path: payload.path,
  };

  writeSession(ENTRY_KEY, JSON.stringify(entry));
  postToCollector(JSON.stringify(payload), () => writeSession(SESSION_FLAG_KEY, '1'));
}

/* Records one click. Called from the click handler in analytics.ts for every
   marked element, whether or not any other analytics loaded. `goal` says the
   element is one the site exists for (a definition's group 'goal'). */
export function sendSiteEvent(
  eventName: string,
  params: AnalyticsParams,
  trusted: boolean,
  goal = false,
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  const firstGoal = goal && readSession(GOAL_SENT_KEY) !== '1';

  if (firstGoal) {
    writeSession(GOAL_SENT_KEY, '1');
  }

  const payload = buildEventPayload(
    eventName,
    params,
    window.location.href,
    document.documentElement.lang.trim().toLowerCase(),
    {
      automated: navigator.webdriver === true || !trusted,
      team: readTeamFlag(),
      entry: readEntry(),
      firstGoal,
    },
  );

  postToCollector(JSON.stringify(payload));
}

function postToCollector(body: string, onSent: () => void = () => { }): void {
  /* sendBeacon survives the page being closed mid-flight, which a fetch() does
     not — and a visitor who bounces straight back to the search results is
     exactly the visit worth keeping. */
  if (typeof navigator.sendBeacon === 'function') {
    /* text/plain keeps this a CORS-simple request: same-origin needs no
       preflight anyway, but the Worker then accepts it unchanged if the
       endpoint ever moves to its own subdomain. */
    const blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });

    if (navigator.sendBeacon(COLLECT_ENDPOINT, blob)) {
      onSent();
      return;
    }
  }

  /* keepalive gives fetch the same survive-the-unload behaviour, for the
     browsers where sendBeacon is missing or refused the payload. */
  void fetch(COLLECT_ENDPOINT, {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    keepalive: true,
    /* The response is not read, and an error here must never surface to the
       visitor: analytics failing is not the page failing. */
  }).then(
    () => onSent(),
    () => { },
  );
}
