// Критерії 2, 5, 10: публічні сторінки з бази — сторінка вакансії, списки, sitemap.
import { describe, test, expect, beforeEach } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { makeD1, makeKV } from './d1shim.mjs';
import { sampleInput } from './fixtures.mjs';
import * as V from '../../functions/_lib/vacancies.js';
import * as detailUk from '../../functions/vakansii/[slug].js';
import * as detailRu from '../../functions/ru/vakansii/[slug].js';
import { onRequest as mw } from '../../functions/_middleware.js';
import { sha256 } from '../../functions/_lib/auth.js';

const root = new URL('../../', import.meta.url);
const file = (p) => readFileSync(new URL(p, root), 'utf8');
const ASSETS = { fetch: async (u) => {
  const p = new URL(u).pathname;
  const f = p.endsWith('/') ? `.${p}index.html` : `.${p}`;
  return existsSync(new URL(f, root)) ? new Response(file(f), { headers: { 'Content-Type': p.endsWith('.xml') ? 'application/xml' : 'text/html; charset=utf-8' } }) : new Response('nf', { status: 404 });
} };
let env;
beforeEach(() => { env = { DB: makeD1(), PHOTOS: makeKV(), ASSETS, ADMIN_TG_IDS: '111' }; });

const get = (path, cookie = '') => new Request('https://andriy-vizoviy.com.ua' + path, { headers: cookie ? { Cookie: cookie } : {} });
const page = async (mod, path, slug, cookie) => mod.onRequestGet({ request: get(path, cookie), env, params: { slug }, data: {}, next: () => ASSETS.fetch('https://x' + path) });
const viaMw = async (path) => mw({ request: get(path), env, data: {}, next: () => ASSETS.fetch('https://andriy-vizoviy.com.ua' + path) });
const add = (over) => V.createVacancy(env.DB, sampleInput(over));

describe('шаблони й прибрані тестові вакансії', () => {
  test('шаблони сторінки вакансії зібрані для обох мов', () => {
    for (const p of ['vakansii/_tpl/index.html', 'ru/vakansii/_tpl/index.html']) {
      const t = file(p);
      for (const tok of ['%%TITLE%%', '%%DESC%%', '%%BODY%%', '%%SLUG%%', '%%PAIR%%', '"%%LD%%"', '%%ROBOTS%%']) expect(t, `${p} ${tok}`).toContain(tok);
      expect(t).toContain('/css/site.css');
    }
  });
  test('у статиці немає тестових вакансій, є мітки для підстановки', () => {
    for (const p of ['index.html', 'ru/index.html', 'vakansii/index.html', 'ru/vakansii/index.html']) {
      const h = file(p);
      expect(h, p).not.toContain('tag--demo');
      expect(h, p).toContain('<!--VACANCIES-->');
    }
    expect(existsSync(new URL('vakansii/pratsivnyk-skladu-komplektatsiia/index.html', root))).toBe(false);
    expect(file('sitemap.xml')).toContain('<!--VACANCIES-->');
  });
});

describe('5. сторінка вакансії', () => {
  test('активна: 200, заголовок, canonical, hreflang, JobPosting, без noindex і без міток', async () => {
    await add();
    const r = await page(detailUk, '/vakansii/sklad-hermes-konin-zaganski/', 'sklad-hermes-konin-zaganski');
    expect(r.status).toBe(200);
    const h = await r.text();
    expect(h).toContain('<title>Склад HERMES, Konin Żagański: 26,3–32,5 зл/год</title>');
    expect(h).toContain('<link rel="canonical" href="https://andriy-vizoviy.com.ua/vakansii/sklad-hermes-konin-zaganski/">');
    expect(h).toContain('hreflang="ru" href="https://andriy-vizoviy.com.ua/ru/vakansii/sklad-hermes-konin-zhaganski/"');
    expect(h).toContain('"@type": "JobPosting"');
    expect(h).not.toContain('name="robots"');
    expect(h).not.toMatch(/%%[A-Z]+%%/);
    expect((h.match(/<h1>/g) || []).length).toBe(1);
    expect(h).not.toContain('Партнер-Секрет');
  });
  test('RU сторінка', async () => {
    await add();
    const r = await page(detailRu, '/ru/vakansii/sklad-hermes-konin-zhaganski/', 'sklad-hermes-konin-zhaganski');
    expect(r.status).toBe(200);
    const h = await r.text();
    expect(h).toContain('<html lang="ru">');
    expect(h).toContain('зл/час</title>');
  });
  test('прихована: відкривається за посиланням, але noindex', async () => {
    await add({ status: 'hidden' });
    const h = await (await page(detailUk, '/vakansii/sklad-hermes-konin-zaganski/', 'sklad-hermes-konin-zaganski')).text();
    expect(h).toContain('<meta name="robots" content="noindex, follow">');
    expect(h).not.toContain('JobPosting');
  });
  test('неактивна, прострочена, неіснуюча → 404', async () => {
    await add({ status: 'inactive' });
    expect((await page(detailUk, '/vakansii/sklad-hermes-konin-zaganski/', 'sklad-hermes-konin-zaganski')).status).toBe(404);
    expect((await page(detailUk, '/vakansii/nema/', 'nema')).status).toBe(404);
    const env2 = env; env2.DB = makeD1();
    await V.createVacancy(env2.DB, sampleInput({ valid_until: '2020-01-01' }));
    expect((await page(detailUk, '/vakansii/sklad-hermes-konin-zaganski/', 'sklad-hermes-konin-zaganski')).status).toBe(404);
  });
  test('неактивну бачить адмін (перегляд з адмінки), з noindex', async () => {
    await add({ status: 'inactive' });
    await env.DB.prepare('INSERT INTO sessions (token_hash, tg_id, name, created_at, expires_at) VALUES (?, ?, ?, ?, ?)').bind(await sha256('tok'), '111', 'A', '2026-01-01', '2999-01-01').run();
    const r = await page(detailUk, '/vakansii/sklad-hermes-konin-zaganski/', 'sklad-hermes-konin-zaganski', 'av_s=tok');
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('noindex');
  });
});

describe('списки й sitemap', () => {
  test('головна: картки активних вакансій замість мітки', async () => {
    await add(); await add({ status: 'hidden' });
    const h = await (await viaMw('/')).text();
    expect((h.match(/class="card vac"/g) || []).length).toBe(1);
    expect(h).not.toContain('<!--VACANCIES-->');
    expect(h).not.toContain('Партнер-Секрет');
  });
  // Рішення 2026-12-10: на головній 6 найсвіжіших; якщо вакансій 8 і більше — 8 (на ПК 4 колонки).
  for (const [total, shown] of [[5, 5], [7, 6], [9, 8]]) {
    test(`головна: ${total} вакансій → показуємо ${shown} найсвіжіших; /vakansii/ — усі`, async () => {
      for (let n = 0; n < total; n++) await V.createVacancy(env.DB, { ...sampleInput(), uk: { ...sampleInput().uk, title: `Вакансія ${n}` } }, `2026-12-0${n + 1}T10:00:00.000Z`);
      const home = await (await viaMw('/')).text();
      expect((home.match(/class="card vac"/g) || []).length).toBe(shown);
      expect(home).toContain(`Вакансія ${total - 1}`);
      if (shown < total) expect(home).not.toContain('Вакансія 0<');
      expect(home.includes('vac-grid--8'), 'клас сітки на 4 колонки лише для 8').toBe(shown === 8);
      expect(((await (await viaMw('/vakansii/')).text()).match(/class="card vac"/g) || []).length).toBe(total);
    });
  }
  test('головна без вакансій: блоку вакансій немає', async () => {
    const h = await (await viaMw('/')).text();
    expect(h).not.toContain('id="vacancies"');
    expect(h).not.toContain('class="card vac"');
  });
  test('/vakansii/ без вакансій: повідомлення і кнопка заявки', async () => {
    const h = await (await viaMw('/vakansii/')).text();
    expect(h).toContain('vac-empty');
    expect(h).toContain('data-lead="jobs-empty"');
  });
  test('/ru/vakansii/: російські картки', async () => {
    await add();
    const h = await (await viaMw('/ru/vakansii/')).text();
    expect(h).toContain('href="/ru/vakansii/sklad-hermes-konin-zhaganski/"');
  });
  test('sitemap: активні вакансії додано, приховані — ні', async () => {
    await add(); await add({ status: 'hidden', uk: { ...sampleInput().uk, title: 'Прихована' } });
    const x = await (await viaMw('/sitemap.xml')).text();
    expect(x).toContain('/vakansii/sklad-hermes-konin-zaganski/</loc>');
    expect(x).not.toContain('prykhovana');
    expect(x).not.toContain('<!--VACANCIES-->');
  });
  test('службові шаблони публічно → 404', async () => {
    expect((await viaMw('/vakansii/_tpl/')).status).toBe(404);
  });
});
