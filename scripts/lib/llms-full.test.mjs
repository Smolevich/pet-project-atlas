import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mdxToMarkdown, renderLlmsFull, renderPage, splitFrontmatter } from './llms-full.mjs';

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

test('скриншот остаётся своим alt-текстом, блок агента — командой', () => {
  const body = '<Image src={shot} alt="Search results for a query." />\n\n<ForAgent run="/x:start" does="runs the audit" />';
  assert.equal(mdxToMarkdown(body, SITE), '[Screenshot: Search results for a query.]\n\nHand it to an agent: `/x:start` runs the audit.');
});

test('гистограмма становится таблицей с подписью', () => {
  const body = '<Histogram title="Hits" unit="requests" caption="Read on 15 August." rows={[{ label: "00:00", value: 5 }]} />';
  assert.equal(mdxToMarkdown(body, SITE), '**Hits**\n\n| Label | Value |\n|---|---|\n| 00:00 | 5 |\n\nRead on 15 August.');
});

test('незнакомый компонент роняет сборку, а не пропадает молча', () => {
  assert.throws(() => mdxToMarkdown('<Mystery value="1" />', SITE), /Mystery/);
});

test('внутри блока кода разметка не трогается', () => {
  const body = '```html\n<Mystery /> [a](/b/)\n```';
  assert.equal(mdxToMarkdown(body, SITE), body);
});

test('у страницы есть адрес источника, дата и список источников', () => {
  const text = renderPage({
    url: 'https://atlas.example/geo/',
    data: { title: 'AI search', description: 'Why answers cite others', updated: '2026-11-26', sources: ['Spec — https://spec.example'] },
    body: 'Body text.',
    site: SITE,
  });
  assert.equal(
    text,
    '# AI search\n\nSource: https://atlas.example/geo/\nUpdated: 2026-11-26\n\n> Why answers cite others\n\nBody text.\n\n## Sources\n\n- Spec — https://spec.example',
  );
});

test('русские версии идут только ссылками в конце файла', () => {
  const text = renderLlmsFull({
    title: 'Atlas',
    summary: 'S.',
    about: 'By someone.',
    pages: ['# Page\n\nSource: https://atlas.example/p/'],
    russian: [{ title: 'Страница', url: 'https://atlas.example/ru/p/' }],
    other: [],
  });
  assert.match(text, /^## Authors and affiliation\n\nBy someone\.$/m);
  assert.match(text, /# Russian versions\n\n- \[Страница\]\(https:\/\/atlas\.example\/ru\/p\/\)\n$/);
  assert.equal(text.includes('Other pages'), false);
});
