import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createAtlasServer } from '../server.mjs';
import { classifyClient, isTeam, openUsageStore, parseTeamIps } from '../lib/usage.mjs';
import { INDEX } from './fixture.mjs';

test('ChatGPT узнаётся по User-Agent коннектора OpenAI', () => {
  assert.equal(classifyClient('openai-mcp/1.0.0'), 'chatgpt');
});

test('Claude Code узнаётся по clientInfo из initialize', () => {
  assert.equal(classifyClient('node', 'claude-code'), 'claude');
});

test('Codex узнаётся по clientInfo, даже если в User-Agent есть другое имя', () => {
  assert.equal(classifyClient('anthropic-compatible-client', 'codex-mcp-client'), 'codex');
});

test('незнакомый клиент попадает в other', () => {
  assert.equal(classifyClient('curl/8.0'), 'other');
});

test('флаг team=1 в адресе делает вызов своим', () => {
  assert.equal(isTeam({ query: '1', header: undefined, ip: '203.0.113.5', teamIps: [] }), true);
});

test('адрес из списка наших машин делает вызов своим', () => {
  assert.equal(isTeam({ query: null, header: undefined, ip: '203.0.113.5', teamIps: parseTeamIps(' 203.0.113.5 ,198.51.100.1') }), true);
});

test('без флага и с чужим адресом вызов внешний', () => {
  assert.equal(isTeam({ query: null, header: undefined, ip: '203.0.113.9', teamIps: ['203.0.113.5'] }), false);
});

test('пустой адрес не совпадает с пустым списком', () => {
  assert.equal(isTeam({ query: null, header: undefined, ip: '', teamIps: parseTeamIps('') }), false);
});

let dir;
let db;
let server;
let endpoint;

before(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'atlas-usage-'));
  db = path.join(dir, 'usage.db');
  server = createAtlasServer(INDEX, { usage: openUsageStore(db), teamIps: ['198.51.100.7'] });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  endpoint = `http://127.0.0.1:${server.address().port}/mcp`;
});

after(() => {
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

const rpc = (body, { query = '', headers = {} } = {}) =>
  fetch(endpoint + query, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'openai-mcp/1.0.0', ...headers },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, ...body }),
  }).then((r) => r.json());

const rows = () => new DatabaseSync(db, { readOnly: true }).prepare('SELECT * FROM calls ORDER BY rowid').all();
const last = () => rows().at(-1);

test('вызов инструмента пишется с клиентом и без ошибки', async () => {
  await rpc({ method: 'tools/call', params: { name: 'list_sections', arguments: {} } });
  const { method, tool, client, error, team } = last();
  assert.deepEqual({ method, tool, client, error, team }, { method: 'tools/call', tool: 'list_sections', client: 'chatgpt', error: 0, team: 0 });
});

test('аргументы запроса в счётчик не попадают', async () => {
  await rpc({ method: 'tools/call', params: { name: 'search_playbook', arguments: { query: 'секретный-запрос' } } });
  assert.doesNotMatch(JSON.stringify(rows()), /секретный-запрос/);
});

test('адрес клиента в счётчик не попадает', async () => {
  await rpc({ method: 'ping' }, { headers: { 'X-Forwarded-For': '203.0.113.77' } });
  await rpc({ method: 'tools/call', params: { name: 'list_sections' } }, { headers: { 'X-Forwarded-For': '203.0.113.77' } });
  assert.doesNotMatch(JSON.stringify(rows()), /203\.0\.113\.77/);
});

test('ошибка инструмента отмечается в счётчике', async () => {
  await rpc({ method: 'tools/call', params: { name: 'get_page', arguments: { slug: 'no/such-page' } } });
  assert.equal(last().error, 1);
});

test('незнакомое имя инструмента пишется как unknown, а не как прислали', async () => {
  await rpc({ method: 'tools/call', params: { name: 'drop table' } });
  assert.equal(last().tool, 'unknown');
});

test('initialize пишется с клиентом из clientInfo', async () => {
  await rpc(
    { method: 'initialize', params: { protocolVersion: '2025-06-18', clientInfo: { name: 'claude-code', version: '1' } } },
    { headers: { 'User-Agent': 'node' } },
  );
  assert.deepEqual([last().method, last().client], ['initialize', 'claude']);
});

test('ping в счётчик не пишется', async () => {
  const before = rows().length;
  await rpc({ method: 'ping' });
  assert.equal(rows().length, before);
});

test('вызов с team=1 в адресе помечен своим', async () => {
  await rpc({ method: 'tools/call', params: { name: 'list_sections' } }, { query: '?team=1' });
  assert.equal(last().team, 1);
});

test('вызов с адреса из списка наших машин помечен своим', async () => {
  await rpc({ method: 'tools/call', params: { name: 'list_sections' } }, { headers: { 'X-Forwarded-For': '198.51.100.7' } });
  assert.equal(last().team, 1);
});

test('один клиент в течение суток — один посетитель', async () => {
  const headers = { 'X-Forwarded-For': '192.0.2.10' };
  await rpc({ method: 'tools/call', params: { name: 'list_sections' } }, { headers });
  await rpc({ method: 'tools/call', params: { name: 'checklist' } }, { headers });
  const [a, b] = rows().slice(-2);
  assert.equal(a.visitor, b.visitor);
});

test('разные адреса — разные посетители', async () => {
  await rpc({ method: 'tools/call', params: { name: 'list_sections' } }, { headers: { 'X-Forwarded-For': '192.0.2.11' } });
  await rpc({ method: 'tools/call', params: { name: 'list_sections' } }, { headers: { 'X-Forwarded-For': '192.0.2.12' } });
  const [a, b] = rows().slice(-2);
  assert.notEqual(a.visitor, b.visitor);
});

test('на следующий день у того же клиента другой хэш: соль прошлого дня стёрта', () => {
  const file = path.join(dir, 'days.db');
  let now = new Date('2026-12-01T10:00:00Z');
  const store = openUsageStore(file, () => now);
  const call = { method: 'tools/call', tool: 'checklist', client: 'other', ip: '192.0.2.1', userAgent: 'x', team: false, durationMs: 1, error: false };
  store.record(call);
  now = new Date('2026-12-02T10:00:00Z');
  store.record(call);
  store.close();
  const [a, b] = new DatabaseSync(file, { readOnly: true }).prepare('SELECT visitor FROM calls').all();
  assert.notEqual(a.visitor, b.visitor);
});

test('сбой хранилища не ломает ответ сервера', async () => {
  const broken = { record() { throw new Error('disk full'); }, close() {} };
  const srv = createAtlasServer(INDEX, { usage: broken });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const res = await fetch(`http://127.0.0.1:${srv.address().port}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_sections' } }),
  });
  srv.close();
  assert.equal(res.status, 200);
});
