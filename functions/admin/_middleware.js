// /admin стороннім не видно (SPEC 2026-12-10): без сесії, мітки «свій пристрій» або ключа міні-застосунку — 404.
import { getCookie } from '../_lib/http.js';
import { sessionUser, deviceMark, appKey, DEVICE_COOKIE } from '../_lib/auth.js';

async function notFound(env, request) {
  let body = 'Not found', type = 'text/plain; charset=utf-8';
  try {
    if (env.ASSETS) { const r = await env.ASSETS.fetch(new URL('/404.html', request.url)); if (r.ok) { body = await r.text(); type = 'text/html; charset=utf-8'; } }
  } catch { /* лишаємо простий текст */ }
  return new Response(body, { status: 404, headers: { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

export async function onRequest(context) {
  const { request, env } = context;
  const mark = await deviceMark(env);
  if (mark && getCookie(request, DEVICE_COOKIE) === mark) return context.next();
  if (env.DB && (await sessionUser(env, request))) return context.next();
  const key = await appKey(env);
  if (key && new URL(request.url).searchParams.get('app') === key) {
    const res = await context.next();
    const out = new Response(res.body, res);
    out.headers.append('Set-Cookie', `${DEVICE_COOKIE}=${mark}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`);
    return out;
  }
  return notFound(env, request);
}
