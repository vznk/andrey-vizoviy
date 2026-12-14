// 1) Службові файли репозиторію не віддаємо (на Cloudflare Pages `_redirects` з кодом 404 не працює).
// 2) У списки вакансій і sitemap підставляємо активні вакансії з бази.
import { publicList } from './_lib/vacancies.js';
import { cardHtml, sitemapXml, filtersHtml, itemListLd, listSeo } from './_lib/render.js';
import { todayKyiv } from './_lib/http.js';
import { ensureSchema } from './_lib/schema.js';
import { needsSetup, setupBot } from './_lib/bot.js';

// 3) Після оновлення сайту перший запит на основний домен сам вмикає вебхук бота й кнопки «Адмін панель».
const PROD = 'andriy-vizoviy.com.ua';
let botChecked = false;
function botSetup(env, url, waitUntil) {
  if (botChecked || url.hostname !== PROD || !env.TG_BOT_TOKEN || !env.DB) return;
  botChecked = true;
  const job = needsSetup(env, url.origin)
    .then((need) => (need ? setupBot(env, url.origin) : true))
    .then((ok) => { if (!ok) botChecked = false; })
    .catch((e) => { botChecked = false; console.error('tg_setup', String(e)); });
  if (waitUntil) waitUntil(job);
}

const BLOCK = [/^\/tools\//, /^\/tests\//, /^\/functions\//, /^\/migrations\//, /^\/node_modules\//, /\/_tpl\//, /^\/package(-lock)?\.json$/, /^\/[\w.-]+\.config\.(js|mjs|cjs)$/, /^\/[\w-]+\.md$/i, /^\/wrangler\.(toml|json)$/];
// 4) Короткі посилання для соцмереж: людина бачить /yt, а сайт запам'ятовує джерело через utm_source.
const SHORT = { '/yt': '/?utm_source=YouTube', '/ru/yt': '/ru/?utm_source=YouTube' };
const LISTS = { '/': 'uk', '/index.html': 'uk', '/ru/': 'ru', '/ru/index.html': 'ru', '/vakansii/': 'uk', '/vakansii/index.html': 'uk', '/ru/vakansii/': 'ru', '/ru/vakansii/index.html': 'ru' };
const EMPTY = {
  uk: { h: 'Нові вакансії з’являться найближчим часом', p: 'Залиште заявку, і я підберу роботу під вас, щойно з’явиться відповідна вакансія.', b: 'Залишити заявку' },
  ru: { h: 'Новые вакансии появятся в ближайшее время', p: 'Оставьте заявку, и я подберу работу под вас, как только появится подходящая вакансия.', b: 'Оставить заявку' },
};

async function activeVacancies(env) {
  if (!env.DB) return [];
  try { return await publicList(env.DB, todayKyiv()); } catch (e) { console.error('vacancies_db', String(e)); return []; }
}

export async function onRequest({ request, next, env = {}, waitUntil }) {
  const url = new URL(request.url), path = url.pathname;
  if (BLOCK.some((re) => re.test(path))) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const short = SHORT[path.replace(/\/$/, '').toLowerCase()];
  if (short) return Response.redirect(url.origin + short, 302);

  if (env.DB) {
    try { await ensureSchema(env.DB); } catch (e) { console.error('schema', String(e)); }
    botSetup(env, url, waitUntil);
  }

  const L = LISTS[path];
  const isSitemap = path === '/sitemap.xml';
  if (!L && !isSitemap) return next();

  const res = await next();
  if (!res.ok) return res;
  const text = await res.text();
  const list = await activeVacancies(env);
  let out;
  if (isSitemap) {
    out = text.replace('<!--VACANCIES-->', sitemapXml(list, 'https://andriy-vizoviy.com.ua'));
  } else if (list.length) {
    // На головній 6 найсвіжіших; якщо вакансій 8 і більше — 8 (на ПК 4 колонки). Рішення 2026-12-10.
    const isHome = /<!--VAC_SECTION-->/.test(text);
    const today = todayKyiv();
    const shown = isHome ? list.slice(0, list.length >= 8 ? 8 : 6) : list;
    const src = isHome && shown.length === 8 ? text.replace('<div class="grid"><!--VACANCIES-->', '<div class="grid vac-grid--8"><!--VACANCIES-->') : text;
    out = src.replace('<!--VACANCIES-->', shown.map((v) => cardHtml(v, L, today)).join('')).replace(/<!--\/?VAC_SECTION-->/g, '');
    if (!isHome) {
      const seo = listSeo(list, L);
      out = out.replace('<!--VAC_FILTERS-->', filtersHtml(list, L))
        .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*(")/g, (m, a, b) => a + seo.desc.replace(/"/g, '&quot;') + b)
        .replace('</head>', `<script type="application/ld+json">${JSON.stringify(itemListLd(list, L, 'https://andriy-vizoviy.com.ua')).replace(/</g, '\\u003c')}</script>\n</head>`);
    }
  } else if (/<!--VAC_SECTION-->/.test(text)) {
    out = text.replace(/<!--VAC_SECTION-->[\s\S]*?<!--\/VAC_SECTION-->/, '');
  } else {
    const e = EMPTY[L];
    out = text.replace('<!--VACANCIES-->', `<div class="card vac-empty"><h3>${e.h}</h3><p>${e.p}</p><button class="btn btn--navy" type="button" data-lead="jobs-empty">${e.b}</button></div>`);
  }
  const headers = new Headers(res.headers);
  headers.set('Cache-Control', 'no-cache');
  headers.delete('Content-Length');
  headers.delete('ETag');
  return new Response(out, { status: res.status, headers });
}
