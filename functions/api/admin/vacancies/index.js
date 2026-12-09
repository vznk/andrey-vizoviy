import { json, readJson, todayKyiv } from '../../../_lib/http.js';
import { listVacancies, createVacancy } from '../../../_lib/vacancies.js';

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const items = await listVacancies(env.DB, { status: u.searchParams.get('status') || '', q: (u.searchParams.get('q') || '').trim() }, todayKyiv());
  return json({ ok: true, items });
}

export async function onRequestPost({ request, env }) {
  const b = await readJson(request);
  if (!b) return json({ ok: false, error: 'bad_json' }, 400);
  try {
    return json({ ok: true, id: await createVacancy(env.DB, b) }, 201);
  } catch (e) {
    if (e.errors) return json({ ok: false, errors: e.errors }, 400);
    throw e;
  }
}
