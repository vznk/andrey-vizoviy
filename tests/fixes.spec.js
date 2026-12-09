// Виправлення за аудитом UI/UX (2026-12-09). Кожен тест відповідає пункту звіту.
const { test, expect } = require('@playwright/test');

async function mockLead(page, status = 200) {
  await page.route('**/api/lead', (r) => r.fulfill({ status, contentType: 'application/json', body: '{"ok":true}' }));
}
async function fillAndSend(page, root) {
  await page.locator(`${root} [name="name"]`).fill('Олена');
  await page.locator(`${root} [name="phone"]`).fill('+380671234567');
  await page.locator(`${root} [type="submit"]`).click();
}

test.describe('аудит UI/UX', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 390, height: 844 }));

  for (const [status, box] of [[200, '.lead__ok'], [500, '.lead__err']]) {
    test(`п.1: після відправки (${status}) форма зникає, результат на екрані й у фокусі`, async ({ page }) => {
      await mockLead(page, status);
      await page.goto('/');
      await page.locator('header [data-lead]').first().click();
      await fillAndSend(page, '#lead');
      await expect(page.locator('#lead form')).toBeHidden();
      await expect(page.locator(`#lead ${box}`)).toBeInViewport();
      expect(await page.evaluate((b) => document.querySelector(`#lead ${b}`).contains(document.activeElement), box)).toBe(true);
    });
  }

  test('п.1: вбудована форма теж ховається після відправки', async ({ page }) => {
    await mockLead(page);
    await page.goto('/');
    await fillAndSend(page, '#lead-inline');
    await expect(page.locator('#lead-inline form')).toBeHidden();
    await expect(page.locator('#lead-inline .lead__ok')).toBeInViewport();
  });

  for (const [name, open, box] of [['п.2: вікно форми', 'header [data-lead]', '#lead'], ['п.3: меню', '.burger', '#menu']]) {
    test(`${name}: Tab не виводить фокус назовні`, async ({ page }) => {
      await page.goto('/');
      await page.locator(open).first().click();
      for (let k = 0; k < 25; k++) {
        await page.keyboard.press(k % 7 === 6 ? 'Shift+Tab' : 'Tab');
        expect(await page.evaluate((b) => document.querySelector(b).contains(document.activeElement), box), `крок ${k}`).toBe(true);
      }
    });
  }

  test('п.4, п.12: нижня панель — заявка, дзвінок, Telegram, Viber, в один рядок навіть на 320 px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/pro-nas/');
    const dock = page.locator('#dock');
    await expect(dock.locator('[data-lead]')).toHaveCount(1);
    await expect(dock.locator('a[href^="tel:"]')).toHaveCount(1);
    await expect(dock.locator('a[href*="t.me/"]')).toHaveCount(1);
    await expect(dock.locator('a[href^="viber:"]')).toHaveCount(1);
    const h = await dock.locator('.btn').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    expect(Math.max(...h), 'кнопки однієї висоти, без переносу тексту').toBeLessThanOrEqual(54);
  });

  test('п.5: головні заголовки без автоматичних переносів', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const path of ['/', '/robota-v-polshchi/', '/vakansii/sklad-hermes-konin-zaganski/']) {
      await page.goto(path);
      expect(await page.locator('h1').evaluate((e) => getComputedStyle(e).hyphens), path).not.toBe('auto');
    }
  });

  test('п.6: перемикач мови в меню — обидві мови однакового розміру', async ({ page }) => {
    await page.goto('/');
    await page.locator('.burger').click();
    const [a, b] = await page.locator('#menu .lang > *').evaluateAll((els) => els.map((e) => [parseFloat(getComputedStyle(e).fontSize), Math.round(e.getBoundingClientRect().height)]));
    expect(a).toEqual(b);
  });

  test('п.7: нижня панель ховається, коли людина заповнює вбудовану форму', async ({ page }) => {
    await page.goto('/');
    await page.locator('#lead-inline [name="name"]').scrollIntoViewIfNeeded();
    await page.locator('#lead-inline [name="name"]').focus();
    await page.waitForTimeout(400);
    await expect(page.locator('#dock')).not.toHaveClass(/is-visible/);
  });

  test('п.8: рамки полів форми з контрастом від 3:1', async ({ page }) => {
    await page.goto('/');
    const k = await page.locator('#lead-inline [name="phone"]').evaluate((el) => {
      const c = getComputedStyle(el).borderTopColor.match(/\d+/g).map(Number);
      const L = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const lum = 0.2126 * L(c[0]) + 0.7152 * L(c[1]) + 0.0722 * L(c[2]);
      return 1.05 / (lum + 0.05);
    });
    expect(k).toBeGreaterThanOrEqual(3);
  });

  test('п.9, п.10: шторка враховує панелі браузера, без подвійної рамки фокусу', async ({ request }) => {
    const css = await (await request.get('/css/site.css')).text();
    expect(css).toMatch(/max-height:\s*92dvh/);
    expect(css).not.toMatch(/label:focus-within/);
  });

  test('п.11: поля «Вік» немає в жодній формі (рішення клієнта)', async ({ page }) => {
    for (const path of ['/', '/ru/', '/vakansii/sklad-hermes-konin-zaganski/']) {
      await page.goto(path);
      await expect(page.locator('form.lform [name="age"]'), path).toHaveCount(0);
    }
  });

  test('п.13: телефон з літерами не приймається', async ({ page }) => {
    let sent = 0;
    await page.route('**/api/lead', (r) => { sent++; r.fulfill({ status: 200, body: '{}' }); });
    await page.goto('/');
    await page.locator('header [data-lead]').first().click();
    await page.locator('#lead [name="phone"]').fill('abc+38 (096) 2517686zzz');
    await page.locator('#lead [type="submit"]').click();
    await expect(page.locator('#lead [name="phone"]')).toHaveAttribute('aria-invalid', 'true');
    expect(sent).toBe(0);
  });

  for (const [path, about] of [['/videoveryfikatsiya-na-vizu/', '/pro-nas/'], ['/dokumenty-na-robochu-vizu/', '/pro-nas/'], ['/ru/videoverifikatsiya-na-vizu/', '/ru/o-nas/'], ['/ru/dokumenty-na-rabochuyu-vizu/', '/ru/o-nas/']]) {
    test(`п.14: ${path}: автор Andriy Vizoviy з посиланням на «Про нас» тією ж мовою`, async ({ page }) => {
      await page.goto(path);
      const a = page.locator('.article .meta a').first();
      await expect(a).toHaveText('Andriy Vizoviy');
      await expect(a).toHaveAttribute('href', about);
      const authors = await page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => (JSON.parse(s.textContent)['@graph'] || [])).filter((x) => x.author).map((x) => x.author.name));
      expect(authors).toEqual(['Andriy Vizoviy']);
    });
  }

  test('п.15: заголовки йдуть по порядку, посилання підвалу від 44 px', async ({ page }) => {
    for (const path of ['/vakansii/', '/blog/', '/ru/vakansii/', '/ru/blog/']) {
      await page.goto(path);
      const skip = await page.evaluate(() => { let prev = 1; for (const h of document.querySelectorAll('main h1, main h2, main h3')) { const n = +h.tagName[1]; if (n > prev + 1) return h.textContent.trim(); prev = n; } return null; });
      expect(skip, `${path}: H3 без H2 перед ним`).toBeNull();
    }
    const small = await page.locator('.foot a, .crumbs a').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 44).length);
    expect(small).toBe(0);
  });
});

test.describe('форма: поля й сторінка «Вакансії» (2026-12-09)', () => {
  test('поля імені й телефону оформлені: висота ≥ 52, скруглені кути, іконка, відступ під іконку', async ({ page }) => {
    await page.goto('/');
    for (const n of ['name', 'phone']) {
      const st = await page.locator(`#lead-inline [name="${n}"]`).evaluate((e) => { const s = getComputedStyle(e); return { h: e.getBoundingClientRect().height, r: parseFloat(s.borderTopLeftRadius), pl: parseFloat(s.paddingLeft), bg: s.backgroundImage }; });
      expect(st.h, n).toBeGreaterThanOrEqual(52);
      expect(st.r, n).toBeGreaterThanOrEqual(12);
      expect(st.pl, n).toBeGreaterThanOrEqual(44);
      expect(st.bg, n).toContain('url(');
    }
  });
  for (const path of ['/vakansii/', '/ru/vakansii/']) {
    test(`${path}: без вбудованої форми заявки`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('#lead-inline')).toHaveCount(0);
      await expect(page.locator('#contacts')).toHaveCount(1);
    });
  }
});

test('швидкий перехід у «Телефон» одразу після відкриття форми: курсор не стрибає в «Ім’я»', async ({ page }) => {
  await page.goto('/');
  await page.locator('header [data-lead]').first().click();
  await page.locator('#lead [name="phone"]').focus();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.activeElement.name)).toBe('phone');
});
