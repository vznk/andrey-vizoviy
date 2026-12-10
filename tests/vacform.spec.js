// Форма заявки зі сторінки вакансії (рішення 2026-12-09): заголовок «Забронювати місце»,
// замість «Що вас цікавить» — питання про документи (Біометрія / Віза).
const { test, expect } = require('@playwright/test');

async function mock(page) {
  const sent = [];
  await page.route('**/api/lead', async (r) => { sent.push(JSON.parse(r.request().postData())); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  return sent;
}

test('вакансія: «Забронювати місце», питання про документи замість «Що вас цікавить»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const sent = await mock(page);
  await page.goto('/vakansii/sklad-hermes-konin-zaganski/');
  await page.locator('.apply [data-lead]').click();
  await expect(page.locator('#lead-title')).toHaveText('Забронювати місце');
  await expect(page.locator('#lead fieldset.f-interest')).toBeHidden();
  const docs = page.locator('#lead fieldset.f-docs');
  await expect(docs).toBeVisible();
  await expect(docs.locator('legend')).toHaveText('Які документи маєте для роботи в Польщі?');
  expect(await docs.locator('[name="docs"]').evaluateAll((e) => e.map((x) => [x.value, x.checked]))).toEqual([['biometric', false], ['visa', false]]);
  await page.locator('#lead [name="name"]').fill('Олена');
  await page.locator('#lead [name="phone"]').fill('671234567');
  await docs.locator('label:has([value="visa"])').click();
  await page.locator('#lead [type="submit"]').click();
  await expect(page.locator('#lead .lead__ok')).toBeVisible();
  expect(sent[0]).toMatchObject({ docs: 'visa', vacancy: 'Склад HERMES' });
});

test('вакансія: питання про документи необов’язкове', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const sent = await mock(page);
  await page.goto('/vakansii/sklad-hermes-konin-zaganski/');
  await page.locator('.apply [data-lead]').click();
  await page.locator('#lead [name="name"]').fill('Олена');
  await page.locator('#lead [name="phone"]').fill('671234567');
  await page.locator('#lead [type="submit"]').click();
  await expect(page.locator('#lead .lead__ok')).toBeVisible();
  expect(sent[0].docs).toBe('');
});

test('RU вакансія: «Забронировать место»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/ru/vakansii/sklad-hermes-konin-zhaganski/');
  await page.locator('.apply [data-lead]').click();
  await expect(page.locator('#lead-title')).toHaveText('Забронировать место');
  await expect(page.locator('#lead fieldset.f-docs legend')).toHaveText('Какие документы есть для работы в Польше?');
});

test('звичайна форма (головна): як раніше — «Що вас цікавить», без питання про документи', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  // «Підібрати вакансію» з 2026-12-10 відкриває форму з документами; звичайну форму відкриває кнопка cta.
  await page.locator('[data-lead="cta"]').click();
  await expect(page.locator('#lead-title')).toHaveText('Залиште заявку');  // заголовок звичайної форми з 2026-12-10 (аудит UI/UX, п.9)
  await expect(page.locator('#lead fieldset.f-interest')).toBeVisible();
  await expect(page.locator('#lead fieldset.f-docs')).toBeHidden();
});

for (const [path, title] of [['/', 'Підберемо вакансію'], ['/ru/', 'Подберём вакансию']]) {
  test(`${path}: «Підібрати вакансію» відкриває форму як у вакансіях (документи замість «Що вас цікавить»)`, async ({ page }) => {
    await page.goto(path);
    await page.locator('.hero [data-lead="hero"]').click();
    const m = page.locator('#lead');
    await expect(m).toBeVisible();
    await expect(m.locator('#lead-title')).toHaveText(title);
    await expect(m.locator('.f-docs')).toBeVisible();
    await expect(m.locator('.f-interest')).toBeHidden();
    await expect(m.locator('.lead__vac')).toBeHidden();
    // інші кнопки, як і раніше, відкривають звичайну форму
    await m.locator('.x').click();
    await page.evaluate(() => document.querySelector('.dock [data-lead]')?.click() ?? document.querySelector('[data-lead]:not([data-lead="hero"])').click());
    await expect(m.locator('.f-interest')).toBeVisible();
    await expect(m.locator('.f-docs')).toBeHidden();
  });
}
