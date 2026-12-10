// Критерій 1 (адмінка, 2026-12-10): партнери — окремий список, видно лише в адмінці.
import { describe, test, expect, beforeEach } from 'vitest';
import { makeD1, makeKV } from './d1shim.mjs';
import { sampleInput } from './fixtures.mjs';
import * as guard from '../../functions/api/admin/_middleware.js';
import * as list from '../../functions/api/admin/partners/index.js';
import * as one from '../../functions/api/admin/partners/[id].js';
import { createVacancy, getVacancy } from '../../functions/_lib/vacancies.js';

const ORIGIN = 'https://site.test';
let env;
beforeEach(() => { env = { DB: makeD1(), PHOTOS: makeKV(), ADMIN_TG_IDS: '111' }; });

const req = (path, method = 'GET', body) => new Request(ORIGIN + path, {
  method, headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
});
const ctx = (request, params = {}) => ({ request, env, params, data: { user: { tg_id: '111' } }, next: async () => new Response('next') });
const getList = async () => (await (await list.onRequestGet(ctx(req('/api/admin/partners')))).json()).items;
const create = (body) => list.onRequestPost(ctx(req('/api/admin/partners', 'POST', body)));
const vac = (partner, title = 'Склад') => { const v = sampleInput({ partner }); v.uk = { ...v.uk, title }; return createVacancy(env.DB, v); };

describe('API партнерів', () => {
  test('без входу — 401', async () => {
    const r = await guard.onRequest({ request: new Request(ORIGIN + '/api/admin/partners'), env, data: {}, next: async () => new Response('next') });
    expect(r.status).toBe(401);
  });

  test('створення, список за абеткою з кількістю вакансій', async () => {
    const r = await create({ name: 'Альфа Логістик', contact: 'Марек', phone: '+48 500 100 200', note: 'платять 10-го' });
    expect(r.status).toBe(201);
    expect((await r.json()).id).toBeGreaterThan(0);
    await create({ name: 'Бета' });
    await vac('Альфа Логістик', 'Склад 1');
    await vac('Альфа Логістик', 'Склад 2');
    const items = await getList();
    expect(items.map((p) => p.name)).toEqual(['Альфа Логістик', 'Бета']);
    expect(items[0]).toMatchObject({ contact: 'Марек', phone: '+48 500 100 200', note: 'платять 10-го', vacancies: 2 });
    expect(items[1].vacancies).toBe(0);
  });

  test('без назви — 400; дубль без урахування регістру — 409', async () => {
    expect((await create({ name: '  ' })).status).toBe(400);
    expect((await create({ name: 'Альфа' })).status).toBe(201);
    const d = await create({ name: 'альфа' });
    expect(d.status).toBe(409);
    expect((await d.json()).error).toBe('duplicate');
  });

  test('перейменування оновлює назву у вакансіях', async () => {
    const { id } = await (await create({ name: 'Стара назва' })).json();
    const vid = await vac('Стара назва');
    const r = await one.onRequestPut(ctx(req(`/api/admin/partners/${id}`, 'PUT', { name: 'Нова назва', contact: 'Ян' }), { id: String(id) }));
    expect(r.status).toBe(200);
    expect((await getVacancy(env.DB, vid)).partner).toBe('Нова назва');
    expect((await getList())[0]).toMatchObject({ name: 'Нова назва', contact: 'Ян', vacancies: 1 });
  });

  test('видалити партнера з вакансіями не можна; без вакансій — можна', async () => {
    const { id } = await (await create({ name: 'Зайнятий' })).json();
    await vac('Зайнятий'); await vac('Зайнятий', 'Склад 2');
    const r = await one.onRequestDelete(ctx(req(`/api/admin/partners/${id}`, 'DELETE'), { id: String(id) }));
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: 'in_use', count: 2 });
    const { id: free } = await (await create({ name: 'Вільний' })).json();
    expect((await one.onRequestDelete(ctx(req(`/api/admin/partners/${free}`, 'DELETE'), { id: String(free) }))).status).toBe(200);
    expect((await getList()).map((p) => p.name)).toEqual(['Зайнятий']);
  });

  test('партнери, вписані у вакансії текстом, з’являються у списку самі (без дублів)', async () => {
    await vac('Inditex Polska'); await vac('Inditex Polska', 'Склад 2'); await vac('');
    expect((await create({ name: 'inditex polska' })).status).toBe(201);  // той самий партнер іншим регістром
    const items = await getList();
    expect(items).toHaveLength(1);
    expect(items[0].vacancies).toBe(2);
  });

  test('неіснуючий партнер — 404', async () => {
    expect((await one.onRequestPut(ctx(req('/api/admin/partners/999', 'PUT', { name: 'X' }), { id: '999' }))).status).toBe(404);
    expect((await one.onRequestDelete(ctx(req('/api/admin/partners/999', 'DELETE'), { id: '999' }))).status).toBe(404);
  });
});
