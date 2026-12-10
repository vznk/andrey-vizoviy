// Схема бази D1. Таблиці створюються самі при першому запиті (CREATE TABLE IF NOT EXISTS).
export const SCHEMA = `-- Вакансії, сесії адмінки, запити на вхід через Telegram.
CREATE TABLE IF NOT EXISTS vacancies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug_uk TEXT NOT NULL UNIQUE,
  slug_ru TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'hidden', 'inactive')),
  partner TEXT NOT NULL DEFAULT '',
  valid_until TEXT NOT NULL DEFAULT '',
  photo TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS vacancies_status ON vacancies (status);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  tg_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_requests (
  code TEXT PRIMARY KEY,
  browser_hash TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  tg_id TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  approved_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,  -- назва в нижньому регістрі (SQLite не знижує кирилицю сам)
  contact TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Адміни, додані через запрошення (власники — у змінній ADMIN_TG_IDS на Cloudflare).
CREATE TABLE IF NOT EXISTS admins (
  tg_id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  added_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invites (
  code_hash TEXT PRIMARY KEY,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  used_by TEXT NOT NULL DEFAULT ''
);

-- Одноразові посилання на вхід у браузері (5 хв).
CREATE TABLE IF NOT EXISTS login_links (
  code_hash TEXT PRIMARY KEY,
  tg_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

-- Заявки з сайту.
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  interest TEXT NOT NULL DEFAULT '',
  docs TEXT NOT NULL DEFAULT '',
  vacancy TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  form TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT '',
  page TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',
  note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);`;

let ready = null;
export function ensureSchema(db) {
  if (!db) return Promise.resolve();
  if (!ready) {
    const stmts = SCHEMA.split(';').map((s) => s.replace(/--.*$/gm, '').trim()).filter(Boolean);
    ready = db.batch(stmts.map((s) => db.prepare(s))).catch((e) => { ready = null; throw e; });
  }
  return ready;
}
