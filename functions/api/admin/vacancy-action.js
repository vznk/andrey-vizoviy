// Дії зі списку: змінити статус, скопіювати.
import { json, readJson } from '../../_lib/http.js';
import { setStatus, copyVacancy } from '../../_lib/vacancies.js';

export async function onRequestPost({ request, env }) {
  const b = await readJson(request);
  const id = Number(b && b.id);
  if (!id) return json({ ok: false, error: 'bad_request' }, 400);
  if (b.action === 'status') return (await setStatus(env.DB, id, b.status)) ? json({ ok: true }) : json({ ok: false, error: 'not_found' }, 404);
  if (b.action === 'copy') {
    const nid = await copyVacancy(env.DB, id);
    return nid ? json({ ok: true, id: nid }, 201) : json({ ok: false, error: 'not_found' }, 404);
  }
  return json({ ok: false, error: 'bad_action' }, 400);
}
