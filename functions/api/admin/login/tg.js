// POST /api/admin/login/tg: вхід у міні-застосунку Telegram (кнопка «Адмін панель» у боті).
import { json, readJson } from '../../../_lib/http.js';
import { createSession } from '../../../_lib/auth.js';
import { verifyInitData } from '../../../_lib/bot.js';

export async function onRequestPost({ request, env }) {
  const b = (await readJson(request)) || {};
  const user = await verifyInitData(env, b.initData);
  if (!user) return json({ ok: false, error: 'forbidden' }, 403);
  const headers = new Headers({ 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
  for (const c of await createSession(env, user.id, user.name)) headers.append('Set-Cookie', c);
  return new Response(JSON.stringify({ ok: true, name: user.name }), { status: 200, headers });
}
