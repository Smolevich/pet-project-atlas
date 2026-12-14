/**
 * llms-full.txt: английские страницы атласа целиком, одним Markdown-файлом.
 * Чистая часть — разбор исходника страницы и рендер; файлы читает
 * scripts/build-llms.mjs.
 *
 * Источник — исходник страницы, а не собранный HTML: Markdown там уже есть, а
 * обратная конвертация HTML потеряла бы таблицы и код. MDX-компоненты
 * разворачиваются в текст здесь же; незнакомый компонент роняет сборку, чтобы
 * новый блок не пропал из файла молча.
 */
import yaml from 'js-yaml';

/** Frontmatter и тело страницы. */
export function splitFrontmatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { data: {}, body: source };
  return { data: yaml.load(match[1], { schema: yaml.JSON_SCHEMA }) ?? {}, body: source.slice(match[0].length) };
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

const COMPONENTS = {
  Image: (attrs) => (attrs.alt ? `[Screenshot: ${attrs.alt}]` : ''),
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

function convertProse(text, site) {
  let out = text.replace(/^import\s[^\n]*\n/gm, '');
  let result = '';
  let cursor = 0;
  const open = /<([A-Z][A-Za-z]*)\b/g;
  let match;
  while ((match = open.exec(out))) {
    const render = COMPONENTS[match[1]];
    if (!render) throw new Error(`llms-full: не знаю, как развернуть компонент <${match[1]}>`);
    const end = tagEnd(out, match.index);
    result += out.slice(cursor, match.index) + render(attributes(out.slice(match.index, end)));
    cursor = end;
    open.lastIndex = end;
  }
  result += out.slice(cursor);
  return absoluteLinks(result, site);
}

/**
 * Тело страницы в чистый Markdown. Блоки кода не трогаются: внутри них `<Foo`
 * и ссылки — пример, а не разметка.
 */
export function mdxToMarkdown(body, site) {
  const parts = body.split(/^(```[\s\S]*?^```)$/m);
  return parts
    .map((part, index) => (index % 2 === 1 ? part : convertProse(part, site)))
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Одна страница файла: заголовок, источник, дата, описание, текст, источники. */
export function renderPage({ url, data, body, site }) {
  const head = [`# ${data.title}`, '', `Source: ${url}`];
  if (data.updated) head.push(`Updated: ${data.updated}`);
  const blocks = [head.join('\n')];
  if (data.description) blocks.push(`> ${String(data.description).replace(/\s+/g, ' ').trim()}`);
  const text = mdxToMarkdown(body, site);
  if (text) blocks.push(text);
  if (Array.isArray(data.sources) && data.sources.length) {
    blocks.push(['## Sources', '', ...data.sources.map((source) => `- ${source}`)].join('\n'));
  }
  return blocks.join('\n\n');
}

const linkLine = (page) => `- [${page.title}](${page.url})`;

/**
 * Файл целиком. `pages` — уже отрендеренные английские страницы в порядке
 * маршрута; `russian` и `other` — страницы, которые идут только ссылкой.
 */
export function renderLlmsFull({ title, summary, about, pages, russian, other }) {
  const intro = [`# ${title} — full content`, '', `> ${summary}`];
  if (about) intro.push('', '## Authors and affiliation', '', about);
  intro.push(
    '',
    'Every public English page of the atlas in full, in route order. Each page starts with its source URL. Russian translations are listed at the end as links and are not repeated here.',
  );

  const blocks = [intro.join('\n'), ...pages.map((page) => `---\n\n${page}`)];
  if (other.length) blocks.push(['---', '', '# Other pages', '', ...other.map(linkLine)].join('\n'));
  if (russian.length) {
    blocks.push(['---', '', '# Russian versions', '', ...russian.map(linkLine)].join('\n'));
  }
  return `${blocks.join('\n\n')}\n`;
}
