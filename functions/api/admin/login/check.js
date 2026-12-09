import { json } from '../../../_lib/http.js';
import { checkLogin } from '../../../_lib/auth.js';

export async function onRequestGet({ request, env }) {
  const code = new URL(request.url).searchParams.get('code') || '';
  const r = await checkLogin(env, request, code);
  const headers = new Headers({ 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
  for (const c of r.setCookie || []) headers.append('Set-Cookie', c);
  return new Response(JSON.stringify({ status: r.status, name: r.name || '' }), { status: r.http, headers });
}
