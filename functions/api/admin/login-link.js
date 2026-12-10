// POST /api/admin/login-link: «Відкрити в браузері» з адмінки в Telegram — одноразове посилання на 5 хвилин.
import { json } from '../../_lib/http.js';
import { createLoginLink } from '../../_lib/bot.js';

export async function onRequestPost({ request, env, data }) {
  const url = await createLoginLink(env, data.user.tg_id, data.user.name, new URL(request.url).origin);
  return json({ ok: true, url });
}
