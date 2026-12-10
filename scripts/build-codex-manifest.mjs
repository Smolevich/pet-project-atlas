#!/usr/bin/env node
/**
 * Собирает codex/laviolab-atlas/ — пакет, который Codex ставит из маркетплейса
 * .agents/plugins/marketplace.json: переносимый plugin.json (тот же объект, что
 * уходит в ZIP для ChatGPT), mcp.json, LICENSE и скиллы из plugin/ как есть.
 * Отдельно от plugin/, потому что каталог Claude отклоняет адреса в любом файле
 * plugin/ кроме .claude-plugin/plugin.json и .mcp.json (0.3.5, b9338e4).
 * Руками папка не правится, тест сверяет её со сборкой.
 *
 *   node scripts/build-codex-manifest.mjs
 */
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest } from './lib/chatgpt-plugin.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const CODEX_DIR = path.join(ROOT, 'codex/laviolab-atlas');
const PLUGIN = path.join(ROOT, 'plugin');

const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

export async function codexManifestText() {
  const claude = await readJson(path.join(PLUGIN, '.claude-plugin/plugin.json'));
  const openai = await readJson(path.join(ROOT, 'chatgpt/manifest.json'));
  const manifest = buildManifest(claude, openai);
  // Codex читает папку как есть, иконки в репо нет рядом с ней — листинг Codex без иконки.
  const ui = manifest.extensions['com.openai'].interface;
  delete ui.logo;
  delete ui.composerIcon;
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/** Путь внутри пакета Codex → содержимое. */
export async function codexFiles() {
  const files = new Map([
    ['plugin.json', await codexManifestText()],
    ['mcp.json', await readFile(path.join(ROOT, 'chatgpt/mcp.json'), 'utf8')],
    ['LICENSE', await readFile(path.join(PLUGIN, 'LICENSE'), 'utf8')],
  ]);
  for (const entry of await readdir(path.join(PLUGIN, 'skills'), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const rel = path.join('skills', entry.name, 'SKILL.md');
    files.set(rel, await readFile(path.join(PLUGIN, rel), 'utf8'));
  }
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await rm(CODEX_DIR, { recursive: true, force: true });
  for (const [rel, text] of await codexFiles()) {
    await mkdir(path.dirname(path.join(CODEX_DIR, rel)), { recursive: true });
    await writeFile(path.join(CODEX_DIR, rel), text);
  }
  console.log(path.relative(process.cwd(), CODEX_DIR));
}
