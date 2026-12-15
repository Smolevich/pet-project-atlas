// Open Graph tags on top of what Starlight emits. The values live in src/seo/site.json.
import site from '../../src/seo/site.json' with { type: 'json' };

const isMeta = (tag, property) => tag.tag === 'meta' && tag.attrs?.property === property;
const og = (property, content) => ({ tag: 'meta', attrs: { property, content } });
const twitter = (name, content) => ({ tag: 'meta', attrs: { name, content } });
const langOf = (lang) => site.langs[lang] ?? site.langs.en;

/**
 * og:title from the page's <title>, so a home page with its own title in frontmatter
 * shares the same text; inner pages drop the " | site name" suffix og:site_name already carries.
 */
export function ogTitle(head, siteName) {
  const title = head.find((t) => t.tag === 'title')?.content;
  if (typeof title !== 'string') return null;
  const suffix = ` | ${siteName}`;
  return title.endsWith(suffix) ? title.slice(0, -suffix.length) : title;
}

/** Locales of the written translations of this page, from the hreflang links already in the head. */
export function alternateLocales(head, lang) {
  const langs = head
    .filter((t) => t.tag === 'link' && t.attrs?.rel === 'alternate' && t.attrs?.hreflang in site.langs)
    .map((t) => t.attrs.hreflang)
    .filter((hreflang) => hreflang !== lang);
  return [...new Set(langs)].map((hreflang) => site.langs[hreflang].ogLocale);
}

/**
 * Returns the head with og:title, og:type, og:locale fixed and og:locale:alternate and the image
 * tags added. `lang` is the language of the text, `website` marks a page that is not an article.
 */
export function openGraphTags(head, { lang, website }) {
  const conf = langOf(lang);
  const title = ogTitle(head, conf.siteName);
  const own = new Set(['og:title', 'og:type', 'og:locale', 'og:locale:alternate']);
  const twitterOwn = new Set(['twitter:title', 'twitter:description', 'twitter:image']);
  const kept = head.filter((t) => !own.has(t.attrs?.property) && !twitterOwn.has(t.attrs?.name));
  const description = kept.find((t) => isMeta(t, 'og:description'))?.attrs.content;
  const urlAt = kept.findIndex((t) => isMeta(t, 'og:url'));

  const fixed = [
    ...(title ? [og('og:title', title)] : []),
    og('og:type', website ? 'website' : 'article'),
  ];
  const added = [
    og('og:locale', conf.ogLocale),
    ...alternateLocales(head, lang).map((locale) => og('og:locale:alternate', locale)),
    og('og:image', conf.ogImage),
    og('og:image:type', site.ogImage.type),
    og('og:image:width', String(site.ogImage.width)),
    og('og:image:height', String(site.ogImage.height)),
    og('og:image:alt', conf.ogAlt),
    // X reads twitter:* before og:*, so the card must carry the same title, text and image as og:*.
    ...(title ? [twitter('twitter:title', title)] : []),
    ...(description ? [twitter('twitter:description', description)] : []),
    twitter('twitter:image', conf.ogImage),
  ];
  if (urlAt === -1) return [...kept, ...fixed, ...added];
  return [...kept.slice(0, urlAt), ...fixed, ...kept.slice(urlAt), ...added];
}
