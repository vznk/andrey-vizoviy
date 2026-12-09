// POST /api/lead: заявка з форми сайту → повідомлення в Telegram-групу.
// Секрети Cloudflare: TG_BOT_TOKEN, TG_CHAT_ID; TURNSTILE_SECRET (коли увімкнемо Turnstile).

const CONTACT = { call: 'Дзвінок', telegram: 'Telegram', viber: 'Viber' };
const INTEREST = { work: 'Робота', work_visa: 'Робота й віза', visa: 'Лише віза', other: 'Інше' };
const LANG = { uk: 'UA', ru: 'RU' };
const DOCS = { biometric: 'Біометрія', visa: 'Віза' };
const FORM = { header: 'кнопка в шапці', hero: 'головний екран', inline: 'форма на сторінці', vacancy: 'сторінка вакансії', dock: 'нижня панель', menu: 'меню', cta: 'блок «Готові поїхати?»', 'jobs-empty': 'порожній список вакансій' };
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

const ICON = { work: '💼', work_visa: '💼🛂', visa: '🛂', other: '❓' };

function message(d, origin) {
  const phone = normPhone(d.phone);
  const pageUrl = origin + (d.page || '/');
  const where = [`Звідки: <b>${d.source ? esc(d.source) : 'не визначено'}</b>`];
  if (d.form) where.push(FORM[d.form]);
  const lines = [
    `🕒 <b>${kyivTime()}</b>`,
    `🔥 <b>Нова заявка</b> · ${ICON[d.interest]} <b>${INTEREST[d.interest]}</b>`,
    '',
    `👤 <b>${d.name ? esc(d.name) : 'Без імені'}</b>`,
    `📞 ${phone}`,
    `💬 Зручно: <b>${CONTACT[d.contact]}</b>`,
  ];
  if (d.docs) lines.push(`🪪 Документи: ${DOCS[d.docs]}`);
  if (d.vacancy) lines.push(`📌 Вакансія: <a href="${esc(pageUrl)}">${esc(d.vacancy)}</a>`);
  lines.push('', `📍 ${where.join(' · ')}`, `🌐 <a href="${esc(pageUrl)}">${esc(d.page || '/')}</a> · ${LANG[d.lang]}`);
  const kb = [];
  if (d.contact === 'telegram') kb.push([{ text: '✈️ Написати в Telegram', url: `https://t.me/${phone}` }]);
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

  const m = message(d, new URL(request.url).origin);
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: env.TG_CHAT_ID, text: m.text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
        ...(m.keyboard.length ? { reply_markup: { inline_keyboard: m.keyboard } } : {}),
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
