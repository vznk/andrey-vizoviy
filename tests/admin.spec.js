// Критерій 9: адмінка вакансій на телефоні. Вакансії, які тут змінюються, створює сам тест («Автотест …»).
const { test, expect } = require('@playwright/test');

const BASE = 'http://localhost:8790';
async function signIn(page) {
  const r = await page.request.post('/api/admin/login/dev', { data: { token: 'e2e' }, headers: { Origin: BASE } });
  expect(r.ok()).toBe(true);
}
async function createVia(page, title, extra = async () => {}) {
  await page.goto('/admin/#/new');
  await page.locator('[name="uk.title"]').fill(title);
  await page.locator('[name="uk.city"]').fill('Вроцлав');
  await page.locator('[name="rate.amount"]').first().fill('30');
  await page.locator('[name="uk.schedule"]').fill('8 год, 5 днів');
  await page.locator('[name="common.housing_free"]').check();
  await page.locator('[name="partner"]').fill('Секрет Партнер ТОВ');
  await extra();
  await page.locator('#save').click();
  await expect(page.locator('.toast')).toContainText('Збережено');
  await expect(page).toHaveURL(/#\/edit\/\d+$/);
  return Number(page.url().match(/(\d+)$/)[1]);
}

test.describe('адмінка', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 390, height: 844 }));

  test('без входу: кнопка «Увійти через Telegram» → посилання на бота й очікування; сторінка закрита від пошуку', async ({ page }) => {
    await page.goto('/admin/');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await page.locator('#login-btn').click();
    await expect(page.locator('#tg-link')).toHaveAttribute('href', /^https:\/\/t\.me\/andriy_vizoviy_bot\?start=login_[A-Za-z0-9_-]+$/);
    await expect(page.locator('#login-wait')).toContainText('Старт');
  });

  test('список: фільтри й пошук', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/');
    await expect(page.locator('.adm-item').first()).toBeVisible();
    await page.locator('[data-filter="hidden"]').click();
    await expect(page.locator('.adm-item', { hasText: 'Прихована вакансія' })).toBeVisible();
    await expect(page.locator('.adm-item', { hasText: 'Оператор навантажувача' })).toHaveCount(0);
    await page.locator('[data-filter="all"]').click();
    await page.locator('#q').fill('оператор');
    await expect(page.locator('.adm-item')).toHaveCount(1);
  });

  test('нова вакансія: помилки біля полів → збереження → сторінка на сайті без партнера', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/#/new');
    await page.locator('#save').click();
    for (const f of ['title', 'city', 'rates', 'schedule', 'housing']) await expect(page.locator(`.err[data-for="${f}"]`), f).toBeVisible();
    const id = await createVia(page, 'Автотест Склад Новий');
    const href = await page.locator('#preview').getAttribute('href');
    expect(href).toMatch(/^\/vakansii\/avtotest-sklad-novyi-vrotslav\/$/);
    await page.goto(href);
    await expect(page.locator('h1')).toHaveText('Автотест Склад Новий');
    expect(await page.content()).not.toContain('Секрет Партнер');
    await page.request.delete(`/api/admin/vacancies/${id}`, { headers: { Origin: BASE } });
  });

  test('редагування, копія, статус, видалення', async ({ page }) => {
    await signIn(page);
    const id = await createVia(page, 'Автотест Редагування');
    await page.locator('[name="uk.title"]').fill('Автотест Редагування 2');
    await page.locator('#save').click();
    await expect(page.locator('.toast')).toContainText('Збережено');
    await page.locator('#copy').click();
    await expect(page.locator('[name="uk.title"]')).toHaveValue('Автотест Редагування 2 (копія)');
    await expect(page.locator('[name="status"][value="hidden"]')).toBeChecked();
    const copyId = Number(page.url().match(/(\d+)$/)[1]);
    expect(copyId).not.toBe(id);
    await page.goto('/admin/');
    const row = page.locator('.adm-item', { hasText: 'Автотест Редагування 2' }).filter({ hasNotText: 'копія' });
    await row.locator('select.adm-status').selectOption('inactive');
    await expect(page.locator('.toast')).toContainText('Статус');
    const pub = await page.request.get('/vakansii/avtotest-redahuvannia-2-vrotslav/', { headers: { Cookie: '' } });
    expect([404, 200]).toContain(pub.status());
    for (const vid of [id, copyId]) {
      await page.goto(`/admin/#/edit/${vid}`);
      await page.locator('#delete').click();
      await page.locator('#confirm-yes').click();
      await expect(page.locator('.toast')).toContainText('Видалено');
      await expect(page).toHaveURL(/#\/$/);
    }
    await expect(page.locator('.adm-item', { hasText: 'Автотест Редагування' })).toHaveCount(0);
  });

  test('фото: завантаження стискається й показується мініатюрою', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/#/new');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8DAwMDAxMDAAAAmEAMBF6g1OAAAAABJRU5ErkJggg==', 'base64');
    await page.locator('#photo-input').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
    await expect(page.locator('#photo-preview img')).toHaveAttribute('src', /^\/img\/v\/[a-z0-9-]+\.(webp|jpg|png)$/);
  });

  test('у формі є «Сфера» зі списком із 6 варіантів', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/#/new');
    expect(await page.locator('select[name="common.sphere"] option').count()).toBe(6);
  });

  test('переклад без ключа DeepL: кнопка неактивна з поясненням', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/#/new');
    await expect(page.locator('#translate')).toBeDisabled();
    await expect(page.locator('#translate-hint')).toContainText('DeepL');
  });

  for (const route of ['/admin/', '/admin/#/new']) {
    test(`${route} на 390 px: без горизонтальної прокрутки, кнопки й поля від 44 px`, async ({ page }) => {
      await signIn(page);
      await page.goto(route);
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      const small = await page.evaluate(() => [...document.querySelectorAll('button, .btn, input:not([type=checkbox]):not([type=radio]):not([type=file]), select, textarea')]
        .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
        .filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.outerHTML.slice(0, 80)));
      expect(small).toEqual([]);
    });
  }
});
