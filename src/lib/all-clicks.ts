/* Records a click on every link, button and expandable question that carries no
 * `data-analytics-event` of its own, so the dashboard's click table covers
 * the whole site and a new element needs no registration. Elements that do
 * carry one stay with analytics.ts and are skipped here: one click, one row.
 *
 * Shared verbatim by the sites that use it, like traffic-beacon.ts: `npm run
 * check:shared` in laviolab-site compares the copies. What differs between
 * sites goes in the options, not in the file. It imports nothing, so the tests
 * can load it without a build.
 *
 * Nothing here goes to Meta, and nothing typed or read from the page is sent:
 * only where a link leads, or the name the markup gives a button. */

/* The collector keeps a detail of up to 32 characters of [a-z0-9_.-]. */
const MAX_DETAIL = 32;

const CLICKABLE = 'a[href], button, summary, [role="button"]';

export interface ClickRecord {
  event: string;
  detail: string;
}

export interface AllClicksOptions {
  /* The site's own header and footer. Not the bare tags by default: an article
     may have a <header> of its own. */
  header?: string;
  footer?: string;
  /* First path segments that only name the language, dropped so that both
     versions of a page count as one. */
  locales?: string[];
  /* True for an element the site already records in code, without a
     `data-analytics-event` to tell by. */
  skip?: (element: HTMLElement) => boolean;
}

const DEFAULTS = { header: '.site-header', footer: '.site-footer', locales: ['ru'] };

export function toDetail(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_.-]+/g, '-').slice(0, MAX_DETAIL);
}

/* Where a link leads, the same for both languages of a page. An anchor keeps a
   prefix: the dashboard reads a service card's views against clicks with the
   same detail, and '#data' is a section while 'data' is a card. */
export function describeLink(
  href: string,
  pageUrl: string,
  place: string,
  locales: string[] = DEFAULTS.locales,
): ClickRecord | null {
  let url: URL;
  let page: URL;

  try {
    page = new URL(pageUrl);
    url = new URL(href, page);
  } catch {
    return null;
  }

  if (url.protocol === 'mailto:') {
    return { event: 'email_link_clicked', detail: place };
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null;
  }

  if (url.hostname !== page.hostname) {
    return { event: 'external_link_clicked', detail: toDetail(url.hostname.replace(/^www\./, '')) };
  }

  const event = `link_clicked_${place}`;

  if (url.hash.length > 1) {
    return { event, detail: toDetail(`anchor.${url.hash.slice(1)}`) };
  }

  const segments = url.pathname.split('/').filter(Boolean);

  if (locales.includes(segments[0] ?? '')) {
    segments.shift();
  }

  return { event, detail: toDetail(segments.at(-1) ?? 'home') };
}

function describe(element: HTMLElement, options: AllClicksOptions): ClickRecord | null {
  const name = element.dataset.analyticsName;

  if (element instanceof HTMLAnchorElement) {
    const place = element.closest(options.header ?? DEFAULTS.header)
      ? 'header'
      : element.closest(options.footer ?? DEFAULTS.footer)
        ? 'footer'
        : 'page';
    const link = describeLink(element.getAttribute('href') ?? '', window.location.href, place, options.locales);

    /* A name of its own replaces the target: for links whose address is an id,
       one of thousands. */
    return link && name ? { ...link, detail: toDetail(name) } : link;
  }

  if (element.tagName === 'SUMMARY') {
    const details = element.parentElement;

    /* Opening counts, closing does not. This runs before the browser toggles
       the element, so "still closed" means it is being opened. */
    if (!(details instanceof HTMLDetailsElement) || details.open) {
      return null;
    }

    return { event: 'question_opened', detail: toDetail(name || details.id || 'other') };
  }

  /* The lightbox gives article images role="button". */
  return {
    event: 'button_clicked',
    detail: toDetail(name || element.id || (element.tagName === 'IMG' ? 'image' : 'other')),
  };
}

export function installAllClicks(
  send: (event: string, params: { placement: string }, trusted: boolean) => void,
  options: AllClicksOptions = {},
): void {
  /* In the capture phase: some buttons stop their click from reaching the
     document, and a summary has to be read before it toggles. */
  document.addEventListener(
    'click',
    (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }

      const element = event.target instanceof Element ? event.target.closest<HTMLElement>(CLICKABLE) : null;

      if (!element || element.closest('[data-analytics-event]') || options.skip?.(element)) {
        return;
      }

      const record = describe(element, options);

      if (record) {
        send(record.event, { placement: record.detail }, event.isTrusted);
      }
    },
    true,
  );
}
