// GET /go/viber/<номер>: одразу відкриває чат у Viber з людиною із заявки.
// Кнопки під повідомленням у Telegram приймають лише https://, тому viber:// відкриваємо через цю сторінку.
export function onRequestGet({ params }) {
  const phone = String(params.phone || '');
  if (!/^\d{10,15}$/.test(phone)) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const link = `viber://chat?number=%2B${phone}`;
  const html = `<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Viber</title>
<style>body{font:18px system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:90vh;gap:16px;margin:0}
a{background:#7360f2;color:#fff;padding:14px 28px;border-radius:12px;text-decoration:none;font-weight:600}</style></head>
<body><p>+${phone}</p><a href="${link}">Відкрити Viber</a>
<script>location.href=${JSON.stringify(link)};</script></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
}
