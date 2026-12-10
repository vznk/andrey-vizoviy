// Заявки з сайту в базі: збереження, список, CSV (SPEC 2026-12-10, вкладка «Заявки»).
export const CONTACT = { call: 'Дзвінок', telegram: 'Telegram', viber: 'Viber' };
export const INTEREST = { work: 'Робота', work_visa: 'Робота й віза', visa: 'Лише віза', other: 'Інше' };
export const DOCS = { biometric: 'Біометрія', visa: 'Віза' };
export const LANG = { uk: 'UA', ru: 'RU' };
export const FORM = { header: 'кнопка в шапці', hero: 'головний екран', inline: 'форма на сторінці', vacancy: 'сторінка вакансії', dock: 'нижня панель', menu: 'меню', cta: 'блок «Готові поїхати?»', 'jobs-empty': 'порожній список вакансій' };
export const STATUS = { new: 'Нова', work: 'В роботі', done: 'Оформлено', rejected: 'Відмова' };

export async function saveLead(db, d, phone, now = new Date()) {
  const t = now.toISOString();
  await db.prepare(`INSERT INTO leads (created_at, name, phone, contact, interest, docs, vacancy, source, form, lang, page, status, note, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', '', ?)`)
    .bind(t, d.name, phone, d.contact, d.interest, d.docs, d.vacancy, d.source, d.form, d.lang, d.page, t).run();
}

// Пошук без урахування регістру (SQLite не знижує кирилицю) і за цифрами номера.
export async function listLeads(db, { status = '', q = '' } = {}) {
  const all = (await db.prepare('SELECT * FROM leads ORDER BY id DESC LIMIT 5000').all()).results || [];
  const counts = { new: 0, work: 0, done: 0, rejected: 0 };
  all.forEach((x) => { if (x.status in counts) counts[x.status]++; });
  const qq = String(q).trim().toLowerCase(), qd = qq.replace(/\D/g, '');
  const items = all.filter((x) => {
    if (status && x.status !== status) return false;
    if (!qq) return true;
    if ([x.name, x.vacancy, x.note, x.page, x.source].join(' ').toLowerCase().includes(qq)) return true;
    return qd.length >= 3 && x.phone.replace(/\D/g, '').includes(qd);
  });
  return { items, counts, total: all.length };
}

export async function updateLead(db, id, b) {
  const row = await db.prepare('SELECT * FROM leads WHERE id = ?').bind(id).first();
  if (!row) return 404;
  const status = b.status === undefined ? row.status : b.status;
  const note = b.note === undefined ? row.note : b.note;
  if (!STATUS[status] || typeof note !== 'string' || note.length > 2000) return 400;
  await db.prepare('UPDATE leads SET status = ?, note = ?, updated_at = ? WHERE id = ?').bind(status, note.trim(), new Date().toISOString(), id).run();
  return 200;
}

const kyiv = (iso) => new Intl.DateTimeFormat('uk-UA', { timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(',', '');

// Комірка CSV: у лапках, якщо є кома, лапки або перенос; формули (=, @, +/- не з цифри) знешкоджуємо апострофом.
function cell(v) {
  let s = String(v == null ? '' : v);
  if (/^[=@\t\r]/.test(s) || /^[+-][^\d\s]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function leadsCsv(items) {
  const head = ['Дата', 'Ім’я', 'Телефон', 'Як зв’язатися', 'Що цікавить', 'Документи', 'Вакансія', 'Звідки', 'Форма', 'Мова', 'Сторінка', 'Статус', 'Нотатка'];
  const rows = items.map((x) => [kyiv(x.created_at), x.name, x.phone, CONTACT[x.contact] || x.contact, INTEREST[x.interest] || x.interest, DOCS[x.docs] || x.docs,
    x.vacancy, x.source, FORM[x.form] || x.form, LANG[x.lang] || x.lang, x.page, STATUS[x.status] || x.status, x.note]);
  return '﻿' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
