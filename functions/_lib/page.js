// Сторінка вакансії: шаблон зі статики (той самий дизайн) + дані з бази.
import { findBySlug, publicList } from './vacancies.js';
import { detail, esc } from './render.js';
import { sessionUser } from './auth.js';
import { todayKyiv } from './http.js';

const HTML = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' };

async function notFound(env, request) {
  const r = await env.ASSETS.fetch(new URL('/404.html', request.url));
  return new Response(r.ok ? await r.text() : 'Not found', { status: 404, headers: HTML });
}

const fill = (tpl, map) => Object.entries(map).reduce((s, [k, v]) => s.split(k).join(v), tpl);

export async function vacancyPage({ request, env, params }, L) {
  if (!env.DB) return notFound(env, request);
  const today = todayKyiv();
  const found = await findBySlug(env.DB, L, String(params.slug || ''), today);
  if (!found) return notFound(env, request);
  const v = found.vacancy;
  // Неактивну бачить лише адмін (кнопка «Переглянути» в адмінці).
  if (v.status === 'inactive' && !(await sessionUser(env, request))) return notFound(env, request);
  const others = v.status === 'active' ? await publicList(env.DB, today) : [];
  const p = detail(v, L, others, 'https://andriy-vizoviy.com.ua', today);
  const tplRes = await env.ASSETS.fetch(new URL(L === 'ru' ? '/ru/vakansii/_tpl/' : '/vakansii/_tpl/', request.url));
  let html = await tplRes.text();
  html = p.robots ? html.replace('%%ROBOTS%%', p.robots) : html.replace(/\n\s*<meta name="robots" content="%%ROBOTS%%">/, '');
  html = fill(html, {
    '"%%LD%%"': JSON.stringify(p.ld, null, 1).replace(/</g, '\\u003c'),
    '%%BODY%%': p.body,
    '%%TITLE%%': esc(p.title),
    '%%DESC%%': esc(p.desc),
    '%%OG%%': p.og,
    '%%SLUG%%': L === 'ru' ? v.slug_ru : v.slug_uk,
    '%%PAIR%%': L === 'ru' ? v.slug_uk : v.slug_ru,
  });
  return new Response(html, { status: 200, headers: HTML });
}
