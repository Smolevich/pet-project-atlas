/**
 * Markdown twins of the pages (/geo/ -> /geo.md, a language home -> /index.md, /ru/index.md),
 * for agents that would rather read the text than the markup.
 *
 * Built from the page source like llms-full.txt and with the same converter: the source
 * already is Markdown, and the mermaid diagrams survive as code, which they would not from
 * the rendered SVG. Unlike llms-full.txt every written page gets a file in its own language,
 * so components that print words of their own are unfolded in the page language here.
 *
 * Which pages get a twin is decided once, in src/routeData.ts: a page whose <head> links a
 * text/markdown alternate gets the file; the 404, untranslated fallbacks and noindex pages get
 * neither. Files are read and written by scripts/build-markdown.mjs.
 */
import site from '../../src/seo/site.json' with { type: 'json' };
import { footerStringsFor } from '../../src/footer-strings.ts';
import { routeFor } from '../../src/sections.ts';
import { COMPONENTS, mdxToMarkdown } from './llms-full.mjs';
import { orderSources } from './sources.mjs';

const AUTHOR_URL = 'https://smolevich.com/';
const HOMES = new Set(Object.values(site.langs).map((lang) => lang.path));

const LABELS = {
  en: { author: 'Author', updated: 'Updated', html: 'HTML version', agent: 'Hand it to an agent', columns: ['Label', 'Value'] },
  ru: { author: 'Автор', updated: 'Обновлено', html: 'HTML-версия', agent: 'Отдать агенту', columns: ['Подпись', 'Значение'] },
};

/** '/' -> '/index.md', '/ru/' -> '/ru/index.md', '/ru/geo/x/' -> '/ru/geo/x.md'. */
export function markdownPath(pathname) {
  return HOMES.has(pathname) ? `${pathname}index.md` : `${pathname.replace(/\/$/, '')}.md`;
}

/** The <link rel="alternate" type="text/markdown"> head entry for an absolute page URL. */
export function markdownLink(url) {
  const { origin, pathname } = new URL(url);
  return { tag: /** @type {const} */ ('link'), attrs: { rel: 'alternate', type: 'text/markdown', href: `${origin}${markdownPath(pathname)}` } };
}

/**
 * Components unfolded in the page language. The home navigation cards become the list of
 * sections they link to: on its own page that list is the content, not a repeat.
 */
function componentsFor(lang, origin) {
  const t = LABELS[lang];
  return {
    ...COMPONENTS,
    ForAgent: (attrs) => `${t.agent}: \`${attrs.run}\` — ${attrs.does}`,
    Histogram: (attrs) => COMPONENTS.Histogram(attrs).replace('| Label | Value |', `| ${t.columns.join(' | ')} |`),
    SectionCards: () =>
      routeFor(lang === 'ru' ? 'ru' : undefined)
        .map((section) => `- [${section.num}. ${section.label}](${origin}${section.href}) — ${section.symptom}`)
        .join('\n'),
  };
}

function heroBlock(hero, origin) {
  if (!hero) return '';
  const actions = (hero.actions ?? []).map((a) => `[${a.text}](${a.link.startsWith('/') ? origin + a.link : a.link})`);
  return [hero.tagline, actions.join(' · ')].filter(Boolean).join('\n\n');
}

function sourcesBlock(sources, lang) {
  const shown = orderSources(sources);
  if (!shown.length) return '';
  const t = footerStringsFor(lang === 'ru' ? 'ru' : undefined);
  const line = (s) => (s.kind === 'url' ? `- [${s.title ?? `${s.host}${s.path}`}](${s.href})` : `- ${t.ownMeasurement}: ${s.text}`);
  return [`## ${t.sources}`, '', ...shown.map(line)].join('\n');
}

/**
 * One page twin: title, byline (author, date the figures were read, the HTML page), the hero
 * line of a landing page, the description, the text, the sources. Headings keep their level:
 * the page title is the only H1.
 */
export function renderMarkdownPage({ url, lang, data, body }) {
  const { origin } = new URL(url);
  const t = LABELS[lang];
  const byline = [`${t.author}: [${site.author}](${AUTHOR_URL})`, data.updated && `${t.updated}: ${data.updated}`, `${t.html}: ${url}`]
    .filter(Boolean)
    .join(' · ');
  const description = String(data.description ?? '').replace(/\s+/g, ' ').trim();
  const blocks = [
    `# ${data.title}`,
    byline,
    heroBlock(data.hero, origin),
    description && `> ${description}`,
    mdxToMarkdown(body, origin, componentsFor(lang, origin)),
    sourcesBlock(data.sources, lang),
  ];
  return `${blocks.filter(Boolean).join('\n\n')}\n`;
}
