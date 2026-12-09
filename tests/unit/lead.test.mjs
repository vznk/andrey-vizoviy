// Етап 2, крок 1: /api/lead → Telegram. Критерії 1–7 з SPEC.md.
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { onRequestPost } from '../../functions/api/lead.js';

const ENV = { TG_BOT_TOKEN: '123:TEST', TG_CHAT_ID: '-1001' };
const GOOD = { name: 'Олена', phone: '+380 67 123 45 67', contact: 'telegram', interest: 'work_visa', vacancy: 'Працівник складу', lang: 'uk', page: '/vakansii/', website: '' };

function req(body, raw = false) {
  return new Request('https://site.test/api/lead', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4' },
    body: raw ? body : JSON.stringify(body),
  });
}
const call = (body, env = ENV, raw = false) => onRequestPost({ request: req(body, raw), env });

let fetchMock;
beforeEach(() => {
  fetchMock = vi.fn(async (url) => {
    if (String(url).includes('turnstile')) return Response.json({ success: true });
    return Response.json({ ok: true, result: {} });
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());
const tgCalls = () => fetchMock.mock.calls.filter(([u]) => String(u).startsWith('https://api.telegram.org/'));

describe('1. правильна заявка', () => {
  test('200 {ok:true} і одне повідомлення в групу з усіма даними', async () => {
    const r = await call(GOOD);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(tgCalls()).toHaveLength(1);
    const [url, init] = tgCalls()[0];
    expect(url).toBe('https://api.telegram.org/bot123:TEST/sendMessage');
    const msg = JSON.parse(init.body);
    expect(msg.chat_id).toBe('-1001');
    expect(msg.parse_mode).toBe('HTML');
    for (const s of ['Олена', 'Telegram', 'Робота й віза', 'Працівник складу', 'UA', '/vakansii/']) expect(msg.text).toContain(s);
    expect(msg.text).toMatch(/\d{2}\.\d{2}\.\d{4}, \d{2}:\d{2}/);
  });
  test('без вакансії рядка «Вакансія» немає; спосіб «Дзвінок» підписаний', async () => {
    await call({ ...GOOD, vacancy: '', contact: 'call', interest: 'visa' });
    const text = JSON.parse(tgCalls()[0][1].body).text;
    expect(text).not.toContain('Вакансія');
    expect(text).toContain('Дзвінок');
    expect(text).toContain('Лише віза');
  });
});

test('2. HTML у полях екранується', async () => {
  await call({ ...GOOD, name: '<b>Іван</b> & Co', vacancy: '<a href="x">v</a>' });
  const text = JSON.parse(tgCalls()[0][1].body).text;
  expect(text).toContain('&lt;b&gt;Іван&lt;/b&gt; &amp; Co');
  expect(text).not.toContain('<a href="x">');
});

describe('3. невірні дані → 400, у Telegram нічого', () => {
  const bad = {
    'телефон з літерами': { ...GOOD, phone: 'abc380671234567' },
    'короткий телефон': { ...GOOD, phone: '+38067' },
    'спосіб поза списком': { ...GOOD, contact: 'email' },
    'інтерес поза списком': { ...GOOD, interest: 'money' },
    'задовге ім’я': { ...GOOD, name: 'я'.repeat(81) },
    'задовга вакансія': { ...GOOD, vacancy: 'в'.repeat(201) },
  };
  for (const [name, body] of Object.entries(bad)) {
    test(name, async () => {
      const r = await call(body);
      expect(r.status).toBe(400);
      expect(tgCalls()).toHaveLength(0);
    });
  }
  test('не JSON', async () => {
    const r = await call('name=1', ENV, true);
    expect(r.status).toBe(400);
    expect(tgCalls()).toHaveLength(0);
  });
});

test('4. заповнене поле-пастка → 200, у Telegram нічого', async () => {
  const r = await call({ ...GOOD, website: 'http://spam.example' });
  expect(r.status).toBe(200);
  expect(tgCalls()).toHaveLength(0);
});

describe('5. Turnstile', () => {
  const env = { ...ENV, TURNSTILE_SECRET: 'sec' };
  test('секрет задано, токена немає → 403', async () => {
    const r = await call(GOOD, env);
    expect(r.status).toBe(403);
    expect(tgCalls()).toHaveLength(0);
  });
  test('перевірка не пройшла → 403', async () => {
    fetchMock.mockImplementationOnce(async () => Response.json({ success: false }));
    const r = await call({ ...GOOD, ts: 'bad' }, env);
    expect(r.status).toBe(403);
    expect(tgCalls()).toHaveLength(0);
  });
  test('перевірка пройшла → 200 і повідомлення', async () => {
    const r = await call({ ...GOOD, ts: 'good' }, env);
    expect(r.status).toBe(200);
    const ts = fetchMock.mock.calls.find(([u]) => String(u).includes('turnstile'));
    expect(String(ts[1].body)).toContain('good');
    expect(tgCalls()).toHaveLength(1);
  });
});

test('6. Telegram відповів помилкою → 502', async () => {
  fetchMock.mockImplementation(async () => Response.json({ ok: false, description: 'chat not found' }, { status: 400 }));
  const r = await call(GOOD);
  expect(r.status).toBe(502);
});

test('7. немає налаштувань бота → 500', async () => {
  const r = await call(GOOD, {});
  expect(r.status).toBe(500);
  expect(tgCalls()).toHaveLength(0);
});

describe('9. вигляд заявки в Telegram (рішення 2026-12-09)', () => {
  const sendBody = () => JSON.parse(tgCalls()[0][1].body);
  for (const [input, norm] of [['+380 67 123 45 67', '+380671234567'], ['067 123 45 67', '+380671234567'], ['380671234567', '+380671234567'], ['+48 512 345 678', '+48512345678']]) {
    test(`номер ${input} → ${norm} без пробілів (Telegram робить його клікабельним)`, async () => {
      await call({ ...GOOD, phone: input });
      expect(sendBody().text).toContain(norm);
    });
  }
  test('спосіб Telegram → кнопка «Написати в Telegram» з номером', async () => {
    await call(GOOD);
    const btn = sendBody().reply_markup.inline_keyboard.flat().find((b) => b.url.startsWith('https://t.me/'));
    expect(btn.url).toBe('https://t.me/+380671234567');
    expect(btn.text).toContain('Telegram');
  });
  test('спосіб Дзвінок → без кнопки Telegram', async () => {
    await call({ ...GOOD, contact: 'call' });
    const kb = sendBody().reply_markup?.inline_keyboard?.flat() || [];
    expect(kb.some((b) => b.url.startsWith('https://t.me/'))).toBe(false);
  });
  test('вакансія — посилання на сторінку, з якої прийшла заявка', async () => {
    await call({ ...GOOD, page: '/vakansii/pratsivnyk-skladu-komplektatsiia/' });
    expect(sendBody().text).toContain('<a href="https://site.test/vakansii/pratsivnyk-skladu-komplektatsiia/">Працівник складу</a>');
  });
  test('заголовок показує, що цікавить людину', async () => {
    await call(GOOD);
    expect(sendBody().text.split('\n')[0]).toContain('Робота й віза');
  });
});
