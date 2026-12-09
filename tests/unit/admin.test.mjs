// Критерії 3, 4, 7, 8: вхід через Telegram-бота, захист API, фото, переклад, CRUD через API.
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { makeD1, makeKV } from './d1shim.mjs';
import { sampleInput } from './fixtures.mjs';
import * as start from '../../functions/api/admin/login/start.js';
import * as check from '../../functions/api/admin/login/check.js';
import * as logout from '../../functions/api/admin/logout.js';
import * as me from '../../functions/api/admin/me.js';
import * as guard from '../../functions/api/admin/_middleware.js';
import * as list from '../../functions/api/admin/vacancies/index.js';
import * as one from '../../functions/api/admin/vacancies/[id].js';
import * as action from '../../functions/api/admin/vacancy-action.js';
import * as upload from '../../functions/api/admin/upload.js';
import * as translate from '../../functions/api/admin/translate.js';
import * as img from '../../functions/img/v/[key].js';

const ORIGIN = 'https://site.test';
let env, updates, sent, deeplCalls;

beforeEach(() => {
  env = { DB: makeD1(), PHOTOS: makeKV(), TG_BOT_TOKEN: '1:T', ADMIN_TG_IDS: '111, 222', DEEPL_KEY: 'k:fx' };
  updates = []; sent = []; deeplCalls = [];
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const u = String(url);
    if (u.includes('/getUpdates')) {
      const off = Number(new URL(u).searchParams.get('offset') || 0);
      return Response.json({ ok: true, result: updates.filter((x) => x.update_id >= off) });
    }
    if (u.includes('/sendMessage')) { sent.push(JSON.parse(init.body)); return Response.json({ ok: true }); }
    if (u.includes('deepl.com')) {
      const b = JSON.parse(init.body); deeplCalls.push(b);
      return Response.json({ translations: b.text.map((t) => ({ text: `RU:${t}` })) });
    }
    throw new Error('unexpected fetch ' + u);
  }));
});
afterEach(() => vi.unstubAllGlobals());

function req(path, { method = 'GET', body, cookie = '', origin = ORIGIN, ip = '1.1.1.1', type = 'application/json', raw } = {}) {
  const headers = { 'CF-Connecting-IP': ip };
  if (cookie) headers.Cookie = cookie;
  if (origin && method !== 'GET') headers.Origin = origin;
  if (body !== undefined || raw !== undefined) headers['Content-Type'] = type;
  return new Request(ORIGIN + path, { method, headers, body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined });
}
const ctx = (request, extra = {}) => ({ request, env, params: {}, data: {}, next: async () => new Response('next'), ...extra });
const cookieOf = (res, name) => {
  const c = (res.headers.get('Set-Cookie') || '').split(/,(?=\s*\w+=)/).find((x) => x.trim().startsWith(name + '='));
  return c ? c.trim() : '';
};
const pair = (setCookie) => setCookie.split(';')[0];

async function login(tgId = 111, ip = '1.1.1.1') {
  const r1 = await start.onRequestPost(ctx(req('/api/admin/login/start', { method: 'POST', body: {}, ip })));
  const { code, url } = await r1.json();
  const browser = pair(cookieOf(r1, 'av_login'));
  updates.push({ update_id: updates.length + 100, message: { text: `/start login_${code}`, from: { id: tgId, first_name: 'Андрій' }, chat: { id: tgId } } });
  const r2 = await check.onRequestGet(ctx(req(`/api/admin/login/check?code=${code}`, { cookie: browser })));
  return { r1, r2, code, url, browser, body: await r2.json(), session: pair(cookieOf(r2, 'av_s')) };
}

describe('3. вхід через Telegram-бота', () => {
  test('повний потік: посилання на бота → «Старт» → сесія 30 днів у захищеній cookie', async () => {
    const { r1, url, body, r2, session } = await login();
    expect(r1.status).toBe(200);
    expect(url).toMatch(/^https:\/\/t\.me\/andriy_vizoviy_bot\?start=login_[A-Za-z0-9_-]{16,}$/);
    expect(cookieOf(r1, 'av_login')).toMatch(/HttpOnly/);
    expect(body.status).toBe('ok');
    const sc = cookieOf(r2, 'av_s');
    for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Max-Age=2592000', 'Path=/']) expect(sc).toContain(part);
    expect(sent.some((m) => m.chat_id === 111 && m.text.includes('Вхід підтверджено'))).toBe(true);
    const r3 = await me.onRequestGet(ctx(req('/api/admin/me', { cookie: session }), { data: { user: { tg_id: '111', name: 'Андрій' } } }));
    expect((await r3.json()).name).toBe('Андрій');
  });
  test('у базі лише хеш токена сесії', async () => {
    const { session } = await login();
    const token = session.split('=')[1];
    const row = await env.DB.prepare('SELECT token_hash FROM sessions').first();
    expect(row.token_hash).not.toBe(token);
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/);
  });
  test('поки не натиснули «Старт» → pending', async () => {
    const r1 = await start.onRequestPost(ctx(req('/api/admin/login/start', { method: 'POST', body: {} })));
    const { code } = await r1.json();
    const r2 = await check.onRequestGet(ctx(req(`/api/admin/login/check?code=${code}`, { cookie: pair(cookieOf(r1, 'av_login')) })));
    expect((await r2.json()).status).toBe('pending');
    expect(cookieOf(r2, 'av_s')).toBe('');
  });
  test('чужий Telegram ID → denied, бот каже «Немає доступу», сесії немає', async () => {
    const { body, session } = await login(999);
    expect(body.status).toBe('denied');
    expect(session).toBe('');
    expect(sent.some((m) => m.chat_id === 999 && m.text.includes('Немає доступу'))).toBe(true);
  });
  test('код без cookie того самого браузера не дає сесії', async () => {
    const r1 = await start.onRequestPost(ctx(req('/api/admin/login/start', { method: 'POST', body: {} })));
    const { code } = await r1.json();
    updates.push({ update_id: 500, message: { text: `/start login_${code}`, from: { id: 111 }, chat: { id: 111 } } });
    const r2 = await check.onRequestGet(ctx(req(`/api/admin/login/check?code=${code}`, { cookie: 'av_login=chuzhyi' })));
    expect(cookieOf(r2, 'av_s')).toBe('');
    expect(r2.status).toBe(403);
  });
  test('код старший за 5 хв → expired', async () => {
    const r1 = await start.onRequestPost(ctx(req('/api/admin/login/start', { method: 'POST', body: {} })));
    const { code } = await r1.json();
    await env.DB.prepare('UPDATE login_requests SET created_at = ?').bind(new Date(Date.now() - 6 * 60000).toISOString()).run();
    const r2 = await check.onRequestGet(ctx(req(`/api/admin/login/check?code=${code}`, { cookie: pair(cookieOf(r1, 'av_login')) })));
    expect((await r2.json()).status).toBe('expired');
  });
  test('ліміт: 11-й запит на вхід з однієї IP за 10 хв → 429', async () => {
    for (let n = 0; n < 10; n++) expect((await start.onRequestPost(ctx(req('/api/admin/login/start', { method: 'POST', body: {}, ip: '9.9.9.9' })))).status).toBe(200);
    expect((await start.onRequestPost(ctx(req('/api/admin/login/start', { method: 'POST', body: {}, ip: '9.9.9.9' })))).status).toBe(429);
  });
  test('оновлення Telegram не обробляються двічі (offset)', async () => {
    await login();
    const calls = fetch.mock.calls.filter(([u]) => String(u).includes('getUpdates'));
    await check.onRequestGet(ctx(req('/api/admin/login/check?code=x', { cookie: 'av_login=x' })));
    const last = fetch.mock.calls.filter(([u]) => String(u).includes('getUpdates')).at(-1)[0];
    expect(Number(new URL(String(last)).searchParams.get('offset'))).toBeGreaterThan(100);
    expect(calls.length).toBeGreaterThan(0);
  });
  test('вийти: сесія більше не діє; вийти всюди — усі сесії цього ID', async () => {
    const a = await login(); const b = await login();
    const g = async (cookie) => (await guard.onRequest(ctx(req('/api/admin/me', { cookie })))).status;
    expect(await g(a.session)).toBe(200);
    await logout.onRequestPost(ctx(req('/api/admin/logout', { method: 'POST', body: {}, cookie: a.session }), { data: { user: { tg_id: '111' } } }));
    expect(await g(a.session)).toBe(401);
    expect(await g(b.session)).toBe(200);
    const c = await login();
    await logout.onRequestPost(ctx(req('/api/admin/logout', { method: 'POST', body: { all: true }, cookie: c.session }), { data: { user: { tg_id: '111' } } }));
    expect(await g(b.session)).toBe(401);
    expect(await g(c.session)).toBe(401);
  });
});

describe('4. захист API адмінки', () => {
  test('без сесії → 401; вхід доступний без сесії', async () => {
    expect((await guard.onRequest(ctx(req('/api/admin/vacancies')))).status).toBe(401);
    expect((await guard.onRequest(ctx(req('/api/admin/login/start', { method: 'POST', body: {} })))).status).toBe(200);
  });
  test('зміна даних з чужого Origin → 403; без Origin → 403', async () => {
    const { session } = await login();
    expect((await guard.onRequest(ctx(req('/api/admin/vacancies', { method: 'POST', body: {}, cookie: session, origin: 'https://evil.example' })))).status).toBe(403);
    expect((await guard.onRequest(ctx(req('/api/admin/vacancies', { method: 'POST', body: {}, cookie: session, origin: '' })))).status).toBe(403);
    expect((await guard.onRequest(ctx(req('/api/admin/vacancies', { method: 'POST', body: {}, cookie: session })))).status).toBe(200);
  });
  test('прострочена сесія → 401', async () => {
    const { session } = await login();
    await env.DB.prepare('UPDATE sessions SET expires_at = ?').bind('2000-01-01T00:00:00.000Z').run();
    expect((await guard.onRequest(ctx(req('/api/admin/me', { cookie: session })))).status).toBe(401);
  });
});

describe('API вакансій (адмінка)', () => {
  const user = { data: { user: { tg_id: '111', name: 'Андрій' } } };
  test('створення: помилки біля полів → 400; правильні дані → 201', async () => {
    const bad = await list.onRequestPost(ctx(req('/api/admin/vacancies', { method: 'POST', body: { uk: {} } }), user));
    expect(bad.status).toBe(400);
    expect((await bad.json()).errors.title).toBeTruthy();
    const ok = await list.onRequestPost(ctx(req('/api/admin/vacancies', { method: 'POST', body: sampleInput() }), user));
    expect(ok.status).toBe(201);
    const { id } = await ok.json();
    const g = await one.onRequestGet(ctx(req(`/api/admin/vacancies/${id}`), { ...user, params: { id: String(id) } }));
    expect((await g.json()).partner).toBe('ТОВ Партнер-Секрет');
  });
  test('список із фільтром і пошуком; редагування; статус; копія; видалення', async () => {
    const id = (await (await list.onRequestPost(ctx(req('/api/admin/vacancies', { method: 'POST', body: sampleInput() }), user))).json()).id;
    const p = { ...user, params: { id: String(id) } };
    const upd = sampleInput(); upd.uk.title = 'Нова назва';
    expect((await one.onRequestPut(ctx(req(`/api/admin/vacancies/${id}`, { method: 'PUT', body: upd }), p))).status).toBe(200);
    expect((await action.onRequestPost(ctx(req('/api/admin/vacancy-action', { method: 'POST', body: { id, action: 'status', status: 'hidden' } }), user))).status).toBe(200);
    const l1 = await (await list.onRequestGet(ctx(req('/api/admin/vacancies?status=hidden&q=нова'), user))).json();
    expect(l1.items.map((x) => x.uk.title)).toEqual(['Нова назва']);
    const cp = await (await action.onRequestPost(ctx(req('/api/admin/vacancy-action', { method: 'POST', body: { id, action: 'copy' } }), user))).json();
    expect(cp.id).not.toBe(id);
    expect((await one.onRequestDelete(ctx(req(`/api/admin/vacancies/${id}`, { method: 'DELETE' }), p))).status).toBe(200);
    expect((await one.onRequestGet(ctx(req(`/api/admin/vacancies/${id}`), p))).status).toBe(404);
  });
});

describe('7. фото', () => {
  const user = { data: { user: { tg_id: '111' } } };
  const bytes = (n) => new Uint8Array(n).fill(7);
  test('webp ≤ 2 МБ → збережено в KV, віддається з довгим кешем', async () => {
    const r = await upload.onRequestPost(ctx(req('/api/admin/upload', { method: 'POST', raw: bytes(1000), type: 'image/webp' }), user));
    expect(r.status).toBe(201);
    const { key } = await r.json();
    expect(key).toMatch(/^v\/[a-z0-9-]+\.webp$/);
    const g = await img.onRequestGet(ctx(req('/img/' + key), { params: { key: key.slice(2) } }));
    expect(g.status).toBe(200);
    expect(g.headers.get('Content-Type')).toBe('image/webp');
    expect(g.headers.get('Cache-Control')).toContain('immutable');
    expect((await g.arrayBuffer()).byteLength).toBe(1000);
  });
  test('не картинка → 415; більше 2 МБ → 413; неіснуюче фото → 404', async () => {
    expect((await upload.onRequestPost(ctx(req('/api/admin/upload', { method: 'POST', raw: '<html>', type: 'text/html' }), user))).status).toBe(415);
    expect((await upload.onRequestPost(ctx(req('/api/admin/upload', { method: 'POST', raw: bytes(2 * 1024 * 1024 + 1), type: 'image/jpeg' }), user))).status).toBe(413);
    expect((await img.onRequestGet(ctx(req('/img/v/nema.webp'), { params: { key: 'nema.webp' } }))).status).toBe(404);
  });
});

describe('8. переклад UA → RU', () => {
  const user = { data: { user: { tg_id: '111' } } };
  test('перекладає текстові поля, списки й підписи ставок; числа не чіпає', async () => {
    const inp = sampleInput();
    const r = await translate.onRequestPost(ctx(req('/api/admin/translate', { method: 'POST', body: { uk: inp.uk, rates: inp.common.rates } }), user));
    expect(r.status).toBe(200);
    const out = await r.json();
    expect(out.ru.title).toBe('RU:Склад HERMES');
    expect(out.ru.duties).toEqual(['RU:Робота зі сканером', 'RU:Маркування та пакування']);
    expect(out.rates).toEqual(['RU:Після 26 років', 'RU:Студенти до 26 років']);
    expect(deeplCalls[0]).toMatchObject({ source_lang: 'UK', target_lang: 'RU' });
    expect(deeplCalls[0].text).not.toContain('');
  });
  test('без ключа DeepL → 501 з поясненням', async () => {
    delete env.DEEPL_KEY;
    const r = await translate.onRequestPost(ctx(req('/api/admin/translate', { method: 'POST', body: { uk: { title: 'x' } } }), user));
    expect(r.status).toBe(501);
    expect((await r.json()).error).toBe('no_key');
  });
});

import * as devLogin from '../../functions/api/admin/login/dev.js';
describe('тестовий вхід для автотестів (лише localhost + змінна E2E_LOGIN_TOKEN)', () => {
  const call = (host, body, e) => devLogin.onRequestPost({ request: new Request(`http://${host}/api/admin/login/dev`, { method: 'POST', body: JSON.stringify(body) }), env: e, data: {} });
  test('на справжньому сайті не існує: без змінної → 404, чужий хост → 404, невірний токен → 404', async () => {
    expect((await call('localhost:8790', { token: 'e2e' }, env)).status).toBe(404);
    expect((await call('andriy-vizoviy.com.ua', { token: 'e2e' }, { ...env, E2E_LOGIN_TOKEN: 'e2e' })).status).toBe(404);
    expect((await call('redesign.andriy-vizoviy.pages.dev', { token: 'e2e' }, { ...env, E2E_LOGIN_TOKEN: 'e2e' })).status).toBe(404);
    expect((await call('localhost:8790', { token: 'bad' }, { ...env, E2E_LOGIN_TOKEN: 'e2e' })).status).toBe(404);
  });
  test('localhost + правильний токен → сесія першого адміна', async () => {
    const r = await call('localhost:8790', { token: 'e2e' }, { ...env, E2E_LOGIN_TOKEN: 'e2e' });
    expect(r.status).toBe(200);
    expect(r.headers.get('Set-Cookie')).toContain('av_s=');
  });
});
