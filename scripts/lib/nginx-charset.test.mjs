import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The deploy installs this file as the nginx site; robots.txt and the llms files must go out as
// text/plain; charset=utf-8 (PP-2271), and nginx only adds the charset when it is told to.
const conf = readFileSync(new URL('../../nginx-atlas.conf', import.meta.url), 'utf8');
const directive = (name) => conf.match(new RegExp(`^\\s*${name}\\s+([^;]+);`, 'm'))?.[1].trim();

test('nginx serves text as UTF-8', () => {
  assert.equal(directive('charset'), 'utf-8');
});

test('the charset reaches plain text and Markdown', () => {
  const types = directive('charset_types')?.split(/\s+/) ?? [];
  for (const type of ['text/plain', 'text/markdown']) assert.ok(types.includes(type), type);
});

test('Markdown twins of the pages go out as text/markdown', () => {
  const block = conf.match(/location ~ \\\.md\$ \{([^}]*\})/)?.[1] ?? '';
  assert.match(block, /types \{ text\/markdown md; \}/);
});
