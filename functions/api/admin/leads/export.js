// GET /api/admin/leads/export?status=&q= — CSV для Excel / Google Таблиць (UTF-8 з BOM).
import { listLeads, leadsCsv } from '../../../_lib/leads.js';
import { todayKyiv } from '../../../_lib/http.js';

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url).searchParams;
  const { items } = await listLeads(env.DB, { status: u.get('status') || '', q: u.get('q') || '' });
  return new Response(leadsCsv(items), { headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="zayavky-${todayKyiv()}.csv"`,
    'Cache-Control': 'no-store',
  } });
}
