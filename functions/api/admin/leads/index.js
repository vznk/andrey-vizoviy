// GET /api/admin/leads?status=&q= — заявки з сайту, новіші зверху.
import { json } from '../../../_lib/http.js';
import { listLeads } from '../../../_lib/leads.js';

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url).searchParams;
  return json({ ok: true, ...(await listLeads(env.DB, { status: u.get('status') || '', q: u.get('q') || '' })) });
}
