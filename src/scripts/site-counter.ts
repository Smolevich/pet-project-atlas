// The site's visit counter (the LaVioLab site template on the analytics.smolevich.com
// dashboard): once per tab, where the visit came from; then the clicks scripts/lib/site-clicks.mjs
// recognises. No cookie, no IP; the collector is a Cloudflare Worker on this domain
// (/api/arrival). What it records is on /privacy/.
import { classifyClick } from '../../scripts/lib/site-clicks.mjs';
import { sendSiteEvent, sendTrafficBeacon } from '../lib/traffic-beacon';

sendTrafficBeacon();

document.addEventListener(
  'click',
  (e) => {
    if (e.button !== 0) return;
    const anchor = (e.target as Element | null)?.closest?.('a[href]');
    if (!anchor) return;
    const click = classifyClick(anchor.getAttribute('href') ?? '', location.href);
    if (!click) return;
    sendSiteEvent(click.event, { placement: click.detail }, e.isTrusted, click.goal);
  },
  { capture: true },
);
