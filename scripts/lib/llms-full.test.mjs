import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  demoteHeadings,
  dropRepeats,
  llmsFullProblems,
  mdxToMarkdown,
  renderLlmsFull,
  renderPage,
  splitFrontmatter,
} from './llms-full.mjs';

const SITE = 'https://atlas.example';

test('frontmatter отделяется от текста, дата остаётся строкой', () => {
  const { data, body } = splitFrontmatter('---\ntitle: Page\nupdated: 2026-11-26\n---\n\nText.');
  assert.equal(data.updated, '2026-11-26');
  assert.equal(body.trim(), 'Text.');
});

test('импорты MDX уходят, внутренние ссылки становятся абсолютными', () => {
  const body = "import Faq from '../Faq.astro';\n\nSee [the checklist](/start/checklist/) and [x](https://other.example/).";
  assert.equal(
    mdxToMarkdown(body, SITE),
    'See [the checklist](https://atlas.example/start/checklist/) and [x](https://other.example/).',
  );
});

test('FAQ разворачивается в вопросы и ответы', () => {
  const body = `<Faq items={[
  { id: 'a', question: 'Why?', answer: 'Because it\\'s cheaper.' },
]} />`;
  assert.equal(mdxToMarkdown(body, SITE), "**Why?**\n\nBecause it's cheaper.");
});

test('от скриншота в рисунке остаётся только подпись, без плейсхолдера и тегов', () => {
  const body = `<figure>
  <Image src={shot} alt="Search results for a query." />
  <figcaption>
    Results for the query, read on 2026-08-12.
  </figcaption>
</figure>`;
  assert.equal(mdxToMarkdown(body, SITE), 'Results for the query, read on 2026-08-12.');
});

test('блок агента становится строкой с командой', () => {
  const body = '<ForAgent run="/x:start" does="runs the audit" />';
  assert.equal(mdxToMarkdown(body, SITE), 'Hand it to an agent: `/x:start` runs the audit.');
});

test('HTML-комментарии, в том числе email_off, вырезаются, текст остаётся', () => {
  const body = 'Signature. <!--email_off-->Ends with `+a@b.example`.<!--/email_off-->';
  assert.equal(mdxToMarkdown(body, SITE), 'Signature. Ends with `+a@b.example`.');
});

test('гистограмма становится таблицей с подписью', () => {
  const body = '<Histogram title="Hits" unit="requests" caption="Read on 15 August." rows={[{ label: "00:00", value: 5 }]} />';
  assert.equal(mdxToMarkdown(body, SITE), '**Hits**\n\n| Label | Value |\n|---|---|\n| 00:00 | 5 |\n\nRead on 15 August.');
});

test('незнакомый компонент роняет сборку, а не пропадает молча', () => {
  assert.throws(() => mdxToMarkdown('<Mystery value="1" />', SITE), /Mystery/);
});

test('внутри блока кода разметка не трогается, в mermaid уходят только переносы', () => {
  const html = '```html\n<Mystery /> [a](/b/)\n```';
  assert.equal(mdxToMarkdown(html, SITE), html);
  assert.equal(mdxToMarkdown('```mermaid\nA["one<br/>two"]\n```', SITE), '```mermaid\nA["one two"]\n```');
});

test('заголовки текста опускаются на уровень, комментарии в коде — нет', () => {
  assert.equal(demoteHeadings('## Steps\n\n```bash\n# comment\n```'), '### Steps\n\n```bash\n# comment\n```');
});

const page = (overrides = {}) =>
  renderPage({
    url: 'https://atlas.example/geo/',
    data: { title: 'AI search', description: 'Why answers cite others', updated: '2026-11-26', sources: ['Spec — https://spec.example'] },
    body: 'Body text.',
    site: SITE,
    ...overrides,
  });

test('материал: заголовок ##, источник, дата, русская версия ссылкой, описание, текст, источники', () => {
  assert.equal(
    page({ russianUrl: 'https://atlas.example/ru/geo/' }),
    '## AI search\n\nSource: https://atlas.example/geo/\nUpdated: 2026-11-26\nRussian: https://atlas.example/ru/geo/\n\n> Why answers cite others\n\nBody text.\n\n### Sources\n\n- Spec — https://spec.example',
  );
});

test('описание не повторяется, если совпадает с описанием файла или первым абзацем', () => {
  assert.equal(page({ fileSummary: 'Why answers cite others.' }).includes('> Why'), false);
  assert.equal(page({ body: 'Why answers cite others.\n\nMore.' }).includes('> Why'), false);
});

test('абзац, который стоит в каждом материале, и одинаковые блоки подряд удаляются', () => {
  const tail = 'Made by the atlas team.';
  const [first, second] = dropRepeats([`## A\n\nOne.\n\nOne.\n\n${tail}`, `## B\n\nTwo.\n\n${tail}`]);
  assert.equal(first, '## A\n\nOne.');
  assert.equal(second, '## B\n\nTwo.');
});

const file = (pages, other = []) =>
  renderLlmsFull({ title: 'Atlas', summary: 'S.', about: 'By someone.', pages, other });

test('шапка файла одна: H1, описание, ### Authors and affiliation', () => {
  const text = file(['## Page\n\nSource: https://atlas.example/p/']);
  assert.equal(text.startsWith('# Atlas\n\n> S.\n\n### Authors and affiliation\n\nBy someone.\n\n---\n\n## Page'), true);
});

test('готовый файл проходит проверку правил очистки', () => {
  const text = file(
    [page({ russianUrl: 'https://atlas.example/ru/geo/' })],
    [{ title: 'Terms', url: 'https://atlas.example/terms/', russianUrl: 'https://atlas.example/ru/terms/' }],
  );
  assert.deepEqual(llmsFullProblems(text, { navigation: ['3. AI search'] }), []);
});

test('проверка ловит теги, JSON-LD, email_off, плейсхолдеры, повтор Source и пунктов меню', () => {
  const bad = [
    '# Atlas',
    '### Authors and affiliation',
    '<div>menu</div>',
    '<script type="application/ld+json">{}</script>',
    '<!--email_off-->',
    '[Screenshot: a page]',
    'Source: https://atlas.example/a/',
    'Source: https://atlas.example/a/',
    '- [Tools](https://atlas.example/tools/)',
    '- [Tools](https://atlas.example/tools/)',
  ].join('\n');
  const problems = llmsFullProblems(bad, { navigation: ['Tools'] }).join('\n');
  for (const expected of ['HTML', 'JSON-LD', 'email_off', 'Screenshot', 'Source', 'Tools']) {
    assert.match(problems, new RegExp(expected));
  }
});

test('теги внутри кода нарушением не считаются, второй блок авторов — считается', () => {
  assert.deepEqual(llmsFullProblems('### Authors and affiliation\n\n`<meta name="robots">`\n\n```html\n<br/>\n```'), []);
  assert.match(llmsFullProblems('### Authors and affiliation\n### Authors and affiliation').join(), /2 раз/);
});
