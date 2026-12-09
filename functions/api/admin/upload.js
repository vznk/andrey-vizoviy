// Фото вакансії: браузер уже стиснув його до webp; тут лише перевірка й збереження в KV.
import { json } from '../../_lib/http.js';

const TYPES = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
const MAX = 2 * 1024 * 1024;

export async function onRequestPost({ request, env }) {
  const type = (request.headers.get('Content-Type') || '').split(';')[0].trim();
  if (!TYPES[type]) return json({ ok: false, error: 'type' }, 415);
  if (Number(request.headers.get('Content-Length') || 0) > MAX) return json({ ok: false, error: 'size' }, 413);
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX) return json({ ok: false, error: 'size' }, 413);
  if (!body.byteLength) return json({ ok: false, error: 'empty' }, 400);
  const key = `v/${crypto.randomUUID()}.${TYPES[type]}`;
  await env.PHOTOS.put(key, body, { metadata: { type } });
  return json({ ok: true, key }, 201);
}
