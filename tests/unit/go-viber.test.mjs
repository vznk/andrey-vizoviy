// /go/viber/<номер>: сторінка, що одразу відкриває чат у Viber (кнопки Telegram не приймають viber://).
import { test, expect } from 'vitest';
import { onRequestGet } from '../../functions/go/viber/[phone].js';

const get = (phone) => onRequestGet({ params: { phone }, request: new Request(`https://site.test/go/viber/${phone}`) });

test('правильний номер → сторінка з переходом на viber://chat із номером', async () => {
  const r = await get('380671234567');
  expect(r.status).toBe(200);
  expect(r.headers.get('X-Robots-Tag')).toContain('noindex');
  const html = await r.text();
  expect(html).toContain('viber://chat?number=%2B380671234567');
  expect(html).toContain('Відкрити Viber');
});
for (const bad of ['abc', '123', '3806712345671234567', '380<script>']) {
  test(`невірний номер «${bad}» → 404`, async () => {
    expect((await get(bad)).status).toBe(404);
  });
}
