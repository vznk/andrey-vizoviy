// Захист /api/admin/*: зміни лише з нашого сайту (Origin), усе крім входу — лише з сесією.
import { json } from '../../_lib/http.js';
import { sessionUser } from '../../_lib/auth.js';

export async function onRequest(context) {
  const { request, env, data } = context;
  const url = new URL(request.url);
  if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('Origin') !== url.origin) {
    return json({ ok: false, error: 'origin' }, 403);
  }
  if (url.pathname.startsWith('/api/admin/login/')) return context.next();
  const user = await sessionUser(env, request);
  if (!user) return json({ ok: false, error: 'auth' }, 401);
  data.user = user;
  return context.next();
}
