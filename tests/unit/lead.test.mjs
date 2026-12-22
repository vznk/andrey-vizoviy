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
  test('вакансія — посилання на сторінку, з якої прийшла заявка', async () => {
    await call({ ...GOOD, page: '/vakansii/pratsivnyk-skladu-komplektatsiia/' });
    expect(sendBody().text).toContain('<a href="https://site.test/vakansii/pratsivnyk-skladu-komplektatsiia/">Працівник складу</a>');
  });
});

describe('10. дата вгорі та звідки заявка (рішення 2026-12-09)', () => {
  const text = () => JSON.parse(tgCalls()[0][1].body).text;
  test('«Звідки»: джерело трафіку й кнопка, якою відкрили форму', async () => {
    await call({ ...GOOD, source: 'Instagram', form: 'hero' });
    expect(text()).toMatch(/Звідки: <b>Instagram<\/b> · головний екран/);
  });
  for (const [form, label] of [['header', 'кнопка в шапці'], ['inline', 'форма на сторінці'], ['vacancy', 'сторінка вакансії'], ['dock', 'нижня панель'], ['menu', 'меню'], ['cta', 'блок «Готові поїхати?»']]) {
    test(`form=${form} → «${label}»`, async () => {
      await call({ ...GOOD, source: 'Google', form });
      expect(text()).toContain(label);
    });
  }
  test('невідома кнопка не ламає заявку й не потрапляє в текст', async () => {
    const r = await call({ ...GOOD, source: 'Google', form: '<script>' });
    expect(r.status).toBe(200);
    expect(text()).not.toContain('script');
  });
  test('джерело екранується й обрізається до 60 символів', async () => {
    await call({ ...GOOD, source: '<b>x</b>' + 'а'.repeat(100) });
    const line = text().split('\n').find((l) => l.includes('Звідки'));
    expect(line).toContain('&lt;b&gt;');
    expect(line.length).toBeLessThan(140);
  });
  test('без джерела — «не визначено»', async () => {
    await call(GOOD);
    expect(text()).toContain('Звідки: <b>не визначено</b>');
  });
  test('сторінка — посиланням', async () => {
    await call(GOOD);
    expect(text()).toContain('<a href="https://site.test/vakansii/">/vakansii/</a>');
  });
});

describe('11. документи для роботи (форма на вакансії, 2026-12-09)', () => {
  const text = () => JSON.parse(tgCalls()[0][1].body).text;
  test('біометрія / віза потрапляють у повідомлення', async () => {
    await call({ ...GOOD, docs: 'biometric' });
    expect(text()).toContain('🪪 Документи: Біометрія');
    fetchMock.mockClear();
    await call({ ...GOOD, docs: 'visa' });
    expect(text()).toContain('🪪 Документи: Віза');
  });
  test('без відповіді — рядка немає; невідоме значення → 400', async () => {
    await call(GOOD);
    expect(text()).not.toContain('Документи');
    expect((await call({ ...GOOD, docs: 'passport' })).status).toBe(400);
  });
});

describe('11. заголовок: «Нова заявка · дата», далі розділ сайту (рішення 2026-12-14)', () => {
  const lines = () => JSON.parse(tgCalls()[0][1].body).text.split('\n');
  test('перший рядок — «Нова заявка · дата й час»', async () => {
    await call(GOOD);
    expect(lines()[0]).toMatch(/^🔥 <b>Нова заявка<\/b> · 🕒 <b>\d{2}\.\d{2}\.\d{4}, \d{2}:\d{2}<\/b>$/);
  });
  for (const [page, label] of [
    ['/robocha-viza/', 'Віза'], ['/ru/rabochaya-viza/', 'Віза'],
    ['/blog/', 'Блог'], ['/ru/blog/', 'Блог'], ['/vidkryty-vizu-perebuvaiuchy-za-kordonom/', 'Блог'], ['/ru/videoverifikatsiya-na-vizu/', 'Блог'],
    ['/vakansii/', 'Вакансії'], ['/', 'Головна'], ['/ru/', 'Головна'], ['/kontakty/', 'Контакти'], ['/robota-v-polshchi/', 'Робота в Польщі'],
  ]) {
    test(`сторінка ${page} → другий рядок «${label}»`, async () => {
      await call({ ...GOOD, vacancy: '', interest: 'work', page });
      expect(lines()[1]).toContain(`<b>${label}</b>`);
    });
  }
  test('сторінка вакансії → «Вакансія: назва» з посиланням у другому рядку, без повтору нижче', async () => {
    await call({ ...GOOD, page: '/vakansii/sklad-temu-viskitky/', vacancy: 'Склад Temu' });
    expect(lines()[1]).toBe('💼 <b>Вакансія:</b> <a href="https://site.test/vakansii/sklad-temu-viskitky/">Склад Temu</a>');
    expect(lines().filter((l) => l.includes('Склад Temu'))).toHaveLength(1);
  });
  test('«Робота» за замовчуванням не пишемо ніде', async () => {
    await call({ ...GOOD, vacancy: '', interest: 'work', page: '/robocha-viza/' });
    expect(lines().join('\n')).not.toMatch(/Робота(?! в Польщі)/);
  });
  test('якщо людина сама обрала інше («Лише віза»), це окремий рядок після телефону', async () => {
    await call({ ...GOOD, vacancy: '', interest: 'visa', page: '/' });
    expect(lines()).toContain('🎯 Цікавить: <b>Лише віза</b>');
  });
});

describe('12. кнопки Telegram і Viber під кожною заявкою (рішення 2026-12-14)', () => {
  const kb = () => (JSON.parse(tgCalls()[0][1].body).reply_markup?.inline_keyboard || []).flat();
  for (const contact of ['telegram', 'viber', 'call']) {
    test(`спосіб ${contact} → обидві кнопки`, async () => {
      await call({ ...GOOD, contact });
      expect(kb().map((b) => b.text)).toEqual(['✈️ Telegram', '💜 Viber']);
      expect(kb()[0].url).toBe('https://t.me/+380671234567');
      expect(kb()[1].url).toBe('https://site.test/go/viber/380671234567');
    });
  }
});

describe('13. рядок «Форма»: яку саме форму заповнила людина (рішення 2026-12-22)', () => {
  const lines = () => JSON.parse(tgCalls()[0][1].body).text.split('\n');
  const plain = { ...GOOD, vacancy: '', interest: 'work', page: '/' };
  for (const [form, label] of [
    ['hero', 'Підібрати вакансію'], ['inline', 'Не знаєте, з чого почати?'],
    ['menu', 'Залишити заявку'], ['dock', 'Залишити заявку'], ['cta', 'Залишити заявку'], ['header', 'Залишити заявку'], ['jobs-empty', 'Залишити заявку'],
  ]) {
    test(`form=${form} → третій рядок «${label}»`, async () => {
      await call({ ...plain, form });
      expect(lines()[2]).toBe(`📝 Форма: <b>«${label}»</b>`);
    });
  }
  test('заявка на вакансію з будь-якої кнопки → «Забронювати місце»', async () => {
    for (const form of ['vacancy', 'dock', 'menu']) {
      fetchMock.mockClear();
      await call({ ...GOOD, page: '/vakansii/sklad-temu-viskitky/', vacancy: 'Склад Temu', form });
      expect(lines()[2]).toBe('📝 Форма: <b>«Забронювати місце»</b>');
    }
  });
  test('невідома або порожня форма → рядка немає', async () => {
    for (const form of ['', '<script>']) {
      fetchMock.mockClear();
      await call({ ...plain, form });
      expect(lines().join()).not.toContain('Форма');
    }
  });
});
