// The site's visit counter (the LaVioLab site template on the analytics.smolevich.com
// dashboard): once per tab, where the visit came from; then the clicks scripts/lib/site-clicks.mjs
// recognises, and every other link, button and opened question (all-clicks.ts). No cookie, no IP; the collector is a Cloudflare Worker on this domain
// (/api/arrival). What it records is on /privacy/.
import { nameClicks } from '../../scripts/lib/click-names.mjs';
import { classifyClick } from '../../scripts/lib/site-clicks.mjs';
import { describeLink, installAllClicks } from '../lib/all-clicks';
import { sendSiteEvent, sendTrafficBeacon } from '../lib/traffic-beacon';

const LOCALES = ['ru'];

sendTrafficBeacon();

document.addEventListener(
  'click',
  (e) => {
    if (e.button !== 0) return;
    const anchor = (e.target as Element | null)?.closest?.('a[href]');
    if (!anchor) return;
    const href = anchor.getAttribute('href') ?? '';
    const click = classifyClick(href, location.href);
    if (click) {
      sendSiteEvent(click.event, { placement: click.detail }, e.isTrusted, click.goal);
    } else if (anchor instanceof SVGAElement && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
      // The map of sections is drawn in SVG, and all-clicks.ts takes an SVG link for a button.
      const link = describeLink(href, location.href, 'page', LOCALES);
      if (link) sendSiteEvent(link.event, { placement: link.detail }, e.isTrusted);
    }
  },
  { capture: true },
);

nameClicks();
installAllClicks(sendSiteEvent, {
  header: 'header.header',
  footer: 'footer, .atlas-feedback',
  locales: LOCALES,
  skip: (el) => el.matches('svg a') || (el instanceof HTMLAnchorElement && classifyClick(el.getAttribute('href') ?? '', location.href) !== null),
});
