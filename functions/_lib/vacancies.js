// Вакансії: перевірка даних, адреси сторінок (slug), робота з базою D1.
// Партнер зберігається лише тут і віддається тільки в адмінку.

export const TEXT_FIELDS = ['title', 'city', 'region', 'near', 'living', 'bonus', 'schedule', 'shifts', 'housing_note', 'transport', 'perks_other', 'min_term', 'visa', 'language', 'extra'];
export const LIST_FIELDS = ['duties', 'reqs'];
export const PERKS = ['no_experience', 'training', 'own_language', 'lunch', 'clothes', 'drinks', 'ticket', 'bonus_pay'];
const STATUSES = ['active', 'hidden', 'inactive'];
export const SPHERES = ['warehouse', 'production', 'food', 'auto', 'hotel', 'other'];
const MAX = { text: 300, extra: 3000, list: 20 };

// ---------- Транслітерація ----------
const UK = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', ы: 'y', э: 'e', ё: 'e', ъ: '' };
const UK_START = { є: 'ye', ї: 'yi', й: 'y', ю: 'yu', я: 'ya' };
const RU = { ...UK, г: 'g', и: 'i', й: 'i', е: 'e', ю: 'iu', я: 'ia', х: 'kh', щ: 'shch' };
const PL = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z' };

export function slugify(text, lang = 'uk') {
  const map = lang === 'ru' ? RU : UK;
  let out = '';
  let prevLetter = false;
  for (const ch of String(text).toLowerCase().replace(/[’'ʼ`]/g, '')) {
    let r;
    if (lang === 'uk' && !prevLetter && UK_START[ch]) r = UK_START[ch];
    else if (map[ch] !== undefined) r = map[ch];
    else if (PL[ch]) r = PL[ch];
    else if (/[a-z0-9]/.test(ch)) r = ch;
    else r = '-';
    prevLetter = r !== '-';
    out += r;
  }
  return out.replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 80).replace(/-$/, '') || 'vakansiia';
}

// ---------- Перевірка й нормалізація ----------
const s = (v, max = MAX.text) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(',', '.').replace(/\s/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};
const int = (v) => { const n = num(v); return n === null ? null : Math.round(n); };
const date = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const list = (v) => (Array.isArray(v) ? v.map((x) => s(x)).filter(Boolean).slice(0, MAX.list) : []);
const key = (v) => (typeof v === 'string' && /^v\/[a-z0-9-]+\.(webp|jpg|png)$/.test(v) ? v : '');

function lang(o = {}) {
  const r = {};
  for (const f of TEXT_FIELDS) r[f] = s(o[f], f === 'extra' ? MAX.extra : MAX.text);
  for (const f of LIST_FIELDS) r[f] = list(o[f]);
  return r;
}

// Кому ставка: галочки в адмінці (рішення 2026-12-10). Порожньо — для всіх.
export const WHO = ['men', 'women', 'couples'];

export function normalize(input = {}) {
  const c = input.common || {};
  const value = {
    status: STATUSES.includes(input.status) ? input.status : 'active',
    partner: s(input.partner),
    valid_until: date(input.valid_until),
    photo: key(input.photo),
    gallery: Array.isArray(input.gallery) ? input.gallery.map(key).filter(Boolean).slice(0, 8) : [],
    common: {
      rates: (Array.isArray(c.rates) ? c.rates : []).map((r) => ({ amount: num(r && r.amount), who: WHO.filter((w) => r && Array.isArray(r.who) && r.who.includes(w)), uk: s(r && r.uk), ru: s(r && r.ru) })).filter((r) => r.amount > 0).slice(0, 8),
      men: !!c.men, women: !!c.women, couples: !!c.couples,
      age_from: int(c.age_from), age_to: int(c.age_to),
      housing_free: !!c.housing_free,
      housing_price: c.housing_free ? null : num(c.housing_price),
      housing_people: s(c.housing_people, 20),
      starts: (Array.isArray(c.starts) ? c.starts : []).map((x) => ({ date: date(x && x.date), places: int(x && x.places) })).filter((x) => x.date).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 20),
      perks: (Array.isArray(c.perks) ? c.perks : []).filter((p) => PERKS.includes(p)),
      contract: s(c.contract, 80),
      sphere: SPHERES.includes(c.sphere) ? c.sphere : 'other',
    },
    uk: lang(input.uk),
    ru: lang(input.ru),
  };
  const errors = {};
  if (!value.uk.title) errors.title = 'Вкажіть назву вакансії';
  if (!value.uk.city) errors.city = 'Вкажіть місто роботи';
  if (!value.common.rates.length) errors.rates = 'Додайте хоча б одну ставку';
  if (!value.uk.schedule) errors.schedule = 'Вкажіть графік';
  if (!value.common.housing_free && !(value.common.housing_price > 0)) errors.housing = 'Вкажіть ціну житла або позначте «безкоштовно»';
  return Object.keys(errors).length ? { ok: false, errors, value } : { ok: true, value };
}

// ---------- База ----------
function rowToVacancy(row, today) {
  if (!row) return null;
  const d = JSON.parse(row.data);
  const expired = row.valid_until && today && row.valid_until < today;
  return {
    id: row.id, slug_uk: row.slug_uk, slug_ru: row.slug_ru,
    status: expired ? 'inactive' : row.status, stored_status: row.status, expired: !!expired,
    partner: row.partner, valid_until: row.valid_until, photo: row.photo, gallery: d.gallery || [],
    common: d.common, uk: d.uk, ru: d.ru, created_at: row.created_at, updated_at: row.updated_at,
  };
}

async function uniqueSlug(db, col, base, exceptId = 0) {
  let slug = base;
  for (let n = 2; ; n++) {
    const hit = await db.prepare(`SELECT id FROM vacancies WHERE ${col} = ? AND id != ?`).bind(slug, exceptId).first();
    if (!hit) return slug;
    slug = `${base}-${n}`;
  }
}

async function slugs(db, v, exceptId = 0) {
  const ruTitle = v.ru.title || v.uk.title;
  const ruCity = v.ru.city || v.uk.city;
  return [
    await uniqueSlug(db, 'slug_uk', slugify(`${v.uk.title} ${v.uk.city}`, 'uk'), exceptId),
    await uniqueSlug(db, 'slug_ru', slugify(`${ruTitle} ${ruCity}`, 'ru'), exceptId),
  ];
}

const dataJson = (v) => JSON.stringify({ common: v.common, uk: v.uk, ru: v.ru, gallery: v.gallery });

export async function createVacancy(db, input, now = new Date().toISOString()) {
  const r = normalize(input);
  if (!r.ok) throw Object.assign(new Error('invalid'), { errors: r.errors });
  const v = r.value;
  // Якщо дві вакансії з однаковою назвою зберігають одночасно, адреса може збігтися: тоді беремо наступний номер.
  for (let attempt = 0; ; attempt++) {
    let [su, sr] = await slugs(db, v);
    if (attempt) { su = `${su}-${attempt + 1}`; sr = `${sr}-${attempt + 1}`; [su, sr] = [await uniqueSlug(db, 'slug_uk', su), await uniqueSlug(db, 'slug_ru', sr)]; }
    try {
      const res = await db.prepare('INSERT INTO vacancies (slug_uk, slug_ru, status, partner, valid_until, photo, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(su, sr, v.status, v.partner, v.valid_until, v.photo, dataJson(v), now, now).run();
      return res.meta.last_row_id;
    } catch (e) {
      if (attempt < 5 && /UNIQUE/i.test(String(e && e.message))) continue;
      throw e;
    }
  }
}

export async function updateVacancy(db, id, input, now = new Date().toISOString()) {
  const r = normalize(input);
  if (!r.ok) throw Object.assign(new Error('invalid'), { errors: r.errors });
  const v = r.value;
  // Адреса сторінки (slug) задається один раз при створенні й не змінюється, щоб посилання не ламались.
  const res = await db.prepare('UPDATE vacancies SET status = ?, partner = ?, valid_until = ?, photo = ?, data = ?, updated_at = ? WHERE id = ?')
    .bind(v.status, v.partner, v.valid_until, v.photo, dataJson(v), now, id).run();
  return res.meta.changes > 0;
}

export async function getVacancy(db, id, today) {
  return rowToVacancy(await db.prepare('SELECT * FROM vacancies WHERE id = ?').bind(id).first(), today);
}

export async function listVacancies(db, { status = '', q = '' } = {}, today) {
  const { results } = await db.prepare('SELECT * FROM vacancies ORDER BY updated_at DESC, id DESC').all();
  let list = results.map((r) => rowToVacancy(r, today));
  if (status) list = list.filter((v) => v.status === status);
  if (q) {
    const needle = q.toLowerCase();
    list = list.filter((v) => [v.uk.title, v.uk.city, v.ru.title, v.ru.city, v.partner].join(' ').toLowerCase().includes(needle));
  }
  return list;
}

export async function setStatus(db, id, status, now = new Date().toISOString()) {
  if (!STATUSES.includes(status)) return false;
  const res = await db.prepare('UPDATE vacancies SET status = ?, updated_at = ? WHERE id = ?').bind(status, now, id).run();
  return res.meta.changes > 0;
}

export async function copyVacancy(db, id, now = new Date().toISOString()) {
  const v = await getVacancy(db, id);
  if (!v) return null;
  const suffix = { uk: ' (копія)', ru: ' (копия)' };
  return createVacancy(db, {
    ...v, status: 'hidden',
    uk: { ...v.uk, title: v.uk.title + suffix.uk },
    ru: { ...v.ru, title: v.ru.title ? v.ru.title + suffix.ru : '' },
  }, now);
}

export async function deleteVacancy(db, kv, id) {
  const v = await getVacancy(db, id);
  if (!v) return false;
  // Фото видаляємо, лише якщо їх не використовує інша вакансія (після копіювання фото спільні).
  const keys = [v.photo, ...v.gallery].filter(Boolean);
  await db.prepare('DELETE FROM vacancies WHERE id = ?').bind(id).run();
  if (kv && keys.length) {
    const { results } = await db.prepare('SELECT photo, data FROM vacancies').all();
    const used = new Set(results.flatMap((r) => [r.photo, ...(JSON.parse(r.data).gallery || [])]));
    for (const k of keys) if (!used.has(k)) await kv.delete(k);
  }
  return true;
}

export async function publicList(db, today) {
  return (await listVacancies(db, {}, today)).filter((v) => v.status === 'active');
}

export async function findBySlug(db, L, slug, today) {
  const col = L === 'ru' ? 'slug_ru' : 'slug_uk';
  const v = rowToVacancy(await db.prepare(`SELECT * FROM vacancies WHERE ${col} = ?`).bind(slug).first(), today);
  return v ? { vacancy: v, status: v.status } : null;
}
