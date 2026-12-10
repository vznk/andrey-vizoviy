// SPEC «Адмінка: вхід кнопкою з бота, адміни, заявки» (2026-12-10), критерії 1–6.
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { makeD1 } from './d1shim.mjs';
import * as webhook from '../../functions/api/tg/webhook.js';
import * as tgLogin from '../../functions/api/admin/login/tg.js';
import * as linkUse from '../../functions/api/admin/login/link.js';
import * as linkNew from '../../functions/api/admin/login-link.js';
import * as admins from '../../functions/api/admin/admins/index.js';
import * as adminOne from '../../functions/api/admin/admins/[id].js';
import * as leads from '../../functions/api/admin/leads/index.js';
import * as leadOne from '../../functions/api/admin/leads/[id].js';
import * as leadCsv from '../../functions/api/admin/leads/export.js';
import * as lead from '../../functions/api/lead.js';
import * as guard from '../../functions/api/admin/_middleware.js';
import * as gate from '../../functions/admin/_middleware.js';
import * as start from '../../functions/api/admin/login/start.js';
import * as check from '../../functions/api/admin/login/check.js';
import { sha256 } from '../../functions/_lib/auth.js';

const ORIGIN = 'https://site.test';
const TOKEN = '1:T';
let env, sent;

beforeEach(() => {
  env = { DB: makeD1(), TG_BOT_TOKEN: TOKEN, TG_CHAT_ID: '-100', ADMIN_TG_IDS: '111' };
  sent = [];
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    const u = String(url);
    if (u.includes('api.telegram.org')) {
      const method = u.split('/').pop().split('?')[0];
      if (method === 'getUpdates') return Response.json({ ok: true, result: [] });
      sent.push({ method, ...(init.body ? JSON.parse(init.body) : {}) });
      return Response.json({ ok: true, result: true });
    }
    throw new Error('unexpected fetch ' + u);
  }));
});
afterEach(() => vi.unstubAllGlobals());

function req(path, { method = 'GET', body, cookie = '', headers = {} } = {}) {
  const h = { 'CF-Connecting-IP': '1.1.1.1', ...headers };
  if (cookie) h.Cookie = cookie;
  if (method !== 'GET') h.Origin = h.Origin || ORIGIN;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  return new Request(ORIGIN + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
}
const ctx = (request, extra = {}) => ({ request, env, params: {}, data: {}, next: async () => new Response('next'), ...extra });
const cookies = (res) => (res.headers.get('Set-Cookie') || '').split(/,(?=\s*\w+=)/).map((x) => x.trim()).filter(Boolean);
const pair = (res, name) => (cookies(res).find((c) => c.startsWith(name + '=')) || '').split(';')[0];
const secret = async () => (await sha256('wh:' + TOKEN)).slice(0, 40);
const deviceMark = async () => (await sha256('dev:' + TOKEN)).slice(0, 32);
const appKey = async () => (await sha256('app:' + TOKEN)).slice(0, 20);

async function hook(update, sec) {
  const s = sec === undefined ? await secret() : sec;
  return webhook.onRequestPost(ctx(new Request(ORIGIN + '/api/tg/webhook', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(s ? { 'X-Telegram-Bot-Api-Secret-Token': s } : {}) }, body: JSON.stringify(update),
  })));
}
let uid = 1;
const msg = (text, from = 111, first = 'Андрій') => ({ update_id: uid++, message: { message_id: uid, text, from: { id: from, first_name: first }, chat: { id: from, type: 'private' } } });

// Сесія адміна з таблиці sessions (як після будь-якого входу).
async function sessionFor(id = '111', name = 'Андрій') {
  const token = 'tok' + id + Math.random();
  await env.DB.prepare('INSERT INTO sessions (token_hash, tg_id, name, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(await sha256(token), id, name, new Date().toISOString(), new Date(Date.now() + 864e5).toISOString()).run();
  return 'av_s=' + token;
}
// Виклик адмін-функції через захист /api/admin/*, як на Cloudflare.
async function admin(mod, method, path, { cookie, body, params = {} } = {}) {
  const r = req(path, { method, body, cookie });
  const c = ctx(r, { params });
  const handler = mod['onRequest' + method[0] + method.slice(1).toLowerCase()];
  c.next = () => handler(c);
  return guard.onRequest(c);
}

function initData(user, { authDate = Math.floor(Date.now() / 1000), token = TOKEN } = {}) {
  const p = { auth_date: String(authDate), query_id: 'AAE', user: JSON.stringify(user) };
  const dcs = Object.keys(p).sort().map((k) => `${k}=${p[k]}`).join('\n');
  const key = createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = createHmac('sha256', key).update(dcs).digest('hex');
  return new URLSearchParams({ ...p, hash }).toString();
}

describe('1. webhook бота', () => {
  test('без секретного заголовка або з чужим — 403', async () => {
    expect((await hook(msg('/start'), '')).status).toBe(403);
    expect((await hook(msg('/start'), 'wrong')).status).toBe(403);
    expect((await hook(msg('/start'))).status).toBe(200);
  });

  test('«/start login_код» від адміна підтверджує вхід у браузері; від не-адміна — «Немає доступу»', async () => {
    const r1 = await start.onRequestPost(ctx(req('/api/admin/login/start', { method: 'POST', body: {} })));
    const { code } = await r1.json();
    const browser = pair(r1, 'av_login');
    await hook(msg(`/start login_${code}`));
    const r2 = await check.onRequestGet(ctx(req(`/api/admin/login/check?code=${code}`, { cookie: browser })));
    expect((await r2.json()).status).toBe('ok');
    expect(pair(r2, 'av_s')).toMatch(/^av_s=.+/);
    expect(pair(r2, 'av_dev')).toBe('av_dev=' + (await deviceMark()));

    const r3 = await start.onRequestPost(ctx(req('/api/admin/login/start', { method: 'POST', body: {} })));
    const c3 = (await r3.json()).code;
    await hook(msg(`/start login_${c3}`, 999));
    expect(sent.at(-1).text).toContain('Немає доступу');
  });

  test('/start від адміна: кнопка «Адмін панель» у меню чату й повідомлення; від чужого — без кнопки', async () => {
    await hook(msg('/start'));
    const menu = sent.find((s) => s.method === 'setChatMenuButton');
    expect(menu.chat_id).toBe(111);
    expect(menu.menu_button.type).toBe('web_app');
    expect(menu.menu_button.text).toBe('Адмін панель');
    expect(menu.menu_button.web_app.url).toBe(`${ORIGIN}/admin/?app=${await appKey()}`);
    sent = [];
    await hook(msg('/start', 999));
    expect(sent.find((s) => s.method === 'setChatMenuButton')).toBeUndefined();
    expect(JSON.stringify(sent)).not.toContain('/admin');
  });

  test('/admin від адміна — одноразове посилання для браузера', async () => {
    await hook(msg('/admin'));
    const m = sent.find((s) => s.method === 'sendMessage');
    expect(JSON.stringify(m)).toMatch(/\/api\/admin\/login\/link\?c=[A-Za-z0-9_-]{20,}/);
  });
});

describe('2. вхід у міні-застосунку Telegram (initData)', () => {
  test('правильний initData адміна → сесія і мітка пристрою', async () => {
    const r = await tgLogin.onRequestPost(ctx(req('/api/admin/login/tg', { method: 'POST', body: { initData: initData({ id: 111, first_name: 'Андрій' }) } })));
    expect(r.status).toBe(200);
    expect(pair(r, 'av_s')).toMatch(/^av_s=.+/);
    expect(pair(r, 'av_dev')).toBeTruthy();
  });
  test('підроблений підпис, старий (25 год) або не-адмін → 403, без сесії', async () => {
    const bad = [
      initData({ id: 111 }, { token: '2:X' }),
      initData({ id: 111 }, { authDate: Math.floor(Date.now() / 1000) - 25 * 3600 }),
      initData({ id: 999 }),
      initData({ id: 111 }).replace(/hash=[0-9a-f]+/, 'hash=' + '0'.repeat(64)),
      '',
    ];
    for (const d of bad) {
      const r = await tgLogin.onRequestPost(ctx(req('/api/admin/login/tg', { method: 'POST', body: { initData: d } })));
      expect(r.status).toBe(403);
      expect(pair(r, 'av_s')).toBe('');
    }
  });
});

describe('3. одноразове посилання на вхід', () => {
  test('з адмінки → посилання; перший перехід — сесія і перехід в адмінку; повторно — 404', async () => {
    const cookie = await sessionFor();
    const r = await admin(linkNew, 'POST', '/api/admin/login-link', { cookie, body: {} });
    const { url } = await r.json();
    expect(url).toMatch(new RegExp(`^${ORIGIN}/api/admin/login/link\\?c=`));
    const path = url.slice(ORIGIN.length);
    const r1 = await linkUse.onRequestGet(ctx(req(path)));
    expect(r1.status).toBe(302);
    expect(r1.headers.get('Location')).toBe('/admin/');
    expect(pair(r1, 'av_s')).toMatch(/^av_s=.+/);
    const r2 = await linkUse.onRequestGet(ctx(req(path)));
    expect(r2.status).toBe(404);
  });
  test('через 5 хвилин — 404', async () => {
    await hook(msg('/admin'));
    const path = JSON.stringify(sent).match(/\/api\/admin\/login\/link\?c=[A-Za-z0-9_-]+/)[0];
    await env.DB.prepare('UPDATE login_links SET created_at = ?').bind(new Date(Date.now() - 6 * 60e3).toISOString()).run();
    expect((await linkUse.onRequestGet(ctx(req(path)))).status).toBe(404);
  });
});

describe('4. /admin стороннім не видно', () => {
  const page = async (path, cookie) => gate.onRequest(ctx(req(path, { cookie })));
  test('без сесії й мітки → 404; з міткою, сесією або ключем застосунку → сторінка', async () => {
    for (const p of ['/admin/', '/admin', '/admin/index.html', '/admin/admin.js']) expect((await page(p)).status).toBe(404);
    expect((await page('/admin/', 'av_dev=wrong')).status).toBe(404);
    expect((await page('/admin/?app=wrong')).status).toBe(404);
    expect(await (await page('/admin/', 'av_dev=' + (await deviceMark()))).text()).toBe('next');
    expect(await (await page('/admin/', await sessionFor())).text()).toBe('next');
    const viaApp = await page('/admin/?app=' + (await appKey()));
    expect(await viaApp.text()).toBe('next');
    expect(pair(viaApp, 'av_dev')).toBe('av_dev=' + (await deviceMark()));
  });
});

describe('5. адміни й запрошення', () => {
  test('запрошення → «/start inv_код» → новий адмін; повторно — відмова; адмін бачить список', async () => {
    const cookie = await sessionFor();
    const r = await admin(admins, 'POST', '/api/admin/admins', { cookie, body: {} });
    expect(r.status).toBe(201);
    const { url } = await r.json();
    const code = url.match(/^https:\/\/t\.me\/[\w]+\?start=(inv_[A-Za-z0-9_-]+)$/)[1];
    await hook(msg(`/start ${code}`, 222, 'Оля'));
    expect(sent.some((s) => s.method === 'setChatMenuButton' && s.chat_id === 222)).toBe(true);
    expect(sent.some((s) => s.method === 'sendMessage' && s.chat_id === 111 && /Оля/.test(s.text))).toBe(true);
    const list = await (await admin(admins, 'GET', '/api/admin/admins', { cookie })).json();
    const ids = list.items.map((a) => a.tg_id);
    expect(ids).toEqual(expect.arrayContaining(['111', '222']));
    expect(list.items.find((a) => a.tg_id === '111').owner).toBe(true);
    expect(list.items.find((a) => a.tg_id === '222').name).toBe('Оля');
    // Новий адмін заходить у міні-застосунку.
    const r2 = await tgLogin.onRequestPost(ctx(req('/api/admin/login/tg', { method: 'POST', body: { initData: initData({ id: 222, first_name: 'Оля' }) } })));
    expect(r2.status).toBe(200);
    // Те саме запрошення вдруге не діє.
    sent = [];
    await hook(msg(`/start ${code}`, 333));
    expect(sent.at(-1).text).toMatch(/недійсне|застаріло/i);
    expect((await admin(admins, 'GET', '/api/admin/admins', { cookie }).then((x) => x.json())).items.map((a) => a.tg_id)).not.toContain('333');
  });
  test('прострочене (25 год) запрошення не діє', async () => {
    const cookie = await sessionFor();
    const { url } = await (await admin(admins, 'POST', '/api/admin/admins', { cookie, body: {} })).json();
    await env.DB.prepare('UPDATE invites SET created_at = ?').bind(new Date(Date.now() - 25 * 3600e3).toISOString()).run();
    await hook(msg('/start ' + url.split('start=')[1], 444));
    expect((await admin(admins, 'GET', '/api/admin/admins', { cookie }).then((x) => x.json())).items.map((a) => a.tg_id)).not.toContain('444');
  });
  test('видалення адміна закриває його сесії; власника і себе видалити не можна', async () => {
    const cookie = await sessionFor();
    await env.DB.prepare("INSERT INTO admins (tg_id, name, added_by, created_at) VALUES ('222', 'Оля', '111', ?)").bind(new Date().toISOString()).run();
    const olya = await sessionFor('222', 'Оля');
    expect((await admin(admins, 'GET', '/api/admin/admins', { cookie: olya })).status).toBe(200);
    expect((await admin(adminOne, 'DELETE', '/api/admin/admins/111', { cookie: olya, params: { id: '111' } })).status).toBe(400);
    expect((await admin(adminOne, 'DELETE', '/api/admin/admins/222', { cookie: olya, params: { id: '222' } })).status).toBe(400);
    expect((await admin(adminOne, 'DELETE', '/api/admin/admins/222', { cookie, params: { id: '222' } })).status).toBe(200);
    expect((await admin(admins, 'GET', '/api/admin/admins', { cookie: olya })).status).toBe(401);
    expect(sent.some((s) => s.method === 'setChatMenuButton' && s.chat_id === 222 && s.menu_button.type === 'default')).toBe(true);
  });
});

describe('6. заявки в адмінці', () => {
  const send = (b) => lead.onRequestPost(ctx(req('/api/lead', { method: 'POST', body: { name: 'Тарас', phone: '+380 67 123 45 67', contact: 'viber', interest: 'work', lang: 'uk', page: '/', form: 'hero', source: 'google', ...b } })));
  test('/api/lead зберігає заявку і, як і раніше, надсилає в Telegram', async () => {
    expect((await send({})).status).toBe(200);
    expect(sent.some((s) => s.method === 'sendMessage' && s.chat_id === '-100')).toBe(true);
    const row = await env.DB.prepare('SELECT * FROM leads').first();
    expect(row).toMatchObject({ name: 'Тарас', phone: '+380671234567', contact: 'viber', interest: 'work', source: 'google', form: 'hero', page: '/', status: 'new' });
  });
  test('пастка для ботів не зберігається', async () => {
    await send({ website: 'x' });
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM leads').first('n')).toBe(0);
  });
  test('список, пошук, фільтр, статус і нотатка, видалення; без входу — 401', async () => {
    await send({});
    await send({ name: 'Оксана', phone: '+48 512 345 678', vacancy: 'Склад HERMES', docs: 'visa' });
    const cookie = await sessionFor();
    expect((await admin(leads, 'GET', '/api/admin/leads')).status).toBe(401);
    let r = await (await admin(leads, 'GET', '/api/admin/leads', { cookie })).json();
    expect(r.items).toHaveLength(2);
    expect(r.items[0].name).toBe('Оксана');  // новіші зверху
    expect(r.counts).toMatchObject({ new: 2 });
    r = await (await admin(leads, 'GET', '/api/admin/leads?q=оксана', { cookie })).json();
    expect(r.items.map((x) => x.name)).toEqual(['Оксана']);
    r = await (await admin(leads, 'GET', '/api/admin/leads?q=512 345', { cookie })).json();
    expect(r.items).toHaveLength(1);
    const id = r.items[0].id;
    const p = await admin(leadOne, 'PATCH', `/api/admin/leads/${id}`, { cookie, params: { id: String(id) }, body: { status: 'work', note: 'Передзвонити в понеділок' } });
    expect(p.status).toBe(200);
    expect((await admin(leadOne, 'PATCH', `/api/admin/leads/${id}`, { cookie, params: { id: String(id) }, body: { status: 'bogus' } })).status).toBe(400);
    r = await (await admin(leads, 'GET', '/api/admin/leads?status=work', { cookie })).json();
    expect(r.items).toHaveLength(1);
    expect(r.items[0].note).toBe('Передзвонити в понеділок');
    expect((await admin(leadOne, 'DELETE', `/api/admin/leads/${id}`, { cookie, params: { id: String(id) } })).status).toBe(200);
    r = await (await admin(leads, 'GET', '/api/admin/leads', { cookie })).json();
    expect(r.items).toHaveLength(1);
  });
  test('CSV: BOM, заголовки, кирилиця, коми й лапки в лапках, без формул; без входу — 401', async () => {
    await send({ name: 'Іван, "Ваня"', vacancy: '=HYPERLINK("x")' });
    const cookie = await sessionFor();
    expect((await admin(leadCsv, 'GET', '/api/admin/leads/export')).status).toBe(401);
    const r = await admin(leadCsv, 'GET', '/api/admin/leads/export', { cookie });
    expect(r.headers.get('Content-Type')).toMatch(/text\/csv; charset=utf-8/);
    expect(r.headers.get('Content-Disposition')).toMatch(/attachment; filename="zayavky-\d{4}-\d{2}-\d{2}\.csv"/);
    const buf = new Uint8Array(await r.arrayBuffer());
    expect([...buf.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(buf.slice(3));
    const [head, row] = text.trim().split('\r\n');
    expect(head).toBe('Дата,Ім’я,Телефон,Як зв’язатися,Що цікавить,Документи,Вакансія,Звідки,Форма,Мова,Сторінка,Статус,Нотатка');
    expect(row).toContain('"Іван, ""Ваня"""');
    expect(row).toContain('+380671234567');
    expect(row).toContain(`"'=HYPERLINK(""x"")"`);
    expect(row).toContain('Viber');
    expect(row).toContain('Нова');
  });
});

describe('8. бот налаштовується сам після оновлення сайту', () => {
  test('перший запит на основний домен вмикає вебхук і кнопки; на інших адресах і вдруге — ні', async () => {
    const root = await import('../../functions/_middleware.js');
    const jobs = [];
    const call = (host) => root.onRequest({ request: new Request(`https://${host}/kontakty/`), env, next: async () => new Response('page'), waitUntil: (p) => jobs.push(p) });
    await call('andriy-vizoviy.pages.dev');
    await Promise.all(jobs);
    expect(sent.some((s) => s.method === 'setWebhook')).toBe(false);
    await call('andriy-vizoviy.com.ua');
    await Promise.all(jobs);
    const wh = sent.find((s) => s.method === 'setWebhook');
    expect(wh.url).toBe('https://andriy-vizoviy.com.ua/api/tg/webhook');
    expect(wh.secret_token).toBe(await secret());
    expect(sent.some((s) => s.method === 'setChatMenuButton' && s.chat_id === 111)).toBe(true);
    sent = [];
    await call('andriy-vizoviy.com.ua');
    await Promise.all(jobs);
    expect(sent.some((s) => s.method === 'setWebhook')).toBe(false);
  });
});
