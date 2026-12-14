/**
 * llms-full.txt: английские страницы атласа целиком, одним Markdown-файлом.
 * Чистая часть — разбор исходника страницы, очистка и рендер; файлы читает
 * scripts/build-llms.mjs.
 *
 * Источник — исходник страницы, а не собранный HTML: Markdown там уже есть, а
 * обратная конвертация HTML потеряла бы таблицы и код. MDX-компоненты
 * разворачиваются в текст здесь же; незнакомый компонент роняет сборку, чтобы
 * новый блок не пропал из файла молча.
 *
 * Очистка — по единым правилам PP-2271 для всех сайтов: в файле только
 * содержимое страниц, без разметки, служебных плейсхолдеров и повторов, без
 * пересказа. Нарушение правил тоже роняет сборку, см. llmsFullProblems().
 */
import yaml from 'js-yaml';

const FENCE = /^(```[\s\S]*?^```)$/m;

/** Frontmatter и тело страницы. */
export function splitFrontmatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { data: {}, body: source };
  return { data: yaml.load(match[1], { schema: yaml.JSON_SCHEMA }) ?? {}, body: source.slice(match[0].length) };
}

/** Применяет fn к тексту вне блоков кода, блоки кода отдаёт в code(). */
function outsideFences(text, fn, code = (block) => block) {
  return text
    .split(FENCE)
    .map((part, index) => (index % 2 === 1 ? code(part) : fn(part)))
    .join('');
}

/** Позиция за концом самозакрывающегося тега `<Name ... />`, с учётом строк и {...}. */
function tagEnd(text, start) {
  let depth = 0;
  let quote = null;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
    } else if (depth === 0 && ch === '/' && text[i + 1] === '>') {
      return i + 2;
    }
  }
  throw new Error(`llms-full: не закрыт тег, начатый с «${text.slice(start, start + 40)}»`);
}

/**
 * Атрибуты тега: строки в кавычках как есть, выражения в {...} — исходным
 * текстом. Выражение вычисляет тот, кому оно нужно, см. literal().
 */
function attributes(tag) {
  const attrs = {};
  const pattern = /([A-Za-z_][\w-]*)=(?:"([^"]*)"|'([^']*)'|\{)/g;
  let match;
  while ((match = pattern.exec(tag))) {
    if (match[2] !== undefined || match[3] !== undefined) {
      attrs[match[1]] = match[2] ?? match[3];
      continue;
    }
    let depth = 1;
    let quote = null;
    let i = pattern.lastIndex;
    for (; i < tag.length && depth > 0; i += 1) {
      const ch = tag[i];
      if (quote) {
        if (ch === '\\') i += 1;
        else if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'" || ch === '`') quote = ch;
      else if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
    }
    attrs[match[1]] = tag.slice(pattern.lastIndex, i - 1);
    pattern.lastIndex = i;
  }
  return attrs;
}

// Выражения — литералы массивов из наших же страниц, не пользовательский ввод.
function literal(expression) {
  return new Function(`return (${expression});`)();
}

export const COMPONENTS = {
  // Скриншот в текстовом файле не виден, а пересказ его alt-текста — служебный
  // плейсхолдер, который правила очистки запрещают. Подпись к нему остаётся.
  Image: () => '',
  ForAgent: (attrs) => `Hand it to an agent: \`${attrs.run}\` ${attrs.does}.`,
  Faq: (attrs) =>
    literal(attrs.items)
      .map((item) => `**${item.question}**\n\n${item.answer}`)
      .join('\n\n'),
  Histogram: (attrs) => {
    const rows = literal(attrs.rows);
    const table = ['| Label | Value |', '|---|---|', ...rows.map((row) => `| ${row.label} | ${row.value} |`)];
    return [`**${attrs.title}**`, table.join('\n'), attrs.caption].filter(Boolean).join('\n\n');
  },
  // Навигационные блоки главной: карта разделов и карточки. Сами разделы и так
  // идут в файле целиком, повторять их списком незачем.
  PathMap: () => '',
  SectionCards: () => '',
};

/** Ссылки внутри сайта — абсолютными: файл читают вне сайта. */
function absoluteLinks(text, site) {
  return text.replace(/\]\(\/(?!\/)/g, `](${site}/`);
}

/** HTML внутри Markdown: комментарии и обёртки уходят, подпись к рисунку остаётся абзацем. */
function stripHtml(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<figcaption>\s*([\s\S]*?)\s*<\/figcaption>/g, (_, caption) => `\n${caption.replace(/\s*\n\s*/g, ' ')}\n`)
    .replace(/<\/?figure>/g, '')
    .replace(/<br\s*\/?>/g, ' ');
}

function expandComponents(text, components) {
  let result = '';
  let cursor = 0;
  const open = /<([A-Z][A-Za-z]*)\b/g;
  let match;
  while ((match = open.exec(text))) {
    const render = components[match[1]];
    if (!render) throw new Error(`llms-full: не знаю, как развернуть компонент <${match[1]}>`);
    const end = tagEnd(text, match.index);
    result += text.slice(cursor, match.index) + render(attributes(text.slice(match.index, end)));
    cursor = end;
    open.lastIndex = end;
  }
  return result + text.slice(cursor);
}

function convertProse(text, site, components) {
  const withoutImports = text.replace(/^import\s[^\n]*\n/gm, '');
  const lines = stripHtml(expandComponents(withoutImports, components))
    .split('\n')
    .map((line) => (line.trim() ? line : ''));
  return absoluteLinks(lines.join('\n'), site);
}

// В схемах mermaid перенос строки подписи — тег <br/>; в тексте для модели
// он не нужен, а пробел подпись не меняет.
function cleanCode(block) {
  return block.startsWith('```mermaid') ? block.replace(/<br\s*\/?>/g, ' ') : block;
}

/**
 * Тело страницы в чистый Markdown. Блоки кода не трогаются (кроме переносов в
 * mermaid): внутри них `<Foo` и ссылки — пример, а не разметка. `components` —
 * свой набор развёрток, когда текст страницы не английский.
 */
export function mdxToMarkdown(body, site, components = COMPONENTS) {
  return outsideFences(body, (part) => convertProse(part, site, components), cleanCode)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Заголовки текста на уровень ниже: материал в файле открывается ##. */
export function demoteHeadings(text) {
  return outsideFences(text, (part) => part.replace(/^(#{1,5}) /gm, '#$1 '));
}

const sameText = (a, b) =>
  a.replace(/\s+/g, ' ').replace(/[.!?…]$/, '').trim() === b.replace(/\s+/g, ' ').replace(/[.!?…]$/, '').trim();

function firstParagraph(text) {
  return outsideFences(text, (part) => part, () => '\n\n')
    .split(/\n{2,}/)
    .find((block) => block.trim() && !block.startsWith('#')) ?? '';
}

/**
 * Одна страница файла: заголовок, источник, дата, русская версия ссылкой,
 * описание (если не повторяет описание файла или первый абзац), текст, источники.
 */
export function renderPage({ url, data, body, site, russianUrl, fileSummary = '' }) {
  const head = [`## ${data.title}`, '', `Source: ${url}`];
  if (data.updated) head.push(`Updated: ${data.updated}`);
  if (russianUrl) head.push(`Russian: ${russianUrl}`);
  const blocks = [head.join('\n')];

  const text = demoteHeadings(mdxToMarkdown(body, site));
  const description = String(data.description ?? '').replace(/\s+/g, ' ').trim();
  if (description && !sameText(description, fileSummary) && !sameText(description, firstParagraph(text))) {
    blocks.push(`> ${description}`);
  }
  if (text) blocks.push(text);
  if (Array.isArray(data.sources) && data.sources.length) {
    blocks.push(['### Sources', '', ...data.sources.map((source) => `- ${source}`)].join('\n'));
  }
  return blocks.join('\n\n');
}

/** Абзацы страницы вне кода, без заголовков, — кандидаты в типовой хвост. */
function paragraphs(page) {
  return outsideFences(page, (part) => part, () => '\n\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block && !block.startsWith('#'));
}

/**
 * Повторы между страницами и внутри них: абзац, который стоит в каждой
 * странице (типовая подпись), и одинаковые блоки подряд. Код не трогается.
 */
export function dropRepeats(pages) {
  let common = new Set();
  if (pages.length > 1) {
    const [first, ...rest] = pages.map((page) => new Set(paragraphs(page)));
    common = new Set([...first].filter((block) => rest.every((set) => set.has(block))));
  }
  return pages.map((page) =>
    outsideFences(page, (part) => {
      const kept = [];
      for (const block of part.split(/\n{2,}/)) {
        const trimmed = block.trim();
        if (common.has(trimmed)) continue;
        if (trimmed && kept.length && kept[kept.length - 1].trim() === trimmed) continue;
        kept.push(block);
      }
      return kept.join('\n\n');
    })
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  );
}

const linkLine = (page) => `- [${page.title}](${page.url})${page.russianUrl ? ` — Russian: ${page.russianUrl}` : ''}`;

/**
 * Файл целиком. `pages` — уже отрендеренные английские страницы в порядке
 * маршрута; `other` — страницы, которые идут только ссылкой (у английской —
 * её русская версия в той же строке).
 */
export function renderLlmsFull({ title, summary, about, pages, other = [] }) {
  const intro = [`# ${title}`, '', `> ${summary}`];
  if (about) intro.push('', '### Authors and affiliation', '', about);

  const blocks = [intro.join('\n'), ...dropRepeats(pages).map((page) => `---\n\n${page}`)];
  if (other.length) blocks.push(['---', '', '## Other pages', '', ...other.map(linkLine)].join('\n'));
  return `${blocks.join('\n\n')}\n`;
}

/** Текст вне блоков и вне инлайн-кода: там, где разметке не место. */
function prose(text) {
  return outsideFences(text, (part) => part.replace(/`[^`\n]*`/g, ''), () => '');
}

/**
 * Нарушения правил очистки в готовом файле. `navigation` — подписи пунктов
 * меню сайта: каждая может встретиться строкой не больше одного раза.
 */
export function llmsFullProblems(text, { navigation = [] } = {}) {
  const problems = [];
  const outside = prose(text);
  const tag = outside.match(/<[a-z/!][^>\n]*>?/);
  if (tag) problems.push(`HTML вне кода: ${tag[0]}`);
  if (text.includes('application/ld+json')) problems.push('JSON-LD в файле');
  if (/email_off/.test(outside)) problems.push('email_off в файле');
  if (/\[Screenshot:/.test(outside)) problems.push('плейсхолдер [Screenshot: …]');

  const sources = text.match(/^Source: .+$/gm) ?? [];
  const repeated = sources.filter((line, index) => sources.indexOf(line) !== index);
  if (repeated.length) problems.push(`Source повторяется: ${[...new Set(repeated)].join(', ')}`);

  const authors = (text.match(/^### Authors and affiliation$/gm) ?? []).length;
  if (authors !== 1) problems.push(`### Authors and affiliation встречается ${authors} раз`);

  const lines = outside.split('\n').map((line) => line.trim());
  for (const label of navigation) {
    const count = lines.filter((line) => line === label || line.startsWith(`- [${label}](`)).length;
    if (count > 1) problems.push(`пункт меню «${label}» встречается ${count} раз`);
  }
  return problems;
}
