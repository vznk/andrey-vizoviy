// Адміни: список (власники з ADMIN_TG_IDS + додані) і запрошення нового.
import { json } from '../../../_lib/http.js';
import { admins } from '../../../_lib/auth.js';
import { createInvite } from '../../../_lib/bot.js';

export async function onRequestGet({ env, data }) {
  const rows = (await env.DB.prepare('SELECT * FROM admins ORDER BY created_at').all()).results || [];
  const nameOf = async (id) => (await env.DB.prepare('SELECT name FROM sessions WHERE tg_id = ? ORDER BY created_at DESC LIMIT 1').bind(id).first('name')) || '';
  const byId = {};
  for (const r of rows) byId[r.tg_id] = r;
  const owners = admins(env);
  const items = [];
  for (const id of owners) items.push({ tg_id: id, name: (await nameOf(id)) || 'Власник', owner: true, created_at: '', added_by: '' });
  for (const r of rows) {
    if (owners.includes(r.tg_id)) continue;
    const by = byId[r.added_by] ? byId[r.added_by].name : (await nameOf(r.added_by));
    items.push({ tg_id: r.tg_id, name: r.name, owner: false, created_at: r.created_at, added_by: by || r.added_by });
  }
  items.forEach((x) => { x.me = x.tg_id === data.user.tg_id; });
  return json({ ok: true, items });
}

export async function onRequestPost({ env, data }) {
  const inv = await createInvite(env, data.user.tg_id);
  return json({ ok: true, ...inv }, 201);
}
