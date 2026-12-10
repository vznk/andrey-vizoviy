// Критерії 1, 2, 5, 6 (рівень даних і розмітки).
import { describe, test, expect, beforeEach } from 'vitest';
import { makeD1, makeKV } from './d1shim.mjs';
import { sampleInput } from './fixtures.mjs';
import * as V from '../../functions/_lib/vacancies.js';
import * as R from '../../functions/_lib/render.js';

const NOW = '2026-12-09T12:00:00.000Z';
const TODAY = '2026-12-09';
let db, kv;
beforeEach(() => { db = makeD1(); kv = makeKV(); });

describe('1. дані й slug', () => {
  test('slugify: транслітерація української, нижній регістр, дефіси', () => {
    expect(V.slugify('Працівник складу (комплектація), Вроцлав')).toBe('pratsivnyk-skladu-komplektatsiia-vrotslav');
    expect(V.slugify('Склад HERMES Żagań')).toBe('sklad-hermes-zagan');
    expect(V.slugify('Работник склада, Вроцлав', 'ru')).toBe('rabotnik-sklada-vrotslav');
  });
  test('створення, читання, оновлення, список', async () => {
    const id = await V.createVacancy(db, sampleInput(), NOW);
    const v = await V.getVacancy(db, id);
    expect(v.uk.title).toBe('Склад HERMES');
    expect(v.partner).toBe('ТОВ Партнер-Секрет');
    expect(v.slug_uk).toBe('sklad-hermes-konin-zaganski');
    await V.updateVacancy(db, id, sampleInput({ uk: { ...sampleInput().uk, title: 'Склад Hermes Новий' } }), NOW);
    expect((await V.getVacancy(db, id)).uk.title).toBe('Склад Hermes Новий');
    expect((await V.listVacancies(db, {})).length).toBe(1);
  });
  test('дубль назви → slug з -2', async () => {
    await V.createVacancy(db, sampleInput(), NOW);
    const id2 = await V.createVacancy(db, sampleInput(), NOW);
    expect((await V.getVacancy(db, id2)).slug_uk).toBe('sklad-hermes-konin-zaganski-2');
  });
  test('обов’язкові поля: назва, місто, ставка, графік, житло', () => {
    const bad = sampleInput();
    bad.uk.title = ''; bad.uk.city = ''; bad.uk.schedule = ''; bad.common.rates = []; bad.common.housing_free = false; bad.common.housing_price = null;
    const r = V.normalize(bad);
    expect(r.ok).toBe(false);
    expect(Object.keys(r.errors).sort()).toEqual(['city', 'housing', 'rates', 'schedule', 'title']);
  });
  test('нормалізація: обрізає зайве, прибирає порожні рядки списків, ставки — числа', () => {
    const inp = sampleInput();
    inp.uk.duties = ['  Сканер ', '', '  '];
    inp.common.rates = [{ amount: '27,5', uk: ' Ставка ', ru: '' }];
    const r = V.normalize(inp);
    expect(r.ok).toBe(true);
    expect(r.value.uk.duties).toEqual(['Сканер']);
    expect(r.value.common.rates[0]).toEqual({ amount: 27.5, who: [], uk: 'Ставка', ru: '' });  // who — галочки «кому» (2026-12-10)
  });
  test('копіювання: нова вакансія «(копія)», прихована, новий slug', async () => {
    const id = await V.createVacancy(db, sampleInput(), NOW);
    const id2 = await V.copyVacancy(db, id, NOW);
    const c = await V.getVacancy(db, id2);
    expect(c.uk.title).toBe('Склад HERMES (копія)');
    expect(c.status).toBe('hidden');
    expect(c.slug_uk).not.toBe((await V.getVacancy(db, id)).slug_uk);
  });
  test('видалення прибирає і фото з KV', async () => {
    await kv.put('v/a.webp', 'x'); await kv.put('v/b.webp', 'y');
    const id = await V.createVacancy(db, sampleInput({ photo: 'v/a.webp', gallery: ['v/b.webp'] }), NOW);
    await V.deleteVacancy(db, kv, id);
    expect(await V.getVacancy(db, id)).toBeNull();
    expect(kv._map.size).toBe(0);
  });
});

describe('5. статуси на сайті', () => {
  test('активна — у публічному списку; прихована й неактивна — ні', async () => {
    await V.createVacancy(db, sampleInput(), NOW);
    await V.createVacancy(db, sampleInput({ status: 'hidden' }), NOW);
    await V.createVacancy(db, sampleInput({ status: 'inactive' }), NOW);
    expect((await V.publicList(db, TODAY)).length).toBe(1);
  });
  test('«Актуальна до» минула → неактивна (і в адмінці теж)', async () => {
    const id = await V.createVacancy(db, sampleInput({ valid_until: '2026-12-08' }), NOW);
    expect((await V.publicList(db, TODAY)).length).toBe(0);
    expect((await V.getVacancy(db, id, TODAY)).status).toBe('inactive');
    expect((await V.findBySlug(db, 'uk', 'sklad-hermes-konin-zaganski', TODAY)).status).toBe('inactive');
  });
  test('пошук за slug обох мов', async () => {
    await V.createVacancy(db, sampleInput(), NOW);
    expect((await V.findBySlug(db, 'ru', 'sklad-hermes-konin-zhaganski', TODAY)).vacancy.ru.title).toBe('Склад HERMES');
    expect(await V.findBySlug(db, 'uk', 'nema', TODAY)).toBeNull();
  });
});

describe('2, 6. публічна розмітка', () => {
  const load = async (over) => V.getVacancy(db, await V.createVacancy(db, sampleInput(over), NOW), TODAY);

  test('картка як у макеті: теги, h3, ставка-діапазон, 3 рядки мети, «Детальніше»', async () => {
    const html = R.cardHtml(await load(), 'uk');
    expect(html).toContain('class="card vac"');
    expect(html).toMatch(/<h3><a class="vac__link" href="[^"]+">Склад HERMES<\/a><\/h3>/);
    expect(html).toMatch(/class="vac__pay">26,3–32,5 зл <small>\/ год нетто<\/small>/);
    expect((html.match(/<span>/g) || []).length).toBeGreaterThanOrEqual(3);
    expect(html).toContain('Житло безкоштовно');
    expect(html).toContain('href="/vakansii/sklad-hermes-konin-zaganski/"');
    expect(html).toContain('Без досвіду');
  });
  test('RU картка: російські тексти, порожні RU-поля беруться з UA', async () => {
    const html = R.cardHtml(await load(), 'ru');
    expect(html).toContain('href="/ru/vakansii/sklad-hermes-konin-zhaganski/"');
    expect(html).toContain('Жильё бесплатно');
    expect(html).toContain('8 ч, 5–6 дней');
  });
  test('сторінка: факти, ставки, обов’язки, вимоги, заявка з назвою вакансії', async () => {
    const p = R.detail(await load(), 'uk', [], 'https://andriy-vizoviy.com.ua', TODAY);
    expect(p.title).toContain('Склад HERMES');
    expect(p.robots).toBe('');
    expect((p.body.match(/<dt>/g) || []).length).toBe(7);
    expect(p.body).toContain('16 грудня');
    expect(p.body).toContain('Студенти до 26 років');
    expect(p.body).toContain('Робота зі сканером');
    expect(p.body).toContain('data-lead="vacancy" data-vacancy="Склад HERMES"');
  });
  test('минула дата виходу не показується як старт', async () => {
    const p = R.detail(await load(), 'uk', [], 'https://x', '2026-12-20');
    expect(p.body).not.toContain('16 грудня');
    expect(p.body).toContain('12 січня');
  });
  test('JobPosting: зарплата PLN/год, місто, організація — не партнер', async () => {
    const p = R.detail(await load({ valid_until: '2027-01-31' }), 'uk', [], 'https://andriy-vizoviy.com.ua', TODAY);
    const jp = p.ld['@graph'].find((x) => x['@type'] === 'JobPosting');
    expect(jp.baseSalary.currency).toBe('PLN');
    expect(jp.baseSalary.value).toMatchObject({ minValue: 26.3, maxValue: 32.5, unitText: 'HOUR' });
    expect(jp.jobLocation.address.addressCountry).toBe('PL');
    expect(jp.validThrough).toBe('2027-01-31');
    expect(jp.hiringOrganization.name).toBe('Andriy Vizoviy');
  });
  test('прихована → noindex і без JobPosting', async () => {
    const p = R.detail(await load({ status: 'hidden' }), 'uk', [], 'https://x', TODAY);
    expect(p.robots).toContain('noindex');
    expect(p.ld['@graph'].some((x) => x['@type'] === 'JobPosting')).toBe(false);
  });
  test('партнер ніде не потрапляє в публічну розмітку', async () => {
    const v = await load();
    const all = [R.cardHtml(v, 'uk'), R.cardHtml(v, 'ru'), JSON.stringify(R.detail(v, 'uk', [v], 'https://x', TODAY)), JSON.stringify(R.detail(v, 'ru', [], 'https://x', TODAY)), R.sitemapXml([v], 'https://x')].join('\n');
    expect(all).not.toContain('Партнер-Секрет');
  });
  test('HTML у полях екранується', async () => {
    const inp = sampleInput(); inp.uk.title = '<script>x</script>';
    const html = R.cardHtml(await V.getVacancy(db, await V.createVacancy(db, inp, NOW), TODAY), 'uk');
    expect(html).not.toContain('<script>');
  });
  test('sitemap: обидві мови з hreflang', async () => {
    const xml = R.sitemapXml([await load()], 'https://andriy-vizoviy.com.ua');
    expect(xml).toContain('<loc>https://andriy-vizoviy.com.ua/vakansii/sklad-hermes-konin-zaganski/</loc>');
    expect(xml).toContain('hreflang="ru" href="https://andriy-vizoviy.com.ua/ru/vakansii/sklad-hermes-konin-zhaganski/"');
  });
});

test('адреса сторінки не змінюється при редагуванні (посилання не ламаються)', async () => {
  const id = await V.createVacancy(db, sampleInput(), NOW);
  const before = await V.getVacancy(db, id);
  const upd = sampleInput(); upd.uk.city = 'Конін-Жаганський'; upd.uk.title = 'Склад HERMES (оновлено)';
  await V.updateVacancy(db, id, upd, NOW);
  const after = await V.getVacancy(db, id);
  expect(after.slug_uk).toBe(before.slug_uk);
  expect(after.slug_ru).toBe(before.slug_ru);
  expect(after.uk.city).toBe('Конін-Жаганський');
});

test('одночасне створення двох вакансій з однаковою назвою: обидві зберігаються з різними адресами', async () => {
  const ids = await Promise.all([V.createVacancy(db, sampleInput(), NOW), V.createVacancy(db, sampleInput(), NOW), V.createVacancy(db, sampleInput(), NOW)]);
  const slugs = await Promise.all(ids.map(async (id) => (await V.getVacancy(db, id)).slug_uk));
  expect(new Set(slugs).size).toBe(3);
});
