// Telegram-бот адмінки: кнопка «Адмін панель», вхід, запрошення адмінів, одноразові посилання (SPEC 2026-12-10).
import { tg, isAdmin, isOwner, admins, appKey, webhookSecret, randomToken, sha256, createSession } from './auth.js';

const LINK_TTL_MS = 5 * 60 * 1000;
const INVITE_TTL_MS = 24 * 3600 * 1000;
const LOGIN_TTL_MS = 5 * 60 * 1000;
export const SETUP_VERSION = '2026-12-10.1';
const botName = (env) => env.TG_BOT_USERNAME || 'andriy_vizoviy_bot';
const fullName = (u) => [u.first_name, u.last_name].filter(Boolean).join(' ') || (u.username ? '@' + u.username : String(u.id));

export async function appUrl(env, origin) { return `${origin}/admin/?app=${await appKey(env)}`; }

export async function setMenuButton(env, chatId, origin) {
  return tg(env, 'setChatMenuButton', { chat_id: Number(chatId), menu_button: { type: 'web_app', text: 'Адмін панель', web_app: { url: await appUrl(env, origin) } } });
}
export const resetMenuButton = (env, chatId) => tg(env, 'setChatMenuButton', { chat_id: Number(chatId), menu_button: { type: 'default' } });

// Одноразове посилання на вхід у звичайному браузері.
export async function createLoginLink(env, id, name, origin, now = Date.now()) {
  await env.DB.prepare('DELETE FROM login_links WHERE created_at < ?').bind(new Date(now - 24 * 3600e3).toISOString()).run();
  const code = randomToken(24);
  await env.DB.prepare('INSERT INTO login_links (code_hash, tg_id, name, created_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(code), String(id), name || '', new Date(now).toISOString()).run();
  return `${origin}/api/admin/login/link?c=${code}`;
}

// Повертає Set-Cookie для сесії або null, якщо посилання неправильне, використане чи застаріле.
export async function useLoginLink(env, code, now = Date.now()) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(code || '')) return null;
  const hash = await sha256(code);
  const row = await env.DB.prepare('SELECT * FROM login_links WHERE code_hash = ?').bind(hash).first();
  if (!row) return null;
  await env.DB.prepare('DELETE FROM login_links WHERE code_hash = ?').bind(hash).run();
  if (now - Date.parse(row.created_at) > LINK_TTL_MS) return null;
  if (!(await isAdmin(env, row.tg_id))) return null;
  return createSession(env, row.tg_id, row.name, now);
}

export async function createInvite(env, byId, now = Date.now()) {
  await env.DB.prepare('DELETE FROM invites WHERE created_at < ?').bind(new Date(now - 7 * 24 * 3600e3).toISOString()).run();
  const code = randomToken(18);
  await env.DB.prepare('INSERT INTO invites (code_hash, created_by, created_at) VALUES (?, ?, ?)').bind(await sha256(code), String(byId), new Date(now).toISOString()).run();
  return { url: `https://t.me/${botName(env)}?start=inv_${code}`, expires_at: new Date(now + INVITE_TTL_MS).toISOString() };
}

async function acceptInvite(env, code, m, origin, now) {
  const chat = m.chat.id, id = String(m.from.id), name = fullName(m.from);
  const hash = await sha256(code);
  const inv = await env.DB.prepare('SELECT * FROM invites WHERE code_hash = ?').bind(hash).first();
  if (!inv || inv.used_by || now - Date.parse(inv.created_at) > INVITE_TTL_MS) {
    return tg(env, 'sendMessage', { chat_id: chat, text: '⛔ Запрошення недійсне або застаріло. Попросіть адміна надіслати нове.' });
  }
  await env.DB.prepare('UPDATE invites SET used_by = ? WHERE code_hash = ?').bind(id, hash).run();
  if (!(await isAdmin(env, id))) {
    await env.DB.prepare('INSERT INTO admins (tg_id, name, added_by, created_at) VALUES (?, ?, ?, ?)').bind(id, name, inv.created_by, new Date(now).toISOString()).run();
  }
  await setMenuButton(env, chat, origin);
  await tg(env, 'sendMessage', { chat_id: chat, text: '✅ Вас додано до адмінів сайту andriy-vizoviy.com.ua. Відкривайте адмінку кнопкою «Адмін панель» ліворуч від поля введення.' });
  await tg(env, 'sendMessage', { chat_id: Number(inv.created_by), text: `👤 ${name} тепер адмін сайту.` });
}

async function approveLogin(env, code, m, now) {
  const req = await env.DB.prepare('SELECT * FROM login_requests WHERE code = ?').bind(code).first();
  const chat = m.chat.id, id = String(m.from.id);
  if (!req || now - Date.parse(req.created_at) > LOGIN_TTL_MS) {
    return tg(env, 'sendMessage', { chat_id: chat, text: '⏱ Посилання для входу застаріло. Відкрийте адмінку й натисніть «Увійти» ще раз.' });
  }
  if (await isAdmin(env, id)) {
    await env.DB.prepare('UPDATE login_requests SET tg_id = ?, name = ?, approved_at = ? WHERE code = ?').bind(id, fullName(m.from), new Date(now).toISOString(), code).run();
    return tg(env, 'sendMessage', { chat_id: chat, text: '✅ Вхід підтверджено. Поверніться до браузера з адмінкою.' });
  }
  await env.DB.prepare("UPDATE login_requests SET tg_id = ?, approved_at = 'denied' WHERE code = ?").bind(id, code).run();
  return tg(env, 'sendMessage', { chat_id: chat, text: '⛔ Немає доступу до адмінки.' });
}

// Одне оновлення від Telegram (з вебхука або getUpdates). Лише приватні чати з ботом.
export async function handleUpdate(env, u, origin, now = Date.now()) {
  const m = u && u.message;
  if (!m || typeof m.text !== 'string' || !m.from || !m.chat) return;
  if (m.chat.type && m.chat.type !== 'private') return;
  const text = m.text.trim();
  let hit;
  if ((hit = text.match(/^\/start login_([A-Za-z0-9_-]{8,64})$/))) return approveLogin(env, hit[1], m, now);
  if ((hit = text.match(/^\/start inv_([A-Za-z0-9_-]{8,64})$/))) return acceptInvite(env, hit[1], m, origin, now);
  const cmd = (text.match(/^\/(\w+)(?:@\w+)?(?:\s|$)/) || [])[1];
  if (!cmd) return;
  const id = String(m.from.id);
  if (!(await isAdmin(env, id))) {
    if (cmd === 'start') await tg(env, 'sendMessage', { chat_id: m.chat.id, text: 'Вітаю! Це службовий бот сайту andriy-vizoviy.com.ua. Вакансії й заявка на роботу — на сайті: https://andriy-vizoviy.com.ua' });
    return;
  }
  if (cmd === 'start') {
    await setMenuButton(env, m.chat.id, origin);
    return tg(env, 'sendMessage', {
      chat_id: m.chat.id,
      text: `Вітаю, ${fullName(m.from)}! Адмінка відкривається кнопкою «Адмін панель» ліворуч від поля введення.\nПосилання для входу в браузері на комп’ютері — команда /admin.`,
      reply_markup: { inline_keyboard: [[{ text: 'Відкрити адмін панель', web_app: { url: await appUrl(env, origin) } }]] },
    });
  }
  if (cmd === 'admin') {
    const url = await createLoginLink(env, id, fullName(m.from), origin, now);
    return tg(env, 'sendMessage', {
      chat_id: m.chat.id,
      text: `🔐 Одноразове посилання для входу в браузері (діє 5 хвилин):\n${url}`,
      link_preview_options: { is_disabled: true },
      reply_markup: { inline_keyboard: [[{ text: 'Увійти в браузері', url }]] },
    });
  }
}

// Вебхук і кнопки меню для всіх адмінів. Запускається з адмінки на основному домені, коли версія налаштувань змінилась.
export async function setupBot(env, origin) {
  const r = await tg(env, 'setWebhook', { url: `${origin}/api/tg/webhook`, secret_token: await webhookSecret(env), allowed_updates: ['message'] });
  if (!r || !r.ok) { console.error('tg_setup', r && r.description); return false; }
  await tg(env, 'setMyCommands', { commands: [{ command: 'start', description: 'Почати' }] });
  const extra = await env.DB.prepare('SELECT tg_id FROM admins').all();
  const ids = [...new Set([...admins(env), ...(extra.results || []).map((x) => x.tg_id)])];
  for (const id of ids) {
    await setMenuButton(env, id, origin);
    await tg(env, 'setMyCommands', { scope: { type: 'chat', chat_id: Number(id) }, commands: [{ command: 'start', description: 'Кнопка «Адмін панель»' }, { command: 'admin', description: 'Посилання для входу в браузері' }] });
  }
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('tg_setup', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(SETUP_VERSION + ' ' + origin).run();
  return true;
}

export async function needsSetup(env, origin) {
  const v = await env.DB.prepare("SELECT value FROM settings WHERE key = 'tg_setup'").first('value');
  return v !== SETUP_VERSION + ' ' + origin;
}

// Перевірка даних міні-застосунку Telegram (initData): підпис ключем бота, не старше доби.
export async function verifyInitData(env, initData, now = Date.now()) {
  if (!env.TG_BOT_TOKEN || typeof initData !== 'string' || !initData || initData.length > 4096) return null;
  const p = new URLSearchParams(initData);
  const hash = p.get('hash') || '';
  if (!/^[0-9a-f]{64}$/.test(hash)) return null;
  p.delete('hash');
  const dcs = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join('\n');
  const enc = new TextEncoder();
  const hmac = async (key, data) => {
    const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, typeof data === 'string' ? enc.encode(data) : data));
  };
  const secret = await hmac(enc.encode('WebAppData'), env.TG_BOT_TOKEN);
  const calc = [...(await hmac(secret, dcs))].map((b) => b.toString(16).padStart(2, '0')).join('');
  let diff = 0;
  for (let i = 0; i < 64; i++) diff |= calc.charCodeAt(i) ^ hash.charCodeAt(i);
  if (diff) return null;
  const at = Number(p.get('auth_date')) * 1000;
  if (!at || now - at > 24 * 3600e3 || at - now > 5 * 60e3) return null;
  let user;
  try { user = JSON.parse(p.get('user') || ''); } catch { return null; }
  if (!user || !user.id) return null;
  if (!(await isAdmin(env, user.id))) return null;
  return { id: String(user.id), name: fullName(user) };
}

export { isOwner };
