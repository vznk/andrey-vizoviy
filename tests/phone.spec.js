// Поле телефону з вибором країни (рішення 2026-12-09): Україна (+380, за замовчуванням) і Польща (+48).
const { test, expect } = require('@playwright/test');

async function open(page, path = '/') {
  const sent = [];
  await page.route('**/api/lead', async (r) => { sent.push(JSON.parse(r.request().postData())); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await page.goto(path);
  await page.locator('[data-lead="hero"]').click();
  return sent;
}
const F = '#lead';

test.describe('поле телефону з кодом країни', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 390, height: 844 }));

  test('підпис, приклад, список країн (Україна за замовчуванням), підказка в полі', async ({ page }) => {
    await open(page);
    await expect(page.locator(`${F} label[for$="-phone"]`)).toContainText('Ваш номер телефону');
    await expect(page.locator(`${F} .phint`)).toHaveText('Наприклад: 67 123 45 67');
    const cc = page.locator(`${F} select[name="cc"]`);
    await expect(cc).toHaveValue('380');
    expect(await cc.locator('option').evaluateAll((o) => o.map((x) => [x.value, x.textContent.trim()]))).toEqual([['380', '🇺🇦 +380'], ['48', '🇵🇱 +48']]);
    await expect(page.locator(`${F} [name="phone"]`)).toHaveAttribute('placeholder', '67 123 45 67');
    const h = await cc.evaluate((e) => e.getBoundingClientRect().height);
    expect(h).toBeGreaterThanOrEqual(52);
  });

  test('Польща: інша підказка й приклад', async ({ page }) => {
    await open(page);
    await page.locator(`${F} select[name="cc"]`).selectOption('48');
    await expect(page.locator(`${F} [name="phone"]`)).toHaveAttribute('placeholder', '512 345 678');
    await expect(page.locator(`${F} .phint`)).toHaveText('Наприклад: 512 345 678');
  });

  for (const [cc, typed, full] of [['380', '67 123 45 67', '+380671234567'], ['380', '067 123 45 67', '+380671234567'], ['380', '+380 67 123 45 67', '+380671234567'], ['48', '512 345 678', '+48512345678'], ['48', '+48 512 345 678', '+48512345678']]) {
    test(`+${cc}, введено «${typed}» → у заявці ${full}`, async ({ page }) => {
      const sent = await open(page);
      await page.locator(`${F} select[name="cc"]`).selectOption(cc);
      await page.locator(`${F} [name="name"]`).fill('Олена');
      await page.locator(`${F} [name="phone"]`).fill(typed);
      await page.locator(`${F} [type="submit"]`).click();
      await expect(page.locator(`${F} .lead__ok`)).toBeVisible();
      expect(sent[0].phone).toBe(full);
    });
  }

  test('замало цифр → помилка з поясненням, заявка не йде', async ({ page }) => {
    const sent = await open(page);
    await page.locator(`${F} [name="phone"]`).fill('67 123');
    await page.locator(`${F} [type="submit"]`).click();
    await expect(page.locator(`${F} [name="phone"]`)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(`${F} .err-msg`)).toContainText('9 цифр');
    expect(sent).toEqual([]);
  });

  test('RU: підписи російською', async ({ page }) => {
    await open(page, '/ru/');
    await expect(page.locator(`${F} label[for$="-phone"]`)).toContainText('Ваш номер телефона');
    await expect(page.locator(`${F} .phint`)).toHaveText('Например: 67 123 45 67');
  });
});
