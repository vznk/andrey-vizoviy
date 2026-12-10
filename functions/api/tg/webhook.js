// POST /api/tg/webhook: оновлення від Telegram. Приймаємо лише із секретним заголовком, який ми передали в setWebhook.
import { webhookSecret } from '../../_lib/auth.js';
import { handleUpdate } from '../../_lib/bot.js';

export async function onRequestPost({ request, env }) {
  const secret = await webhookSecret(env);
  if (!secret || request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== secret) return new Response('Forbidden', { status: 403 });
  let u;
  try { u = await request.json(); } catch { return new Response('ok'); }
  try { await handleUpdate(env, u, new URL(request.url).origin); } catch (e) { console.error('tg_update', String(e)); }
  // Завжди 200, інакше Telegram повторюватиме те саме оновлення.
  return new Response('ok');
}
