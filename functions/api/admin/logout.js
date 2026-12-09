import { json, cookie, readJson } from '../../_lib/http.js';
import { logout, SESSION_COOKIE } from '../../_lib/auth.js';

export async function onRequestPost({ request, env }) {
  const b = (await readJson(request)) || {};
  await logout(env, request, !!b.all);
  return json({ ok: true }, 200, { 'Set-Cookie': cookie(SESSION_COOKIE, '', 0) });
}
