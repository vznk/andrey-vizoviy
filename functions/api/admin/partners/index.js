import { json, readJson } from '../../../_lib/http.js';
import { listPartners, createPartner } from '../../../_lib/partners.js';

export async function onRequestGet({ env }) {
  return json({ ok: true, items: await listPartners(env.DB) });
}

export async function onRequestPost({ request, env }) {
  const b = await readJson(request);
  if (!b) return json({ ok: false, error: 'bad_json' }, 400);
  const r = await createPartner(env.DB, b);
  if (r.error === 'name') return json({ ok: false, error: 'name', errors: { name: 'Вкажіть назву' } }, 400);
  if (r.error === 'duplicate') return json({ ok: false, error: 'duplicate' }, 409);
  return json({ ok: true, id: r.id }, 201);
}
