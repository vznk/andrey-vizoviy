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
  const title = await page.locator('#lead-title').textContent();
  await page.locator('[data-lead="hero"]').click();
  await expect(page.locator('#lead-title')).toHaveText(title);
  await expect(page.locator('#lead fieldset.f-interest')).toBeVisible();
  await expect(page.locator('#lead fieldset.f-docs')).toBeHidden();
});
