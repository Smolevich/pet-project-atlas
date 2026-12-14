#!/usr/bin/env node
/**
 * Writes the Markdown twin of every built page that links one in its <head>
 * (scripts/lib/markdown-pages.mjs). A page that links a twin without a source file
 * fails the build: the link would promise a file that does not exist.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitFrontmatter } from './lib/llms-full.mjs';
import { docUrlPath, readDocFiles } from './lib/locales.mjs';
import { renderMarkdownPage } from './lib/markdown-pages.mjs';

const DOCS = fileURLToPath(new URL('../src/content/docs/', import.meta.url));
const LINK = /<link rel="alternate" type="text\/markdown" href="([^"]+)"/;
const CANONICAL = /<link rel="canonical" href="([^"]+)"/;
const LANG = /<html[^>]*\blang="([^"]+)"/;

async function htmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return htmlFiles(full);
      return entry.name.endsWith('.html') ? [full] : [];
    }),
  );
  return nested.flat();
}

async function main() {
  const dist = process.argv[2] ?? 'dist';
  const sources = new Map(readDocFiles(DOCS).map((file) => [docUrlPath(file), file]));
  let count = 0;
  for (const file of await htmlFiles(dist)) {
    const html = await readFile(file, 'utf8');
    const href = html.match(LINK)?.[1];
    if (!href) continue;
    const url = html.match(CANONICAL)[1];
    const source = sources.get(new URL(url).pathname);
    if (!source) {
      console.error(`${file}: links ${href}, but there is no page source for ${url}`);
      process.exit(1);
    }
    const { data, body } = splitFrontmatter(await readFile(path.join(DOCS, source), 'utf8'));
    const lang = html.match(LANG)[1].startsWith('ru') ? 'ru' : 'en';
    const target = path.join(dist, new URL(href).pathname);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, renderMarkdownPage({ url, lang, data, body }), 'utf8');
    count += 1;
  }
  console.log(`markdown twins: ${count} pages.`);
}

await main();
