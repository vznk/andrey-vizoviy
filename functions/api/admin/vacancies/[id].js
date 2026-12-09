import { json, readJson, todayKyiv } from '../../../_lib/http.js';
import { getVacancy, updateVacancy, deleteVacancy } from '../../../_lib/vacancies.js';

const idOf = (params) => (/^\d+$/.test(params.id || '') ? Number(params.id) : 0);

export async function onRequestGet({ env, params }) {
  const v = await getVacancy(env.DB, idOf(params), todayKyiv());
  return v ? json({ ok: true, ...v }) : json({ ok: false, error: 'not_found' }, 404);
}

export async function onRequestPut({ request, env, params }) {
  const id = idOf(params);
  if (!(await getVacancy(env.DB, id))) return json({ ok: false, error: 'not_found' }, 404);
  const b = await readJson(request);
  if (!b) return json({ ok: false, error: 'bad_json' }, 400);
  try {
    await updateVacancy(env.DB, id, b);
    return json({ ok: true, ...(await getVacancy(env.DB, id, todayKyiv())) });
  } catch (e) {
    if (e.errors) return json({ ok: false, errors: e.errors }, 400);
    throw e;
  }
}

export async function onRequestDelete({ env, params }) {
  return (await deleteVacancy(env.DB, env.PHOTOS, idOf(params))) ? json({ ok: true }) : json({ ok: false, error: 'not_found' }, 404);
}
