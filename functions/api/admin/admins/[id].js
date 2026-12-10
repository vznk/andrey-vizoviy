// DELETE /api/admin/admins/:id — прибрати адміна: його сесії закриваються, кнопка в боті зникає.
import { json } from '../../../_lib/http.js';
import { isOwner } from '../../../_lib/auth.js';
import { resetMenuButton } from '../../../_lib/bot.js';

export async function onRequestDelete({ env, params, data }) {
  const id = String(params.id || '');
  if (isOwner(env, id)) return json({ ok: false, error: 'owner' }, 400);
  if (id === data.user.tg_id) return json({ ok: false, error: 'self' }, 400);
  const r = await env.DB.prepare('DELETE FROM admins WHERE tg_id = ?').bind(id).run();
  if (!r.meta || !r.meta.changes) return json({ ok: false, error: 'not_found' }, 404);
  await env.DB.prepare('DELETE FROM sessions WHERE tg_id = ?').bind(id).run();
  await resetMenuButton(env, id);
  return json({ ok: true });
}
