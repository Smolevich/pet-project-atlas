#!/usr/bin/env node
/**
 * Пишет dist/llms.txt и dist/llms-full.txt по собранному HTML. Файлы не
 * редактируются руками: страница появилась — строка появилась, страница уехала —
 * строка ушла.
 *
 * Непереведённые русские URL пропускаются. Они возвращают 200, но отдают
 * английский текст, а строка в llms.txt — обещание, что страница написана.
 * Страницы с noindex не попадают ни в один из файлов.
 *
 * llms-full.txt берёт текст английских страниц из исходников src/content/docs:
 * список страниц — по собранному HTML, так что в файл идёт ровно то, что
 * опубликовано. Русские версии — только ссылками, чтобы не удваивать файл.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPageMeta, isFallbackPage, groupPages, renderLlmsTxt } from './lib/llms.mjs';
import { renderLlmsFull, renderPage, splitFrontmatter } from './lib/llms-full.mjs';
import { docUrlPath, readDocFiles } from './lib/locales.mjs';
import { SECTIONS } from './lib/sections.mjs';

const OUT = 'llms.txt';
const OUT_FULL = 'llms-full.txt';
const DOCS = fileURLToPath(new URL('../src/content/docs/', import.meta.url));

// Строка E598 таблицы «Файлы для ботов» (PP-2271), дословно.
const ABOUT =
  'Pet Project Atlas was created by [Stanislav Shupilkin](https://smolevich.com/) and is published by [LaVioLab](https://laviolab.com/).';

async function htmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await htmlFiles(full)));
    } else if (entry.name.endsWith('.html') && entry.name !== '404.html') {
      // 404 собирается как обычная страница и даже несёт canonical, но адреса,
      // по которому её читают, не существует.
      files.push(full);
    }
  }
  return files;
}

/** Адрес страницы -> файл исходника в src/content/docs. */
function sourcesByPath() {
  return new Map(readDocFiles(DOCS).map((file) => [docUrlPath(file), file]));
}

async function writeLlmsFull(dist, { title, summary, groups, origin }) {
  const sources = sourcesByPath();
  const pages = [];
  const other = [];
  const russian = [];

  for (const group of groups) {
    for (const page of group.pages) {
      if (group.locale === 'ru') {
        russian.push(page);
        continue;
      }
      const file = sources.get(new URL(page.url).pathname);
      if (!file) {
        other.push(page);
        continue;
      }
      const { data, body } = splitFrontmatter(await readFile(path.join(DOCS, file), 'utf8'));
      if (data.draft) continue;
      pages.push(renderPage({ url: page.url, data, body, site: origin }));
    }
  }

  const text = renderLlmsFull({ title, summary, about: ABOUT, pages, russian, other });
  await writeFile(path.join(dist, OUT_FULL), text, 'utf8');
  console.log(`${OUT_FULL}: ${pages.length} страниц целиком, ${other.length} ссылкой, ${russian.length} русских ссылкой.`);
}

async function main() {
  const dist = process.argv[2] ?? 'dist';

  const pages = [];
  for (const file of await htmlFiles(dist)) {
    const meta = readPageMeta(await readFile(file, 'utf8'));
    if (meta && !isFallbackPage(meta) && !meta.noindex) pages.push(meta);
  }

  const home = pages.find((page) => new URL(page.url).pathname === '/');
  if (!home) {
    console.error(`${OUT}: не нашлась главная страница в ${dist} — собери сайт заново.`);
    process.exit(1);
  }

  const title = home.siteName || home.title;
  const groups = groupPages(pages, SECTIONS);
  const text = renderLlmsTxt({ title, summary: home.description, about: ABOUT, fullContent: true, groups });

  await writeFile(path.join(dist, OUT), text, 'utf8');
  console.log(`${OUT}: ${pages.length} страниц.`);

  await writeLlmsFull(dist, { title, summary: home.description, groups, origin: new URL(home.url).origin });
}

await main();
