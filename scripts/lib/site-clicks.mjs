// Which clicks the site's visit counter records, read from the link itself: no markup in
// the pages is needed, and a new link to the plugin is counted without an edit here.
//
// - plugin_opened (goal): the plugin — its ChatGPT page, or this repository on GitHub,
//   where Claude Code and Codex install it from.
// - feedback_opened: an issue, a "did not help" report, a shared case or a page edit on GitHub.
// - source_opened: any other site, mostly a source a page cites; the detail is its domain.
//
// Links inside the site, buttons and opened questions are left to src/lib/all-clicks.ts. The
// counter keeps a detail of up to 32 characters of [a-z0-9_.-].

import { BLOCKS, BUTTONS, FOREIGN_ANCHOR, LANGUAGES, TOP } from './click-names.mjs';

const REPO = '/smolevich/pet-project-atlas';

// The same cut as in all-clicks.ts, which node cannot import: a click-dictionary key has to equal
// what the counter stored.
const toDetail = (value) => value.toLowerCase().replace(/[^a-z0-9_.-]+/g, '-').slice(0, 32);

/** The domain as a click detail: without www; a host too long for 32 characters keeps
 *  its last two labels. */
export function domainDetail(hostname) {
  const host = hostname.replace(/^www\./, '').toLowerCase();
  if (host.length <= 32) return host;
  return host.split('.').slice(-2).join('.').slice(0, 32);
}

function feedbackDetail(rest, target) {
  if (rest.startsWith('/edit/')) return 'edit';
  if (rest.startsWith('/blob/main/contributing.md')) return 'contributing';
  const template = target.searchParams.get('template') ?? '';
  if (template.startsWith('share-case')) return 'case';
  if (template.startsWith('page-did-not-help')) return 'did_not_help';
  return 'issue';
}

/** @returns {{ event: string, detail: string, goal: boolean } | null} */
export function classifyClick(href, pageUrl) {
  let target;
  try {
    target = new URL(href, pageUrl);
  } catch {
    return null;
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return null;
  if (target.hostname === new URL(pageUrl).hostname) return null;

  const host = target.hostname.replace(/^www\./, '').toLowerCase();
  const path = target.pathname.toLowerCase();

  if (host === 'chatgpt.com' && path.startsWith('/plugins/')) {
    return { event: 'plugin_opened', detail: 'chatgpt', goal: true };
  }
  if (host === 'github.com' && (path === REPO || path.startsWith(`${REPO}/`))) {
    const rest = path.slice(REPO.length);
    if (rest.startsWith('/issues') || rest.startsWith('/edit/') || rest.startsWith('/blob/main/contributing.md')) {
      return { event: 'feedback_opened', detail: feedbackDetail(rest, target), goal: false };
    }
    return { event: 'plugin_opened', detail: 'github', goal: true };
  }
  return { event: 'source_opened', detail: domainDetail(host), goal: false };
}

const PLACES = { header: 'в шапке', page: 'на странице', footer: 'в подвале' };

/** The questions of a page's <Faq>: { id: '…', question: '…' }.
 *  @param {string} mdx @returns {[id: string, label: string][]} */
export function questionsOf(mdx) {
  return [...mdx.matchAll(/\bid: '([^']+)',\s*question:\s*(['"])((?:(?!\2)[^\\]|\\.)*)\2/g)].map(([, id, , label]) => [id, label]);
}

/** The click dictionary the dashboard reads (src/pages/analytics-events.json.ts). `targets` names
 *  where links lead, `questions` the FAQ items, both by the id in the address or markup.
 *  @param {{ targets?: [string, string][], questions?: [string, string][] }} [content] */
export function analyticsDictionary({ targets = [], questions = [] } = {}) {
  const details = (pairs) => Object.fromEntries(pairs.map(([name, label]) => [toDetail(name), label]));
  const links = details([['home', 'Главная'], FOREIGN_ANCHOR, TOP, ...LANGUAGES, ...targets]);
  return {
    version: 1,
    goal: { label: 'Пошли за плагином' },
    events: [
      { event: 'plugin_opened', label: 'Плагин', group: 'goal', details: { chatgpt: 'в ChatGPT', github: 'на GitHub (Claude Code, Codex)' } },
      ...Object.entries(PLACES).map(([place, label]) => ({
        event: `link_clicked_${place}`,
        label: `Ссылка ${label}`,
        group: 'nav',
        details: links,
      })),
      { event: 'button_clicked', label: 'Кнопка', group: 'engage', details: details(BUTTONS.map(([, name, label]) => [name, label])) },
      {
        event: 'question_opened',
        label: 'Раскрыли вопрос или блок',
        group: 'engage',
        details: details([...BLOCKS.map(([, name, label]) => [name, label]), ...questions]),
      },
      {
        event: 'feedback_opened',
        label: 'Отзыв на GitHub',
        group: 'engage',
        details: { issue: 'issue', did_not_help: '«не помогло»', case: 'поделиться кейсом', edit: 'правка страницы', contributing: 'как предложить' },
      },
      { event: 'source_opened', label: 'Источник на другом сайте', group: 'external' },
      { event: 'email_link_clicked', label: 'Почта', group: 'external', details: PLACES },
    ],
  };
}
