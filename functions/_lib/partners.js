// Партнери (роботодавці): видно лише в адмінці. У вакансії зберігається назва партнера (поле partner).
// Порівняння назв — без урахування регістру через name_key (SQLite сам не знижує кирилицю).
const s = (v, max = 200) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
export const keyOf = (name) => s(name, 120).toLowerCase();

export function normPartner(b) {
  return { name: s(b && b.name, 120), contact: s(b && b.contact, 120), phone: s(b && b.phone, 40), note: String((b && b.note) || '').trim().slice(0, 2000) };
}

async function vacancyCounts(db) {
  const { results } = await db.prepare("SELECT partner FROM vacancies WHERE TRIM(partner) <> ''").all();
  const counts = new Map(), names = new Map();
  for (const r of results) {
    const k = keyOf(r.partner);
    counts.set(k, (counts.get(k) || 0) + 1);
    if (!names.has(k)) names.set(k, s(r.partner, 120));
  }
  return { counts, names };
}

// Партнери, вписані у вакансії текстом до появи списку, переносяться в список (без дублів).
async function importFromVacancies(db, names) {
  const now = new Date().toISOString();
  for (const [k, name] of names) {
    await db.prepare('INSERT OR IGNORE INTO partners (name, name_key, created_at, updated_at) VALUES (?, ?, ?, ?)').bind(name, k, now, now).run();
  }
}

const row = (r, counts) => ({ id: r.id, name: r.name, contact: r.contact, phone: r.phone, note: r.note, vacancies: counts.get(r.name_key) || 0 });

export async function listPartners(db) {
  const { counts, names } = await vacancyCounts(db);
  await importFromVacancies(db, names);
  const { results } = await db.prepare('SELECT * FROM partners').all();
  return results.map((r) => row(r, counts)).sort((a, b) => a.name.localeCompare(b.name, 'uk'));
}

export async function getPartner(db, id) {
  const r = await db.prepare('SELECT * FROM partners WHERE id = ?').bind(id).first();
  if (!r) return null;
  return row(r, (await vacancyCounts(db)).counts);
}

const taken = async (db, key, exceptId = 0) => !!(await db.prepare('SELECT id FROM partners WHERE name_key = ? AND id <> ?').bind(key, exceptId).first());

export async function createPartner(db, b) {
  const p = normPartner(b);
  if (!p.name) return { error: 'name' };
  if (await taken(db, keyOf(p.name))) return { error: 'duplicate' };
  const now = new Date().toISOString();
  const r = await db.prepare('INSERT INTO partners (name, name_key, contact, phone, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(p.name, keyOf(p.name), p.contact, p.phone, p.note, now, now).run();
  return { id: r.meta.last_row_id };
}

// Перейменування оновлює назву в усіх вакансіях цього партнера.
export async function updatePartner(db, id, b) {
  const old = await db.prepare('SELECT * FROM partners WHERE id = ?').bind(id).first();
  if (!old) return { error: 'not_found' };
  const p = normPartner(b);
  if (!p.name) return { error: 'name' };
  if (await taken(db, keyOf(p.name), id)) return { error: 'duplicate' };
  const now = new Date().toISOString();
  await db.prepare('UPDATE partners SET name = ?, name_key = ?, contact = ?, phone = ?, note = ?, updated_at = ? WHERE id = ?')
    .bind(p.name, keyOf(p.name), p.contact, p.phone, p.note, now, id).run();
  if (p.name !== old.name) {
    const { results } = await db.prepare("SELECT id, partner FROM vacancies WHERE TRIM(partner) <> ''").all();
    for (const v of results) if (keyOf(v.partner) === old.name_key) await db.prepare('UPDATE vacancies SET partner = ? WHERE id = ?').bind(p.name, v.id).run();
  }
  return { ok: true };
}

export async function deletePartner(db, id) {
  const p = await getPartner(db, id);
  if (!p) return { error: 'not_found' };
  if (p.vacancies > 0) return { error: 'in_use', count: p.vacancies };
  await db.prepare('DELETE FROM partners WHERE id = ?').bind(id).run();
  return { ok: true };
}
