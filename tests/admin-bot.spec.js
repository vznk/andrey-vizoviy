// SPEC «Адмінка: вхід кнопкою з бота, адміни, заявки» (2026-12-10): критерії 4, 6, 7 у браузері.
const { test, expect } = require('@playwright/test');
const { createHash, createHmac } = require('node:crypto');

const BASE = 'http://localhost:8790';
const H = { headers: { Origin: BASE } };
const h = (s) => createHash('sha256').update(s).digest('hex');
const MARK = h('dev:test').slice(0, 32), APP = h('app:test').slice(0, 20);
async function signIn(page) {
  expect((await page.request.post('/api/admin/login/dev', { data: { token: 'e2e' }, ...H })).ok()).toBe(true);
}
function initData(user) {
  const p = { auth_date: String(Math.floor(Date.now() / 1000)), query_id: 'AAE', user: JSON.stringify(user) };
  const dcs = Object.keys(p).sort().map((k) => `${k}=${p[k]}`).join('\n');
  const key = createHmac('sha256', 'WebAppData').update('test').digest();
  return new URLSearchParams({ ...p, hash: createHmac('sha256', key).update(dcs).digest('hex') }).toString();
}

test.describe('адмінка: вхід з бота, заявки, адміни', () => {
  test('4. /admin стороннім — 404; свій пристрій — сторінка входу', async ({ page }) => {
    for (const p of ['/admin/', '/admin', '/admin/admin.js']) {
      const r = await page.request.get(p, { maxRedirects: 0 });
      expect(r.status(), p).toBe(404);
    }
    const r = await page.goto('/admin/');
    expect(r.status()).toBe(404);
    await expect(page.locator('#login-btn')).toHaveCount(0);
    await page.context().addCookies([{ name: 'av_dev', value: MARK, url: BASE }]);
    await page.goto('/admin/');
    await expect(page.locator('#login-btn')).toBeVisible();
  });

  test('2. міні-застосунок Telegram: вхід без кнопок, «Відкрити в браузері» дає одноразове посилання', async ({ page }) => {
    const data = initData({ id: 111, first_name: 'Андрій' });
    await page.route('https://telegram.org/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    await page.addInitScript((d) => {
      window.Telegram = { WebApp: { initData: d, ready() {}, expand() {}, openLink(u) { window.__opened = u; } } };
    }, data);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/admin/?app=${APP}#tgWebAppData=x`);
    await expect(page.locator('.adm-tabbar')).toBeVisible();
    await expect(page.locator('#login-btn')).toHaveCount(0);
    await page.locator('.adm-tabbar a', { hasText: 'Адміни' }).click();
    await page.locator('#open-browser').click();
    await expect.poll(() => page.evaluate(() => window.__opened || '')).toMatch(/\/api\/admin\/login\/link\?c=[A-Za-z0-9_-]{20,}$/);
  });

  test('7. вкладки «Вакансії / Партнери / Заявки / Адміни» на телефоні й ПК', async ({ page }) => {
    await signIn(page);
    const names = ['Вакансії', 'Партнери', 'Заявки', 'Адміни'];
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/');
    await expect(page.locator('.adm-tabbar a')).toHaveText(names);
    const bar = await page.locator('.adm-tabbar').boundingBox();
    for (const a of await page.locator('.adm-tabbar a').all()) {
      const b = await a.boundingBox();
      expect(b.width).toBeGreaterThanOrEqual(44);
      expect(b.y).toBeGreaterThanOrEqual(bar.y - 1);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.locator('.adm-side__nav a')).toHaveText(names);
    await page.locator('.adm-side__nav a', { hasText: 'Заявки' }).click();
    await expect(page).toHaveURL(/#\/leads$/);
    await expect(page.locator('.adm-side__nav a[aria-current="page"]')).toHaveText('Заявки');
  });

  test('6. заявки: заявка з сайту видна, статус, нотатка, фільтр, CSV', async ({ page }) => {
    const name = 'Автотест Заявка ' + Date.now();
    await page.request.post('/api/lead', { data: { name, phone: '+380 67 765 43 21', contact: 'telegram', interest: 'work', lang: 'uk', page: '/', form: 'hero' } });
    await signIn(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/#/leads');
    const item = page.locator('.adm-lead', { hasText: name });
    await expect(item).toBeVisible();
    await expect(item.locator('a[href="tel:+380677654321"]')).toBeVisible();
    await expect(item).toContainText('Telegram');
    await item.locator('select[name="status"]').selectOption('work');
    await expect(page.locator('.toast')).toContainText('Збережено');
    await item.locator('textarea[name="note"]').fill('Передзвонити');
    await item.locator('textarea[name="note"]').blur();
    await expect(page.locator('.toast')).toContainText('Збережено');
    await page.locator('[data-lfilter="work"]').click();
    await expect(page.locator('.adm-lead', { hasText: name })).toBeVisible();
    await page.locator('[data-lfilter="new"]').click();
    await expect(page.locator('.adm-lead', { hasText: name })).toHaveCount(0);
    await page.locator('[data-lfilter="all"]').click();
    await page.locator('#lq').fill(name);
    await expect(page.locator('.adm-lead')).toHaveCount(1);
    await expect(page.locator('#csv')).toHaveAttribute('href', /^\/api\/admin\/leads\/export/);
    const csv = await page.request.get('/api/admin/leads/export');
    expect(await csv.text()).toContain(name);
    await page.reload();
    await expect(page.locator('.adm-lead', { hasText: name }).locator('textarea[name="note"]')).toHaveValue('Передзвонити');
  });

  test('5. адміни: власник у списку, запрошення дає посилання на бота', async ({ page }) => {
    await signIn(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/#/admins');
    const me = page.locator('.adm-admin', { hasText: '111' });
    await expect(me).toContainText('Власник');
    await expect(me.locator('[data-del]')).toHaveCount(0);
    await page.locator('#invite').click();
    await expect(page.locator('#invite-url')).toHaveValue(/^https:\/\/t\.me\/andriy_vizoviy_bot\?start=inv_[A-Za-z0-9_-]+$/);
  });
});
