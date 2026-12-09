import { json } from '../../_lib/http.js';

export async function onRequestGet({ data, env }) {
  return json({ ok: true, name: data.user.name, tg_id: data.user.tg_id, translate: !!env.DEEPL_KEY });
}
