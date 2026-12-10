// Форми заявки й дрібниці за аудитом UI/UX сайту (2026-12-10). Заявки перехоплюються, у Telegram нічого не йде.
const { test, expect } = require('@playwright/test');
const mock = (page, status = 200) => page.route('**/api/lead', (r) => r.fulfill({ status, contentType: 'application/json', body: '{"ok":true}' }));

test.describe('вікно заявки', () => {
  test('1. на ПК у вікні поля в один стовпчик, номер широкий; на 1366×657 вікно влазить', async ({ page }) => {
    for (const [w, h] of [[1440, 900], [1366, 657]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/');
      await page.locator('[data-lead="cta"]').first().click();
      const f = page.locator('#lead form.lform');
      const phone = await f.locator('input[name="phone"]').boundingBox();
      expect(phone.width).toBeGreaterThanOrEqual(250);
      const box = await page.locator('#lead .modal__box').boundingBox();
      expect(box.height, `${w}×${h}: вікно в екрані`).toBeLessThanOrEqual(h);
      await expect(f.locator('[type="submit"]')).toBeInViewport();
    }
  });

  test('2. помилка номера не лишається при повторному відкритті; 4. помилка під полем номера', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.locator('[data-lead="cta"]').first().click();
    const f = page.locator('#lead form.lform');
    await f.locator('[type="submit"]').click();
    const err = f.locator('.err-msg');
    await expect(err).toBeVisible();
    const pb = await f.locator('input[name="phone"]').boundingBox(), eb = await err.boundingBox();
    expect(eb.y).toBeGreaterThanOrEqual(pb.y + pb.height);
    expect(Math.abs(eb.x - (await f.locator('select[name="cc"]').boundingBox()).x)).toBeLessThanOrEqual(2);
    await page.keyboard.press('Escape');
    await page.locator('.hero [data-lead="hero"]').click();
    await expect(err).toBeHidden();
    await expect(f.locator('input[name="phone"]')).not.toHaveAttribute('aria-invalid', 'true');
  });

  test('5. після успіху заголовок вікна прихований; 11. при повторному відкритті форма порожня', async ({ page }) => {
    await mock(page);
    await page.goto('/');
    await page.locator('[data-lead="cta"]').first().click();
    const f = page.locator('#lead form.lform');
    await f.locator('[name="name"]').fill('Олена');
    await f.locator('[name="phone"]').fill('671234567');
    await f.locator('[type="submit"]').click();
    await expect(page.locator('#lead .lead__ok')).toBeVisible();
    await expect(page.locator('#lead .modal__head h2')).toBeHidden();
    await page.keyboard.press('Escape');
    await page.locator('[data-lead="cta"]').first().click();
    await expect(page.locator('#lead .modal__head h2')).toBeVisible();
    await expect(f.locator('[name="name"]')).toHaveValue('');
    await expect(f.locator('[name="phone"]')).toHaveValue('');
  });

  test('5. після помилки сервера заголовок прихований, введене зберігається для повтору', async ({ page }) => {
    await mock(page, 500);
    await page.goto('/');
    await page.locator('[data-lead="cta"]').first().click();
    const f = page.locator('#lead form.lform');
    await f.locator('[name="name"]').fill('Олена');
    await f.locator('[name="phone"]').fill('671234567');
    await f.locator('[type="submit"]').click();
    await expect(page.locator('#lead .lead__err')).toBeVisible();
    await expect(page.locator('#lead .modal__head h2')).toBeHidden();
    await page.locator('#lead .lead__err button').first().click();
    await expect(f.locator('[name="phone"]')).toHaveValue('671234567');
  });

  test('8. «Які документи маєте…»: два варіанти на всю ширину', async ({ page }) => {
    for (const w of [1440, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto('/');
      await page.locator('.hero [data-lead="hero"]').click();
      const seg = page.locator('#lead .f-docs .seg');
      const sb = await seg.boundingBox();
      const ws = await seg.locator('label').evaluateAll((els) => els.reduce((a, e) => a + e.getBoundingClientRect().width, 0));
      expect(ws, `${w}px`).toBeGreaterThanOrEqual(sb.width * 0.9);
      await page.keyboard.press('Escape');
    }
  });

  test('9. заголовки: «Підібрати вакансію» → «Підберемо вакансію», інші кнопки → «Залиште заявку»', async ({ page }) => {
    await page.goto('/');
    await page.locator('.hero [data-lead="hero"]').click();
    await expect(page.locator('#lead-title')).toHaveText('Підберемо вакансію');
    await page.keyboard.press('Escape');
    await page.locator('[data-lead="cta"]').first().click();
    await expect(page.locator('#lead-title')).toHaveText('Залиште заявку');
    await page.goto('/ru/');
    await page.locator('[data-lead="cta"]').first().click();
    await expect(page.locator('#lead-title')).toHaveText('Оставьте заявку');
  });

  test('9. на сторінці вакансії підзаголовок про цю вакансію', async ({ page }) => {
    await page.goto('/vakansii/');
    await page.locator('.vac .vac__link').first().click();
    await page.locator('.apply [data-lead]').click();
    await expect(page.locator('#lead-title')).toHaveText('Забронювати місце');
    await expect(page.locator('#lead .modal__head p').first()).toContainText('вакансі');
    await expect(page.locator('#lead .modal__head p').first()).not.toContainText('запропонує варіанти');
  });
});

test('7. сторінка вакансії на ПК: назва в першому екрані', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/vakansii/');
  await page.locator('.vac .vac__link').first().click();
  await expect(page.locator('h1')).toBeInViewport();
  const pay = await page.locator('.vpay').first().boundingBox();
  expect(pay.y + pay.height, 'зарплата в першому екрані').toBeLessThanOrEqual(900);
});

test('12. логотип ≥ 44 px; 15. у підвалі немає «·» окремим текстом; 17. місце під прокрутку зарезервоване', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  expect((await page.locator('header .logo').boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await page.locator('.fnote p').last().evaluate((p) => [...p.childNodes].some((n) => n.nodeType === 3 && n.textContent.includes('·')))).toBe(false);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarGutter)).toContain('stable');
});

test('14. стаття на ПК: текст вирівняний з хлібними крихтами', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dokumenty-na-robochu-vizu/');
  const c = await page.locator('.crumbs').boundingBox(), h = await page.locator('.article h1').boundingBox();
  expect(Math.abs(c.x - h.x)).toBeLessThanOrEqual(1);
});

// Замовник 2026-12-10: на сторінці з вбудованою формою кнопка «Залишити заявку» відкриває таку саму форму (без «Що вас цікавить»).
for (const path of ['/robota-v-polshchi/', '/robocha-viza/', '/ru/rabota-v-polshe/']) {  // головна — як була, з «Що вас цікавить»
  test(`${path}: вікно від нижньої кнопки повторює вбудовану форму сторінки`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const visible = (root) => root.locator('fieldset').evaluateAll((els) => els.filter((e) => e.getClientRects().length).map((e) => e.className || e.querySelector('legend')?.textContent));
    const inline = await visible(page.locator('#lead-inline form.lform'));
    // нижня панель ховається над формами й першим екраном — шукаємо місце, де вона видна
    for (const y of [0, 300, 900, 1500]) {
      await page.evaluate((v) => window.scrollTo(0, v), y);
      await page.waitForTimeout(400);
      if (await page.locator('#dock.is-visible').count()) break;
    }
    await page.locator('#dock [data-lead]').click();
    await page.waitForTimeout(400);
    expect(await visible(page.locator('#lead form.lform'))).toEqual(inline);
    await expect(page.locator('#lead .f-interest')).toBeHidden();
  });
}
