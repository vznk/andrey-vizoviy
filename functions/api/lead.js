// POST /api/lead: заявка з форми сайту → база (вкладка «Заявки» в адмінці) і повідомлення в Telegram-групу.
// Секрети Cloudflare: TG_BOT_TOKEN, TG_CHAT_ID; TURNSTILE_SECRET (коли увімкнемо Turnstile).

import { CONTACT, INTEREST, LANG, DOCS, FORM, saveLead } from '../_lib/leads.js';
const MAX_BODY = 8000;

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const str = (v) => (typeof v === 'string' ? v.trim() : '');

function validate(b) {
  const d = {
    name: str(b.name), phone: str(b.phone), contact: str(b.contact) || 'call', interest: str(b.interest) || 'work',
    vacancy: str(b.vacancy), source: str(b.source).slice(0, 60), form: FORM[b.form] ? b.form : '', docs: str(b.docs), lang: LANG[b.lang] ? b.lang : 'uk', page: str(b.page).slice(0, 200),
  };
  const digits = d.phone.replace(/\D/g, '');
  if (!/^[+\d\s()\-]+$/.test(d.phone) || digits.length < 10 || digits.length > 15) return null;
  if (!CONTACT[d.contact] || !INTEREST[d.interest]) return null;
  if (d.docs && !DOCS[d.docs]) return null;
  if (d.name.length > 80 || d.vacancy.length > 200) return null;
  return d;
}

function kyivTime(date = new Date()) {
  return new Intl.DateTimeFormat('uk-UA', { timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
}

// Номер без пробілів у міжнародному форматі: Telegram сам робить його клікабельним.
function normPhone(p) {
  const d = p.replace(/\D/g, '');
  if (d.startsWith('380')) return '+' + d;
  if (d.length === 10 && d.startsWith('0')) return '+38' + d;
  return '+' + d;
}

// Розділ сайту, з якого прийшла заявка (рішення 2026-12-14). Шляхи як у tools/content/pages.py.
const SECTIONS = [
  ['🛂', 'Віза', ['/robocha-viza/', '/rabochaya-viza/']],
  ['📖', 'Блог', ['/blog/', '/videoveryfikatsiya-na-vizu/', '/videoverifikatsiya-na-vizu/', '/dokumenty-na-robochu-vizu/', '/dokumenty-na-rabochuyu-vizu/',
    '/vidkryty-vizu-perebuvaiuchy-za-kordonom/', '/otkryt-vizu-nakhodyas-za-granitsei/', '/vyizd-z-polshchi-pislia-podachi-na-kartu-pobytu/', '/vyezd-iz-polshi-posle-podachi-na-kartu-pobyta/']],
  ['💼', 'Вакансії', ['/vakansii/']],
  ['💼', 'Робота в Польщі', ['/robota-v-polshchi/', '/rabota-v-polshe/']],
  ['🏠', 'Головна', ['/']],
  ['📞', 'Контакти', ['/kontakty/']],
  ['👋', 'Про нас', ['/pro-nas/', '/o-nas/']],
  ['⭐', 'Відгуки', ['/vidhuky/', '/otzyvy/']],
];

function sectionLine(d, pageUrl) {
  const path = (d.page || '/').split(/[?#]/)[0].replace(/^\/ru(?=\/)/, '') || '/';
  if (d.vacancy || /^\/vakansii\/[^/]+\/?$/.test(path)) {
    return d.vacancy ? `💼 <b>Вакансія:</b> <a href="${esc(pageUrl)}">${esc(d.vacancy)}</a>` : '💼 <b>Вакансія</b>';
  }
  const s = SECTIONS.find(([, , paths]) => paths.includes(path));
  return s ? `${s[0]} <b>${s[1]}</b>` : '🌐 <b>Сайт</b>';
}

// Назва форми так, як її бачить людина на сайті (рішення 2026-12-22). Місце кнопки лишається в рядку «Звідки».
const FORM_TITLE = { hero: 'Підібрати вакансію', inline: 'Не знаєте, з чого почати?' };
function formLine(d) {
  if (!d.form) return [];
  const title = d.vacancy ? 'Забронювати місце' : FORM_TITLE[d.form] || 'Залишити заявку';
  return [`📝 Форма: <b>«${title}»</b>`];
}

function message(d, origin) {
  const phone = normPhone(d.phone);
  const pageUrl = origin + (d.page || '/');
  const where = [`Звідки: <b>${d.source ? esc(d.source) : 'не визначено'}</b>`];
  if (d.form) where.push(FORM[d.form]);
  const lines = [
    `🔥 <b>Нова заявка</b> · 🕒 <b>${kyivTime()}</b>`,
    sectionLine(d, pageUrl),
    ...formLine(d),
    '',
    `👤 <b>${d.name ? esc(d.name) : 'Без імені'}</b>`,
    `📞 ${phone}`,
    `💬 Зручно: <b>${CONTACT[d.contact]}</b>`,
  ];
  // «Робота» стоїть за замовчуванням, тож пишемо лише те, що людина обрала сама.
  if (d.interest !== 'work') lines.push(`🎯 Цікавить: <b>${INTEREST[d.interest]}</b>`);
  if (d.docs) lines.push(`🪪 Документи: ${DOCS[d.docs]}`);
  lines.push('', `📍 ${where.join(' · ')}`, `🌐 <a href="${esc(pageUrl)}">${esc(d.page || '/')}</a> · ${LANG[d.lang]}`);
  // Під кожною заявкою обидві кнопки в один ряд. Viber через /go/viber/, бо кнопка Telegram не приймає viber://.
  const kb = [[
    { text: '✈️ Telegram', url: `https://t.me/${phone}` },
    { text: '💜 Viber', url: `${origin}/go/viber/${phone.slice(1)}` },
  ]];
  return { text: lines.join('\n'), keyboard: kb };
}

async function turnstileOk(secret, token, ip) {
  if (!token) return false;
  const body = new URLSearchParams();
  body.append('secret', secret);
  body.append('response', String(token));
  if (ip) body.append('remoteip', ip);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    return (await r.json()).success === true;
  } catch { return false; }
}

export async function onRequestPost({ request, env }) {
  if (!env.TG_BOT_TOKEN || !env.TG_CHAT_ID) return json({ ok: false, error: 'not_configured' }, 500);

  let b;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return json({ ok: false, error: 'too_large' }, 400);
    b = JSON.parse(raw);
    if (!b || typeof b !== 'object') throw new Error();
  } catch { return json({ ok: false, error: 'bad_json' }, 400); }

  // Поле-пастка: людина його не бачить. Боту відповідаємо «успіх», але нічого не надсилаємо.
  if (str(b.website)) return json({ ok: true });

  const d = validate(b);
  if (!d) return json({ ok: false, error: 'invalid' }, 400);

  if (env.TURNSTILE_SECRET && !(await turnstileOk(env.TURNSTILE_SECRET, b.ts, request.headers.get('CF-Connecting-IP')))) {
    return json({ ok: false, error: 'captcha' }, 403);
  }

  // Спершу в базу: навіть якщо Telegram недоступний, заявка не загубиться.
  if (env.DB) {
    try { await saveLead(env.DB, d, normPhone(d.phone)); } catch (e) { console.error('lead_db', String(e)); }
  }

  const m = message(d, new URL(request.url).origin);
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: env.TG_CHAT_ID, text: m.text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
        reply_markup: { inline_keyboard: m.keyboard },
      }),
    });
    const res = await r.json().catch(() => ({}));
    if (!r.ok || !res.ok) {
      // У журнал Cloudflare (без токена): код і опис помилки Telegram, напр. «chat not found».
      console.error('telegram_error', r.status, res.error_code, res.description);
      return json({ ok: false, error: 'telegram' }, 502);
    }
  } catch (e) {
    console.error('telegram_fetch', String(e));
    return json({ ok: false, error: 'telegram' }, 502);
  }

  return json({ ok: true });
}
