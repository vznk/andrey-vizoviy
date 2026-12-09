// Вхід лише для автотестів на локальному комп’ютері. На Cloudflare змінної E2E_LOGIN_TOKEN немає,
// а хост ніколи не localhost, тому там цей адрес завжди відповідає 404.
import { json, readJson } from '../../../_lib/http.js';
import { admins, randomToken, sha256, SESSION_AGE, SESSION_COOKIE } from '../../../_lib/auth.js';

const LOCAL = new Set(['localhost', '127.0.0.1']);

export async function onRequestPost({ request, env }) {
  const nf = () => new Response('Not found', { status: 404 });
  if (!env.E2E_LOGIN_TOKEN || !LOCAL.has(new URL(request.url).hostname)) return nf();
  const b = await readJson(request);
  if (!b || b.token !== env.E2E_LOGIN_TOKEN) return nf();
  const id = admins(env)[0];
  if (!id) return nf();
  const token = randomToken(32), now = Date.now();
  await env.DB.prepare('INSERT INTO sessions (token_hash, tg_id, name, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(await sha256(token), id, 'Автотест', new Date(now).toISOString(), new Date(now + SESSION_AGE * 1000).toISOString()).run();
  return json({ ok: true }, 200, { 'Set-Cookie': `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_AGE}` });
}
