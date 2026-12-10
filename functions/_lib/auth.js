// Вхід в адмінку через Telegram-бота: сесії, адміни, секрети, похідні від токена бота.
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

export async function tg(env, method, payload) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    return await r.json().catch(() => ({}));
  } catch { return {}; }
}

// Адмін: власник (ADMIN_TG_IDS на Cloudflare) або доданий через запрошення.
export const isOwner = (env, id) => admins(env).includes(String(id));
export async function isAdmin(env, id) {
  if (!id) return false;
  if (isOwner(env, id)) return true;
  return !!(await env.DB.prepare('SELECT tg_id FROM admins WHERE tg_id = ?').bind(String(id)).first());
}

// Секрети, похідні від токена бота: нові змінні на Cloudflare не потрібні.
const derived = async (env, kind, n) => (env.TG_BOT_TOKEN ? (await sha256(kind + ':' + env.TG_BOT_TOKEN)).slice(0, n) : '');
export const webhookSecret = (env) => derived(env, 'wh', 40);
export const appKey = (env) => derived(env, 'app', 20);
export const deviceMark = (env) => derived(env, 'dev', 32);
export const DEVICE_COOKIE = 'av_dev';
const DEVICE_AGE = 365 * 24 * 3600;

// Нова сесія + мітка «свій пристрій» (з нею сторінка входу /admin видна; Lax — щоб працювала з посилань).
export async function createSession(env, id, name, now = Date.now()) {
  const token = randomToken(32);
  await env.DB.prepare('INSERT INTO sessions (token_hash, tg_id, name, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(await sha256(token), String(id), name || '', new Date(now).toISOString(), new Date(now + SESSION_AGE * 1000).toISOString()).run();
  return [cookie(SESSION_COOKIE, token, SESSION_AGE), `${DEVICE_COOKIE}=${await deviceMark(env)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DEVICE_AGE}`];
}

// Без вебхука (до першого налаштування бота) сервер сам забирає оновлення через getUpdates.
export async function pollTelegram(env, origin, now = Date.now()) {
  const offset = Number(await env.DB.prepare("SELECT value FROM settings WHERE key = 'tg_offset'").first('value')) || 0;
  let data;
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/getUpdates?offset=${offset}&timeout=0&allowed_updates=%5B%22message%22%5D`);
    data = await r.json();
  } catch { return; }
  if (!data || !data.ok || !Array.isArray(data.result) || !data.result.length) return;
  const { handleUpdate } = await import('./bot.js');
  let last = offset - 1;
  for (const u of data.result) {
    last = Math.max(last, u.update_id);
    await handleUpdate(env, u, origin, now);
  }
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('tg_offset', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(last + 1)).run();
}

// Стан запиту на вхід для цього браузера. При успіху створює сесію.
export async function checkLogin(env, request, code, now = Date.now()) {
  await pollTelegram(env, new URL(request.url).origin, now);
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
  const set = await createSession(env, req.tg_id, req.name, now);
  return { status: 'ok', http: 200, name: req.name, setCookie: [...set, cookie(LOGIN_COOKIE, '', 0)] };
}

export async function sessionUser(env, request, now = Date.now()) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const hash = await sha256(token);
  const row = await env.DB.prepare('SELECT * FROM sessions WHERE token_hash = ? AND expires_at > ?').bind(hash, new Date(now).toISOString()).first();
  if (!row) return null;
  // Адміна могли видалити — тоді сесія більше не діє.
  if (!(await isAdmin(env, row.tg_id))) return null;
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
