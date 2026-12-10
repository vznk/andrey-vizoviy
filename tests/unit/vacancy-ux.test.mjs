// Оформлення вакансій: UI/UX і SEO (SPEC, критерії 1–10).
import { describe, test, expect, beforeEach } from 'vitest';
import { makeD1 } from './d1shim.mjs';
import { sampleInput } from './fixtures.mjs';
import * as V from '../../functions/_lib/vacancies.js';
import * as R from '../../functions/_lib/render.js';
import { onRequest as mw } from '../../functions/_middleware.js';
import { readFileSync, existsSync } from 'node:fs';

const TODAY = '2026-12-09';
let db;
beforeEach(() => { db = makeD1(); });
const load = async (over = {}, mut) => { const i = sampleInput(over); if (mut) mut(i); return V.getVacancy(db, await V.createVacancy(db, i, '2026-12-05T10:00:00.000Z'), TODAY); };

describe('картка', () => {
  test('1. посилання на назві (розтягнуте на картку), «Детальніше» не окреме посилання', async () => {
    const h = R.cardHtml(await load(), 'uk', TODAY);
    expect(h).toMatch(/<h3><a class="vac__link" href="\/vakansii\/sklad-hermes-konin-zaganski\/">Склад HERMES<\/a><\/h3>/);
    expect((h.match(/<a /g) || []).length).toBe(1);
    expect(h).toContain('class="more vac__more" aria-hidden="true"');
  });
  test('2. плашки: найближчий вихід і безкоштовне житло першими', async () => {
    const h = R.cardHtml(await load(), 'uk', TODAY);
    const tags = [...h.matchAll(/<span class="tag([^"]*)">([^<]+)<\/span>/g)].map((m) => [m[1].trim(), m[2]]);
    expect(tags[0]).toEqual(['tag--start', 'Вихід 16 грудня']);
    expect(tags[1]).toEqual(['tag--ok', 'Житло безкоштовно']);
    expect(R.cardHtml(await load(), 'ru', TODAY)).toContain('Выход 16 декабря');
  });
  test('2. без майбутніх виходів і з платним житлом — цих плашок немає', async () => {
    const h = R.cardHtml(await load({}, (i) => { i.common.starts = [{ date: '2026-12-01', places: 1 }]; i.common.housing_free = false; i.common.housing_price = 500; }), 'uk', TODAY);
    expect(h).not.toContain('tag--start');
    expect(h).not.toContain('tag--ok');
  });
  test('7. дані для фільтрів на картці', async () => {
    const h = R.cardHtml(await load(), 'uk', TODAY);
    expect(h).toMatch(/data-filters="[^"]*\bfree\b[^"]*\bcouples\b[^"]*\bstudents\b/);
  });
});

describe('сторінка вакансії', () => {
  test('4. під ставкою немає кнопок заявки й дзвінка (рішення 2026-12-09)', async () => {
    const b = R.detail(await load(), 'uk', [], 'https://x', TODAY).body;
    expect(b).not.toContain('class="vcta"');
    expect((b.match(/data-lead="vacancy"/g) || []).length).toBe(1);
  });
  test('5. назва вакансії доступна всій сторінці (для нижньої панелі)', async () => {
    expect(R.detail(await load(), 'uk', [], 'https://x', TODAY).body).toContain('data-page-vacancy="Склад HERMES"');
  });
  test('6. порожні умови не показуються, «Уточнюйте» немає', async () => {
    const b = R.detail(await load({}, (i) => { i.uk.visa = ''; i.uk.language = ''; i.uk.min_term = ''; i.common.contract = ''; i.ru = { ...i.ru, visa: '', language: '', min_term: '' }; }), 'uk', [], 'https://x', TODAY).body;
    expect((b.match(/<dt>/g) || []).length).toBe(3);
    expect(b).not.toContain('Уточнюйте');
  });
  test('6. зміни — окремий рядок умов', async () => {
    expect(R.detail(await load(), 'uk', [], 'https://x', TODAY).body).toMatch(/<dt>Зміни<\/dt><dd>6:00–14:00/);
  });
  test('8. title: назва, місто, ставка; не довше 60', async () => {
    const p = R.detail(await load(), 'uk', [], 'https://x', TODAY);
    expect(p.title).toBe('Склад HERMES, Konin Żagański: 26,3–32,5 зл/год');
    const long = R.detail(await load({}, (i) => { i.uk.title = 'Склад одягу Pull&Bear, Bershka, Oysho, Stradivarius'; i.uk.city = 'Tarnowa Podgórna'; }), 'uk', [], 'https://x', TODAY);
    expect(long.title.length).toBeLessThanOrEqual(60);
    expect(R.detail(await load(), 'ru', [], 'https://x', TODAY).title).toContain('зл/час');
  });
  test('9. JobPosting: validThrough за замовчуванням +30 днів від оновлення; повний опис', async () => {
    const jp = R.detail(await load(), 'uk', [], 'https://x', TODAY).ld['@graph'].find((x) => x['@type'] === 'JobPosting');
    expect(jp.validThrough).toBe('2027-01-04');
    for (const s of ['Студенти до 26 років', '32,5', '8 год, 5–6 днів', 'Житло', 'Безкоштовний доїзд', 'Робочий одяг', 'Робота зі сканером', 'Вік 18–55']) expect(jp.description).toContain(s);
    expect(jp.directApply).toBe(false);
  });
});

describe('10. сторінка «Вакансії»: ItemList і опис', () => {
  const root = new URL('../../', import.meta.url);
  const ASSETS = (p) => { const f = p.endsWith('/') ? `.${p}index.html` : `.${p}`; return existsSync(new URL(f, root)) ? new Response(readFileSync(new URL(f, root), 'utf8'), { headers: { 'Content-Type': 'text/html; charset=utf-8' } }) : new Response('nf', { status: 404 }); };
  const get = (path) => mw({ request: new Request('https://andriy-vizoviy.com.ua' + path), env: { DB: db }, data: {}, next: async () => ASSETS(path) });
  test('ItemList з активними вакансіями, опис з кількістю й містами', async () => {
    await load(); await load({}, (i) => { i.uk.title = 'Оператор'; i.uk.city = 'Згожелець'; });
    const h = await (await get('/vakansii/')).text();
    const lists = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])).filter((x) => x['@type'] === 'ItemList');
    expect(lists).toHaveLength(1);
    expect(lists[0].itemListElement).toHaveLength(2);
    expect(lists[0].itemListElement[0].url).toMatch(/^https:\/\/andriy-vizoviy\.com\.ua\/vakansii\//);
    const desc = h.match(/<meta name="description" content="([^"]+)"/)[1];
    expect(desc).toMatch(/^2 актуальні вакансії/);
    expect(desc).toContain('Konin Żagański');
    expect(desc.length).toBeLessThanOrEqual(160);
  });
  test('7. фільтр: кнопка «Фільтри», вікно зі сферою, містом (з кількістю) і галочками — лише наявні', async () => {
    await load({}, (i) => { i.common.couples = false; i.common.perks = []; i.common.sphere = 'warehouse'; });
    await load({}, (i) => { i.uk.city = 'Вроцлав'; i.common.couples = false; i.common.perks = []; i.common.sphere = 'food'; i.common.housing_free = false; i.common.housing_price = 500; });
    const h = await (await get('/vakansii/')).text();
    expect(h).toContain('class="vf-open"');
    expect(h).toMatch(/<select name="sphere"[^>]*>[\s\S]*<option value="">Усі сфери<\/option>[\s\S]*<option value="warehouse">Склад \/ логістика \(1\)<\/option>/);
    expect(h).toContain('<option value="food">Харчове виробництво (1)</option>');
    expect(h).not.toContain('value="auto"');
    expect(h).toMatch(/<select name="city"[^>]*>[\s\S]*<option value="Konin Żagański">Konin Żagański \(1\)<\/option>/);
    expect(h).toContain('name="free"');
    expect(h).not.toContain('name="couples"');
    expect(h).toContain('data-vf-show');
  });
});

describe('сторінка вакансії: нове оформлення (2026-12-09)', () => {
  test('«Коротко»: 3 плитки — житло, старт, графік (ставки там немає)', async () => {
    const b = R.detail(await load(), 'uk', [], 'https://x', TODAY).body;
    const tiles = [...b.matchAll(/<div class="vstat vstat--[^"]*">[\s\S]*?<b>([^<]+)<\/b>/g)].map((m) => m[1]);
    expect(tiles).toEqual(['Безкоштовно', '16 грудня', '8 год, 5–6 днів']);
  });
  test('ставка не дублюється: лише діапазон і розбивка за ставками (рішення 2026-12-09)', async () => {
    const b = R.detail(await load(), 'uk', [], 'https://x', TODAY).body;
    expect((b.match(/32,5/g) || []).length).toBe(2);
  });
  test('у «Умовах роботи» немає того, що вже в плитках', async () => {
    const dts = [...R.detail(await load(), 'uk', [], 'https://x', TODAY).body.matchAll(/<dt>([^<]+)<\/dt>/g)].map((m) => m[1]);
    for (const t of ['Графік', 'Житло', 'Старт']) expect(dts).not.toContain(t);
    expect(dts).toContain('Зміни');
    expect(dts).toContain('Про житло');
  });
  test('без майбутніх виходів — 2 плитки', async () => {
    const b = R.detail(await load({}, (i) => { i.common.starts = []; }), 'uk', [], 'https://x', TODAY).body;
    expect((b.match(/<div class="vstat vstat--/g) || []).length).toBe(2);
  });
  test('кожна умова з іконкою, без таблиці з рамками', async () => {
    const b = R.detail(await load(), 'uk', [], 'https://x', TODAY).body;
    expect((b.match(/<span class="fact__ico">/g) || []).length).toBe((b.match(/<dt>/g) || []).length);
    expect(b).not.toContain('class="wide"');
  });
  test('обов’язки й вимоги — списки з галочками, переваги — зелені галочки', async () => {
    const b = R.detail(await load(), 'uk', [], 'https://x', TODAY).body;
    expect(b).toMatch(/<ul class="vlist"><li>Робота зі сканером/);
    expect(b).toMatch(/<ul class="vlist vlist--ok"><li>Робочий одяг безкоштовно/);
  });
  test('виходи — плашки з датою й кількістю місць', async () => {
    const b = R.detail(await load(), 'uk', [], 'https://x', TODAY).body;
    expect(b).toMatch(/class="vstarts"[\s\S]*<span class="vstart"><b>16 грудня<\/b> 10 місць<\/span>/);
  });
});

describe('сфера вакансії', () => {
  test('нормалізація: лише зі списку, інакше «Інше»', () => {
    expect(V.normalize(sampleInput({}, )).value.common.sphere).toBeDefined();
    const i = sampleInput(); i.common.sphere = 'food';
    expect(V.normalize(i).value.common.sphere).toBe('food');
    i.common.sphere = 'xxx';
    expect(V.normalize(i).value.common.sphere).toBe('other');
  });
  test('картка має дані для фільтра: сфера й місто', async () => {
    const h = R.cardHtml(await load({}, (i) => { i.common.sphere = 'auto'; }), 'uk', TODAY);
    expect(h).toContain('data-sphere="auto"');
    expect(h).toContain('data-city="Konin Żagański"');
  });
});

describe('обкладинки без написів: місто поверх фото виводиться кодом (рішення 2026-12-10)', () => {
  test('картка з фото: плашка з містом поверх зображення', async () => {
    const h = R.cardHtml(await load({ photo: 'v/abc.webp' }), 'uk', TODAY);
    expect(h).toMatch(/<div class="vac__media"><img class="vac__img" src="\/img\/v\/abc\.webp"[^>]*><span class="vac__chip">[\s\S]*Konin Żagański<\/span><\/div>/);
  });
  test('картка без фото: фон, намальований кодом, з іконкою й містом', async () => {
    const h = R.cardHtml(await load(), 'uk', TODAY);
    expect(h).toMatch(/<div class="vac__media vac__media--ph"><span class="vac__phico">[\s\S]*<\/span><span class="vac__chip">[\s\S]*Konin Żagański<\/span><\/div>/);
    expect(h).not.toContain('<img');
  });
  test('RU картка: місто російською', async () => {
    expect(R.cardHtml(await load({ photo: 'v/abc.webp' }), 'ru', TODAY)).toMatch(/<span class="vac__chip">[\s\S]*Конин-Жаганьски<\/span>/);
  });
  test('сторінка вакансії: фото з плашкою міста', async () => {
    const b = R.detail(await load({ photo: 'v/abc.webp' }), 'uk', [], 'https://x', TODAY).body;
    expect(b).toMatch(/<div class="vphoto-wrap"><img class="vphoto"[^>]*><span class="vac__chip">[\s\S]*Konin Żagański<\/span><\/div>/);
  });
});

describe('ставки: галочки «Чоловіки / Жінки / Пари» (рішення 2026-12-10)', () => {
  test('normalize: лише відомі значення, без дублів; без галочок — порожньо', () => {
    const v = V.normalize(sampleInput({ common: { ...sampleInput().common, rates: [
      { amount: 30, who: ['women', 'men', 'men', 'kids'], uk: '', ru: '' }, { amount: 28, uk: 'студенти', ru: '' }] } })).value;
    expect(v.common.rates[0].who).toEqual(['men', 'women']);
    expect(v.common.rates[1].who).toEqual([]);
  });
  test('сторінка вакансії: підпис ставки з галочок і примітки; усі три або жодної — без «кому»', async () => {
    const v = await load({}, (i) => { i.common.rates = [
      { amount: 30, who: ['men', 'couples'], uk: 'студенти до 26', ru: 'студенты до 26' },
      { amount: 27, who: ['women'], uk: '', ru: '' },
      { amount: 25, who: ['men', 'women', 'couples'], uk: '', ru: '' }]; });
    const uk = R.detail(v, 'uk', [], 'https://x.test', TODAY).body, ru = R.detail(v, 'ru', [], 'https://x.test', TODAY).body;
    expect(uk).toContain('<span>Чоловіки, пари · студенти до 26</span>');
    expect(uk).toContain('<span>Жінки</span>');
    expect(ru).toContain('<span>Мужчины, пары · студенты до 26</span>');
    expect(ru).toContain('<span>Женщины</span>');
    expect(uk).toMatch(/<li><span><\/span><b>25/);
  });
});
