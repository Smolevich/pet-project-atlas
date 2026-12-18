/**
 * Счётчик вызовов MCP для дашборда аналитики: время, метод, инструмент, клиент, анонимный
 * посетитель, «свой» ли вызов, длительность, ошибка. Ни аргументов, ни текста
 * запросов, ни адресов не хранит.
 */
import { createHash, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS calls (
  ts TEXT NOT NULL,
  method TEXT NOT NULL,
  tool TEXT,
  client TEXT NOT NULL,
  visitor TEXT NOT NULL,
  team INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  error INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS calls_ts ON calls (ts);
CREATE TABLE IF NOT EXISTS salts (day TEXT PRIMARY KEY, salt TEXT NOT NULL);
`;

// Порядок важен: Codex и Claude Code ходят через библиотеки, в строке которых
// встречаются чужие имена, поэтому проверяем от самого узнаваемого.
const CLIENT_PATTERNS = [
  ['chatgpt', /openai-mcp|chatgpt/i],
  ['codex', /codex/i],
  ['claude', /claude|anthropic/i],
];

/** Клиент по User-Agent и clientInfo.name из initialize: chatgpt / codex / claude / other. */
export function classifyClient(userAgent = '', clientName = '') {
  const text = `${clientName} ${userAgent}`;
  return CLIENT_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? 'other';
}

/** Свой вызов: флаг team=1 в адресе или заголовке либо адрес из списка наших машин. */
export function isTeam({ query, header, ip, teamIps }) {
  return query === '1' || header === '1' || (Boolean(ip) && teamIps.includes(ip));
}

/** Список адресов из строки окружения через запятую. */
export function parseTeamIps(value = '') {
  return value.split(',').map((s) => s.trim()).filter(Boolean);
}

/**
 * Хэш посетителя с солью дня, как у Plausible: внутри суток один человек — один
 * хэш, а соль прошлых дней стирается, и связать дни или вернуть адрес нельзя.
 */
export function visitorHash(salt, ip, userAgent) {
  return createHash('sha256').update(`${salt}|${ip}|${userAgent}`).digest('hex').slice(0, 16);
}

/** Хранилище в SQLite. Без пути — заглушка: сервер работает и без счётчика. */
export function openUsageStore(dbPath, now = () => new Date()) {
  if (!dbPath) return { record() {}, close() {} };
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA);
  const getSalt = db.prepare('SELECT salt FROM salts WHERE day = ?');
  const putSalt = db.prepare('INSERT INTO salts (day, salt) VALUES (?, ?)');
  const dropSalts = db.prepare('DELETE FROM salts WHERE day <> ?');
  const insert = db.prepare(
    'INSERT INTO calls (ts, method, tool, client, visitor, team, duration_ms, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );

  const saltFor = (day) => {
    const row = getSalt.get(day);
    if (row) return row.salt;
    const salt = randomBytes(16).toString('hex');
    dropSalts.run(day);
    putSalt.run(day, salt);
    return salt;
  };

  return {
    record({ method, tool = null, client, ip = '', userAgent = '', team, durationMs, error }) {
      const ts = now().toISOString();
      const visitor = visitorHash(saltFor(ts.slice(0, 10)), ip, userAgent);
      insert.run(ts, method, tool, client, visitor, team ? 1 : 0, Math.round(durationMs), error ? 1 : 0);
    },
    close: () => db.close(),
  };
}
