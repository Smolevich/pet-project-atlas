// Плагин ломается тихо: манифест разъезжается со скиллами, страница обещает
// команду, которой нет, скилл ищет чужой аудит по пути, откуда установщик
// давно ушёл. Ничего из этого не видно ни в сборке, ни в линтере голоса —
// видно только у читателя, у которого команда не запустилась.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CODEX_DIR, codexFiles } from './build-codex-manifest.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MARKETPLACE = path.join(ROOT, '.claude-plugin/marketplace.json');
const PLUGIN_DIR = path.join(ROOT, 'plugin');
const SKILLS_DIR = path.join(PLUGIN_DIR, 'skills');
const DOCS = path.join(ROOT, 'src/content/docs');

const json = async (file) => JSON.parse(await readFile(file, 'utf8'));

async function skillNames() {
  const entries = await readdir(SKILLS_DIR, { withFileTypes: true });
  return entries.filter((e) => e.isDirectory()).map((e) => e.name);
}

async function frontmatter(name) {
  const raw = await readFile(path.join(SKILLS_DIR, name, 'SKILL.md'), 'utf8');
  const match = /^---\n([\s\S]*?)\n---/.exec(raw);
  assert.ok(match, `${name}/SKILL.md: нет frontmatter`);
  const data = {};
  for (const line of match[1].split('\n')) {
    const kv = /^([a-z-]+):\s*(.*)$/.exec(line);
    if (kv) data[kv[1]] = kv[2].trim();
  }
  return { data, body: raw.slice(match[0].length) };
}

async function walkDocs(dir = DOCS) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walkDocs(full)));
    else if (/\.mdx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

test('маркетплейс указывает на существующий плагин', async () => {
  const market = await json(MARKETPLACE);
  assert.equal(market.plugins.length, 1);
  const [entry] = market.plugins;
  const manifest = await json(path.join(ROOT, entry.source, '.claude-plugin/plugin.json'));
  assert.equal(
    manifest.name,
    entry.name,
    'имя в plugin.json и в marketplace.json задают префикс команды, разъедутся — команда сменит имя',
  );
});

test('каждый скилл вызывается как /<плагин>:<папка>', async () => {
  for (const name of await skillNames()) {
    const { data } = await frontmatter(name);
    assert.equal(data.name, name, `${name}: имя в frontmatter не совпадает с папкой`);
    assert.equal(data['user-invocable'], 'true', `${name}: без user-invocable команды не будет`);
    assert.ok(data.description?.length > 40, `${name}: описание решает, когда скилл вообще вызовут`);
  }
});

test('атлас не обещает команду, которой нет в плагине', async () => {
  const manifest = await json(path.join(PLUGIN_DIR, '.claude-plugin/plugin.json'));
  const known = new Set(await skillNames());
  const files = [...(await walkDocs()), path.join(ROOT, 'README.md')];

  for (const file of files) {
    const text = await readFile(file, 'utf8');
    for (const [, command] of text.matchAll(new RegExp(`/${manifest.name}:([a-z-]+)`, 'g'))) {
      assert.ok(known.has(command), `${path.relative(ROOT, file)}: обещает /${manifest.name}:${command}, такого скилла нет`);
    }
  }
});

test('после переименования плагина атлас не обещает команду под старым именем', async () => {
  // Тест выше ищет только по текущему префиксу, поэтому `/atlas:start` после
  // переименования в laviolab-atlas проходил его молча.
  const manifest = await json(path.join(PLUGIN_DIR, '.claude-plugin/plugin.json'));
  const skills = (await skillNames()).join('|');
  const files = [...(await walkDocs()), path.join(ROOT, 'README.md'), path.join(PLUGIN_DIR, 'README.md')];

  for (const file of files) {
    const text = await readFile(file, 'utf8');
    for (const [match, prefix] of text.matchAll(new RegExp(`/([a-z-]+):(?:${skills})\\b`, 'g'))) {
      assert.equal(prefix, manifest.name, `${path.relative(ROOT, file)}: «${match}» — плагин называется ${manifest.name}`);
    }
  }
});

test('строка установки ставит плагин под его настоящим именем', async () => {
  const manifest = await json(path.join(PLUGIN_DIR, '.claude-plugin/plugin.json'));
  const files = [...(await walkDocs()), path.join(ROOT, 'README.md'), path.join(PLUGIN_DIR, 'README.md')];

  for (const file of files) {
    const text = await readFile(file, 'utf8');
    for (const [line, name] of text.matchAll(/^\/plugin install ([a-z0-9-]+).*$/gm)) {
      assert.equal(name, manifest.name, `${path.relative(ROOT, file)}: «${line}» ставит не тот плагин`);
    }
  }
});

test('скиллы заранее разрешают только чтение', async () => {
  // Каталог Claude принимает в allowed-tools сверх Read/Grep/Glob/LS только от Verified-организаций:
  // 0.3.0 отклонён за Skill, Write и WebFetch, 0.2.2 держали за Bash и mcp__*.
  const allowed = new Set(['Read', 'Grep', 'Glob', 'LS']);
  for (const name of await skillNames()) {
    const raw = await readFile(path.join(SKILLS_DIR, name, 'SKILL.md'), 'utf8');
    const front = /^---\n([\s\S]*?)\n---/.exec(raw)[1];
    const tools = [...front.matchAll(/^\s+-\s+(\S.*)$/gm)].map(([, tool]) => tool.trim());
    for (const tool of tools) {
      assert.ok(allowed.has(tool), `${name}: allowed-tools разрешает ${tool}`);
    }
  }
});

test('скилл, который работает только в этом репозитории, в плагин не входит', async () => {
  // /voice читает STYLE.md и линтер этого репо: у читателя плагина их нет.
  assert.ok(!(await skillNames()).includes('voice'));
});

test('в папке плагина есть всё, без чего каталог не примет его', async () => {
  const readme = await readFile(path.join(PLUGIN_DIR, 'README.md'), 'utf8');
  const words = readme.replace(/```[\s\S]*?```/g, '').split(/\s+/).filter(Boolean);
  assert.ok(words.length >= 40, 'README короче 40 слов вне блоков кода — каталог блокирует подачу');
  await readFile(path.join(PLUGIN_DIR, 'LICENSE'), 'utf8');
});

test('в папке плагина нет бинарных картинок и шрифтов', async () => {
  // 0.3.2 (44bb379) и 0.3.3 (fca8103) каталог Claude отказал: «Images or fonts that can't be checked».
  const walk = async (dir) => {
    const out = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...(await walk(full)));
      else out.push(path.relative(PLUGIN_DIR, full));
    }
    return out;
  };
  const media = (await walk(PLUGIN_DIR)).filter((f) => /\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf)$/i.test(f));
  assert.deepEqual(media, []);
});

test('страница инструментов ставит скиллы глобально', async () => {
  // Установщик по умолчанию кладёт скилл в текущий проект: без -g читатель
  // ставит его в одну папку, а запускает из другой.
  for (const page of ['tools/skills.md', 'ru/tools/skills.md']) {
    const text = await readFile(path.join(DOCS, page), 'utf8');
    for (const [line] of text.matchAll(/^npx skills add .*$/gm)) {
      assert.match(line, /^npx skills add -g /, `${page}: «${line}» поставит скилл только в текущий проект`);
    }
  }
});

test('скиллы ищут чужие аудиты во всех каталогах установщика', async () => {
  const { body } = await frontmatter('start');
  if (!body.includes('skills/')) return;
  for (const dir of ['~/.agents/skills', '~/.claude/skills', './.claude/skills']) {
    assert.ok(body.includes(dir), `start: не проверяет ${dir}, установленный туда аудит будет объявлен отсутствующим`);
  }
});

test('страницы атласа, которые называют скиллы, существуют', async () => {
  // Скиллы называют страницу путём, а ссылку отдаёт get_page MCP-сервера:
  // путь от переименованной страницы отправит читателя в 404 ровно тогда, когда нужно объяснение.
  const slugs = new Set(
    (await walkDocs()).map((file) => path.relative(DOCS, file).replace(/\.mdx?$/, '').replace(/\/?index$/, '')),
  );

  for (const name of await skillNames()) {
    const { body } = await frontmatter(name);
    const named = [...body.matchAll(/atlas page `([^`]+)`/g)].map(([, slug]) => slug);
    assert.ok(named.length > 0, `${name}: не называет ни одной страницы атласа`);
    for (const slug of named) {
      assert.ok(slugs.has(slug), `${name}: называет страницу ${slug}, такой в атласе нет`);
    }
  }
});

async function pluginFiles() {
  const walk = async (dir) => {
    const out = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...(await walk(full)));
      else out.push(path.relative(PLUGIN_DIR, full));
    }
    return out;
  };
  return walk(PLUGIN_DIR);
}

// Ссылки каталог Claude пропускает только в полях-ссылках этих двух файлов.
const LINK_FILES = new Set(['.claude-plugin/plugin.json', '.mcp.json']);

test('в папке плагина только то, что читает Claude Code', async () => {
  // 0.3.5 (b9338e4): mcp.json и plugin.json для Codex в корне plugin/ каталог счёл файлами с адресами.
  const allowed = /^(\.claude-plugin\/plugin\.json|\.mcp\.json|README\.md|LICENSE|skills\/[a-z-]+\/SKILL\.md)$/;
  assert.deepEqual((await pluginFiles()).filter((file) => !allowed.test(file)), []);
});

test('в текстах плагина нет того, что каталог Claude считает командами и адресами', async () => {
  // Каталог сверяет слова: 0.3.4 (33c6242) отклонён за install-строки, ссылки и curl,
  // 0.3.5 (b9338e4) — за hooks, agents, token, пути ~/.claude и ~/.agents. Список — из отказа.
  const forbidden = [
    [/https?:\/\/|www\./i, 'веб-адрес'],
    [/\b[a-z0-9-]+\.(com|org|net|io|dev|ai|app|co|md)\b(?!`)/i, 'голый домен'],
    [/\S+@\S+\.\w+/, 'почтовый адрес'],
    [/\b(npm|npx|pip|brew|curl|wget|yarn|pnpm|git clone)\b/i, 'менеджер пакетов или загрузчик'],
    [/\b(install\w*|download\w*)\b/i, 'установка или загрузка'],
    [/\$[A-Z_]{2,}|\$\{/, 'переменная'],
    [/\b(token|password|credential\w*|api key|secret)s?\b/i, 'учётные данные'],
    [/\b(hooks?|agents?|settings)\b/i, 'хуки, агенты, настройки'],
    [/~\/\.|\.claude\b|CLAUDE\.md|AGENTS\.md|\.mcp\.json|plugin\.json|SessionStart|--[a-z]+[A-Z]/, 'файл настроек или опция'],    // 0.3.6 (9373b11): README — за allowed-tools, permission и session; манифест и .mcp.json — за ссылки,
    // потому что слово «URL» в тексте называет поле url.
    [/\bURLs?\b|\bhomepage\b/i, 'имя поля-ссылки'],
    [/\bMCP\b/, 'отсылка к .mcp.json'],
    [/allowed-tools|\bpermissions?\b|\bsessions?\b|\blog ?in\b|\bconfig\w*/i, 'опция или вход'],
  ];
  for (const file of await pluginFiles()) {
    if (LINK_FILES.has(file) || file === 'LICENSE') continue;
    // Frontmatter скилла каталог читает как метаданные: allowed-tools там обязателен.
    const text = (await readFile(path.join(PLUGIN_DIR, file), 'utf8')).replace(/^---\n[\s\S]*?\n---\n/, '');
    for (const [pattern, what] of forbidden) {
      const hit = pattern.exec(text);
      assert.equal(hit, null, `plugin/${file}: «${hit?.[0]}» (${what}) — каталог Claude отклонит версию`);
    }
  }
});

test('ссылки в манифесте Claude — только в полях-ссылках', async () => {
  const manifest = await json(path.join(PLUGIN_DIR, '.claude-plugin/plugin.json'));
  // 0.3.7 (6aed5cd) отклонён за манифест: $schema — адрес вне поля-ссылки.
  assert.equal(manifest.$schema, undefined, 'plugin.json: $schema — адрес вне поля-ссылки');
  for (const field of ['name', 'displayName', 'description', 'keywords']) {
    assert.doesNotMatch(JSON.stringify(manifest[field] ?? ''), /https?:\/\/|\.com\b/, `plugin.json: адрес в поле ${field}`);
  }
});


test('Codex ставит плагин по маркетплейсу из .agents/plugins', async () => {
  const market = await json(path.join(ROOT, '.agents/plugins/marketplace.json'));
  const claude = await json(MARKETPLACE);
  assert.equal(market.name, claude.name, 'имя маркетплейса стоит в команде установки: у Codex и Claude Code оно одно');
  assert.equal(market.plugins.length, 1);
  const [entry] = market.plugins;
  assert.ok(entry.category, 'category у записи маркетплейса Codex обязательна');
  const manifest = await json(path.join(ROOT, entry.source.path, 'plugin.json'));
  assert.equal(manifest.name, entry.name, 'имя записи и манифеста задают plugin@marketplace');
});

test('пакет Codex собран из plugin/ и листинга ChatGPT, а не правлен руками', async () => {
  const walk = async (dir) => {
    const out = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...(await walk(full)));
      else out.push(path.relative(CODEX_DIR, full));
    }
    return out;
  };
  const expected = await codexFiles();
  assert.deepEqual((await walk(CODEX_DIR)).sort(), [...expected.keys()].sort(), 'состав codex/ разошёлся: npm run build:codex');
  for (const [rel, text] of expected) {
    assert.equal(await readFile(path.join(CODEX_DIR, rel), 'utf8'), text, `codex/${rel} разошёлся с источниками: npm run build:codex`);
  }
});
