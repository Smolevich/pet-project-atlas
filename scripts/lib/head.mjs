// Site-level <head> tags shared by every page: robots, theme-color, author, favicon.
// The values live in src/seo/site.json.
import site from '../../src/seo/site.json' with { type: 'json' };

const meta = (attrs) => ({ tag: 'meta', attrs });

/**
 * Returns the head with the shared tags added. A page that sets its own robots in frontmatter
 * (noindex on a service page) keeps it. Starlight emits the favicon as the legacy
 * rel="shortcut icon"; the shared standard is rel="icon".
 */
export function siteHeadTags(head, { notFound = false } = {}) {
  // The 404 page is not an indexable page: it gets no robots standard.
  const hasRobots = notFound || head.some((t) => t.tag === 'meta' && t.attrs?.name === 'robots');
  const out = head.map((t) =>
    t.tag === 'link' && t.attrs?.rel === 'shortcut icon'
      ? { ...t, attrs: { ...t.attrs, rel: 'icon', sizes: '48x48' } }
      : t,
  );
  out.push(
    meta({ name: 'theme-color', media: '(prefers-color-scheme: light)', content: site.themeColor.light }),
    meta({ name: 'theme-color', media: '(prefers-color-scheme: dark)', content: site.themeColor.dark }),
    meta({ name: 'author', content: site.author }),
    { tag: 'link', attrs: { rel: 'describedby', href: `${site.url}/llms.txt` } },
  );
  if (!hasRobots) out.push(meta({ name: 'robots', content: site.robots }));
  return out;
}
