import { json, readJson } from '../../../_lib/http.js';
import { getPartner, updatePartner, deletePartner } from '../../../_lib/partners.js';

const idOf = (params) => (/^\d+$/.test(params.id || '') ? Number(params.id) : 0);
const fail = (r) => {
  if (r.error === 'not_found') return json({ ok: false, error: 'not_found' }, 404);
  if (r.error === 'name') return json({ ok: false, error: 'name', errors: { name: 'Вкажіть назву' } }, 400);
  if (r.error === 'duplicate') return json({ ok: false, error: 'duplicate' }, 409);
  if (r.error === 'in_use') return json({ ok: false, error: 'in_use', count: r.count }, 409);
  return null;
};

export async function onRequestGet({ env, params }) {
  const p = await getPartner(env.DB, idOf(params));
  return p ? json({ ok: true, ...p }) : json({ ok: false, error: 'not_found' }, 404);
}

export async function onRequestPut({ request, env, params }) {
  const b = await readJson(request);
  if (!b) return json({ ok: false, error: 'bad_json' }, 400);
  const r = await updatePartner(env.DB, idOf(params), b);
  return fail(r) || json({ ok: true });
}

export async function onRequestDelete({ env, params }) {
  const r = await deletePartner(env.DB, idOf(params));
  return fail(r) || json({ ok: true });
}
