// POST /api/lead: заявка з форми сайту → повідомлення в Telegram-групу.
// Секрети Cloudflare: TG_BOT_TOKEN, TG_CHAT_ID; TURNSTILE_SECRET (коли увімкнемо Turnstile).

const CONTACT = { call: 'Дзвінок', telegram: 'Telegram', viber: 'Viber' };
const INTEREST = { work: 'Робота', work_visa: 'Робота й віза', visa: 'Лише віза', other: 'Інше' };
const LANG = { uk: 'UA', ru: 'RU' };
const MAX_BODY = 8000;

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const str = (v) => (typeof v === 'string' ? v.trim() : '');

function validate(b) {
  const d = {
    name: str(b.name), phone: str(b.phone), contact: str(b.contact) || 'call', interest: str(b.interest) || 'work',
    vacancy: str(b.vacancy), lang: LANG[b.lang] ? b.lang : 'uk', page: str(b.page).slice(0, 200),
  };
  const digits = d.phone.replace(/\D/g, '');
  if (!/^[+\d\s()\-]+$/.test(d.phone) || digits.length < 10 || digits.length > 15) return null;
  if (!CONTACT[d.contact] || !INTEREST[d.interest]) return null;
  if (d.name.length > 80 || d.vacancy.length > 200) return null;
  return d;
}

function kyivTime(date = new Date()) {
  return new Intl.DateTimeFormat('uk-UA', { timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
}

function message(d) {
  const lines = [
    '🆕 <b>Заявка з сайту</b>',
    '',
    `👤 ${d.name ? esc(d.name) : '<i>без імені</i>'}`,
    `📞 ${esc(d.phone)}`,
    `💬 Зв’язок: <b>${CONTACT[d.contact]}</b>`,
    `🎯 Цікавить: ${INTEREST[d.interest]}`,
  ];
  if (d.vacancy) lines.push(`💼 Вакансія: ${esc(d.vacancy)}`);
  lines.push('', `🌐 ${LANG[d.lang]} · ${esc(d.page || '/')}`, `🕒 ${kyivTime()}`);
  return lines.join('\n');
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

  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TG_CHAT_ID, text: message(d), parse_mode: 'HTML', disable_web_page_preview: true }),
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
