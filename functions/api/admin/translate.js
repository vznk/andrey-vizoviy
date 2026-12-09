// Переклад UA → RU через DeepL. Перекладаємо лише текст; числа й дати не надсилаємо.
import { json, readJson } from '../../_lib/http.js';
import { TEXT_FIELDS, LIST_FIELDS } from '../../_lib/vacancies.js';

export async function onRequestPost({ request, env }) {
  if (!env.DEEPL_KEY) return json({ ok: false, error: 'no_key', message: 'Переклад ще не підключено: потрібен ключ DeepL у налаштуваннях Cloudflare.' }, 501);
  const b = await readJson(request);
  if (!b || !b.uk) return json({ ok: false, error: 'bad_request' }, 400);
  const uk = b.uk, rates = Array.isArray(b.rates) ? b.rates : [];
  const items = []; // [шлях, текст]
  for (const f of TEXT_FIELDS) if (typeof uk[f] === 'string' && uk[f].trim()) items.push([[f], uk[f].trim()]);
  for (const f of LIST_FIELDS) (Array.isArray(uk[f]) ? uk[f] : []).forEach((t, i) => { if (typeof t === 'string' && t.trim()) items.push([[f, i], t.trim()]); });
  rates.forEach((r, i) => { if (r && typeof r.uk === 'string' && r.uk.trim()) items.push([['rates', i], r.uk.trim()]); });
  const ru = {}; for (const f of LIST_FIELDS) ru[f] = [];
  const outRates = rates.map(() => '');
  if (!items.length) return json({ ok: true, ru, rates: outRates });
  const host = env.DEEPL_KEY.endsWith(':fx') ? 'api-free.deepl.com' : 'api.deepl.com';
  let data;
  try {
    const r = await fetch(`https://${host}/v2/translate`, {
      method: 'POST',
      headers: { Authorization: `DeepL-Auth-Key ${env.DEEPL_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: items.map((x) => x[1]), source_lang: 'UK', target_lang: 'RU', preserve_formatting: true }),
    });
    if (!r.ok) { console.error('deepl_error', r.status); return json({ ok: false, error: 'deepl', message: 'Сервіс перекладу не відповів. Спробуйте пізніше.' }, 502); }
    data = await r.json();
  } catch (e) { console.error('deepl_fetch', String(e)); return json({ ok: false, error: 'deepl' }, 502); }
  items.forEach(([path], i) => {
    const t = (data.translations[i] || {}).text || '';
    if (path[0] === 'rates') outRates[path[1]] = t;
    else if (path.length === 2) ru[path[0]][path[1]] = t;
    else ru[path[0]] = t;
  });
  for (const f of LIST_FIELDS) ru[f] = ru[f].filter((x) => x !== undefined);
  return json({ ok: true, ru, rates: outRates });
}
