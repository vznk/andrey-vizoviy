import { json, cookie } from '../../../_lib/http.js';
import { startLogin, LOGIN_COOKIE } from '../../../_lib/auth.js';

export async function onRequestPost({ request, env }) {
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const r = await startLogin(env, ip);
  if (!r) return json({ ok: false, error: 'too_many' }, 429);
  return json({ ok: true, code: r.code, url: r.url }, 200, { 'Set-Cookie': cookie(LOGIN_COOKIE, r.browser, 600) });
}
