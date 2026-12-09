// Вхід в адмінку через Telegram-бота без вебхука: сервер сам читає getUpdates.
import { getCookie, cookie } from './http.js';

export const SESSION_COOKIE = 'av_s';
export const LOGIN_COOKIE = 'av_login';
export const SESSION_AGE = 30 * 24 * 3600;
const LOGIN_TTL_MS = 5 * 60 * 1000;
const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const randomToken = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
export async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const admins = (env) => String(env.ADMIN_TG_IDS || '').split(',').map((x) => x.trim()).filter(Boolean);
const botName = (env) => env.TG_BOT_USERNAME || 'andriy_vizoviy_bot';

export async function startLogin(env, ip, now = Date.now()) {
  const since = new Date(now - LOGIN_WINDOW_MS).toISOString();
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_requests WHERE ip = ? AND created_at > ?').bind(ip, since).first('n');
  if (n >= LOGIN_LIMIT) return null;
  await env.DB.prepare('DELETE FROM login_requests WHERE created_at < ?').bind(new Date(now - 24 * 3600 * 1000).toISOString()).run();
  const code = randomToken(18);
  const browser = randomToken(24);
  await env.DB.prepare('INSERT INTO login_requests (code, browser_hash, ip, created_at) VALUES (?, ?, ?, ?)')
    .bind(code, await sha256(browser), ip, new Date(now).toISOString()).run();
  return { code, browser, url: `https://t.me/${botName(env)}?start=login_${code}` };
}

async function tg(env, method, payload) {
  const r = await fetch(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  return r.json().catch(() => ({}));
}

// Забирає нові повідомлення бота й підтверджує запити на вхід від дозволених Telegram ID.
export async function pollTelegram(env, now = Date.now()) {
  const offset = Number(await env.DB.prepare("SELECT value FROM settings WHERE key = 'tg_offset'").first('value')) || 0;
  let data;
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/getUpdates?offset=${offset}&timeout=0&allowed_updates=%5B%22message%22%5D`);
    data = await r.json();
  } catch { return; }
  if (!data || !data.ok || !Array.isArray(data.result) || !data.result.length) return;
  const ok = admins(env);
  let last = offset - 1;
  for (const u of data.result) {
    last = Math.max(last, u.update_id);
    const m = u.message;
    const hit = m && typeof m.text === 'string' && m.text.match(/^\/start login_([A-Za-z0-9_-]{8,64})$/);
    if (!hit || !m.from) continue;
    const req = await env.DB.prepare('SELECT * FROM login_requests WHERE code = ?').bind(hit[1]).first();
    if (!req) { await tg(env, 'sendMessage', { chat_id: m.chat.id, text: '⏱ Посилання для входу застаріло. Відкрийте адмінку й натисніть «Увійти» ще раз.' }); continue; }
    const id = String(m.from.id);
    if (ok.includes(id)) {
      const name = [m.from.first_name, m.from.last_name].filter(Boolean).join(' ');
      await env.DB.prepare('UPDATE login_requests SET tg_id = ?, name = ?, approved_at = ? WHERE code = ?').bind(id, name, new Date(now).toISOString(), hit[1]).run();
      await tg(env, 'sendMessage', { chat_id: m.chat.id, text: '✅ Вхід підтверджено. Поверніться до браузера з адмінкою.' });
    } else {
      await env.DB.prepare("UPDATE login_requests SET tg_id = ?, approved_at = 'denied' WHERE code = ?").bind(id, hit[1]).run();
      await tg(env, 'sendMessage', { chat_id: m.chat.id, text: '⛔ Немає доступу до адмінки.' });
    }
  }
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('tg_offset', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(last + 1)).run();
}

// Стан запиту на вхід для цього браузера. При успіху створює сесію.
export async function checkLogin(env, request, code, now = Date.now()) {
  await pollTelegram(env, now);
  const req = code ? await env.DB.prepare('SELECT * FROM login_requests WHERE code = ?').bind(code).first() : null;
  if (!req) return { status: 'expired', http: 404 };
  const browser = getCookie(request, LOGIN_COOKIE);
  if (!browser || (await sha256(browser)) !== req.browser_hash) return { status: 'forbidden', http: 403 };
  if (now - Date.parse(req.created_at) > LOGIN_TTL_MS) {
    await env.DB.prepare('DELETE FROM login_requests WHERE code = ?').bind(code).run();
    return { status: 'expired', http: 200 };
  }
  if (req.approved_at === 'denied') return { status: 'denied', http: 200 };
  if (!req.approved_at) return { status: 'pending', http: 200 };
  await env.DB.prepare('DELETE FROM login_requests WHERE code = ?').bind(code).run();
  const token = randomToken(32);
  await env.DB.prepare('INSERT INTO sessions (token_hash, tg_id, name, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(await sha256(token), req.tg_id, req.name, new Date(now).toISOString(), new Date(now + SESSION_AGE * 1000).toISOString()).run();
  return { status: 'ok', http: 200, name: req.name, setCookie: [cookie(SESSION_COOKIE, token, SESSION_AGE), cookie(LOGIN_COOKIE, '', 0)] };
}

export async function sessionUser(env, request, now = Date.now()) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const hash = await sha256(token);
  const row = await env.DB.prepare('SELECT * FROM sessions WHERE token_hash = ? AND expires_at > ?').bind(hash, new Date(now).toISOString()).first();
  if (!row) return null;
  // Telegram ID могли прибрати зі списку доступу — тоді сесія більше не діє.
  if (!admins(env).includes(row.tg_id)) return null;
  return { tg_id: row.tg_id, name: row.name, token_hash: hash };
}

export async function logout(env, request, all) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return;
  const hash = await sha256(token);
  if (all) {
    const row = await env.DB.prepare('SELECT tg_id FROM sessions WHERE token_hash = ?').bind(hash).first();
    if (row) await env.DB.prepare('DELETE FROM sessions WHERE tg_id = ?').bind(row.tg_id).run();
  } else {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(hash).run();
  }
}
