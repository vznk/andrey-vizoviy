// Мінімальна заміна Cloudflare D1 на вбудованій SQLite з Node (той самий рушій).
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA } from '../../functions/_lib/schema.js';

export function makeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    all: async () => ({ results: db.prepare(sql).all(...args).map((r) => ({ ...r })) }),
    first: async (col) => { const r = db.prepare(sql).get(...args); return r ? (col ? r[col] : { ...r }) : null; },
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => Promise.all(list.map((s) => s.run())), _raw: db };
}

export function makeKV() {
  const m = new Map();
  return {
    get: async (k, type) => { const v = m.get(k); if (v == null) return null; return type === 'arrayBuffer' ? v.value : v.value; },
    getWithMetadata: async (k) => { const v = m.get(k); return v ? { value: v.value, metadata: v.metadata } : { value: null, metadata: null }; },
    put: async (k, value, opts = {}) => { m.set(k, { value, metadata: opts.metadata || null }); },
    delete: async (k) => { m.delete(k); },
    _map: m,
  };
}
