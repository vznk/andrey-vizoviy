// PATCH /api/admin/leads/:id {status, note}; DELETE /api/admin/leads/:id.
import { json, readJson } from '../../../_lib/http.js';
import { updateLead } from '../../../_lib/leads.js';

export async function onRequestPatch({ request, env, params }) {
  const b = await readJson(request);
  if (!b) return json({ ok: false, error: 'bad_json' }, 400);
  const code = await updateLead(env.DB, Number(params.id), b);
  return json({ ok: code === 200 }, code);
}

export async function onRequestDelete({ env, params }) {
  const r = await env.DB.prepare('DELETE FROM leads WHERE id = ?').bind(Number(params.id)).run();
  return json({ ok: !!(r.meta && r.meta.changes) }, r.meta && r.meta.changes ? 200 : 404);
}
