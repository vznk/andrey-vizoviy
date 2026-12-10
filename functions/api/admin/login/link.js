// GET /api/admin/login/link?c=…: одноразове посилання на вхід у браузері (з бота або з адмінки в Telegram).
import { useLoginLink } from '../../../_lib/bot.js';

export async function onRequestGet({ request, env }) {
  const set = await useLoginLink(env, new URL(request.url).searchParams.get('c'));
  if (!set) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  const headers = new Headers({ Location: '/admin/', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  for (const c of set) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}
