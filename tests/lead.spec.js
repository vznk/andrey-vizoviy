// Форма заявки (етап 1) і події аналітики (критерій 8)
const { test, expect } = require('@playwright/test');
const { ALL } = require('./pages');

// Підміняємо gtag і umami, щоб бачити, які події надсилає сторінка
// GA: сайт сам оголошує gtag(), що складає події в window.dataLayer, тому читаємо їх звідти.
// Umami підміняємо, бо його скрипт на localhost не працює.
async function spyAnalytics(page) {
  await page.addInitScript(() => {
    window.__umami = [];
    window.umami = { track: (name, params) => window.__umami.push({ name, params }) };
  });
}
const events = (page) => page.evaluate(() => [
  ...(window.dataLayer || []).filter((a) => a[0] === 'event').map((a) => ({ name: a[1], params: a[2], to: 'ga' })),
  ...window.__umami.map((e) => ({ ...e, to: 'umami' })),
]);

async function mockLead(page, status = 200) {
  const sent = [];
  await page.route('**/api/lead', async (route) => {
    sent.push(JSON.parse(route.request().postData() || '{}'));
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ ok: status === 200 }) });
  });
  return sent;
}

test.describe('форма заявки', () => {
  test.beforeEach(async ({ page }) => {
    await spyAnalytics(page);
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test('кнопка першого екрана відкриває форму з потрібними полями', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-lead="hero"]').click();
    const dlg = page.locator('#lead');
    await expect(dlg).toBeVisible();
    for (const n of ['name', 'phone']) await expect(dlg.locator(`[name="${n}"]`)).toBeVisible();
    const methods = await dlg.locator('[name="contact"]').evaluateAll((els) => els.map((e) => e.value));
    expect(methods, 'порядок: дзвінок, Telegram, Viber').toEqual(['call', 'telegram', 'viber']);
    await expect(dlg.locator('[name="contact"][value="call"]')).toBeChecked();
    const interest = await dlg.locator('[name="interest"]').evaluateAll((els) => els.map((e) => e.value));
    expect(interest).toEqual(['work', 'work_visa', 'visa', 'other']);
    await expect(dlg.locator('[name="age"]'), 'поле «Вік» прибрано на прохання клієнта').toHaveCount(0);
    expect((await events(page)).some((e) => e.name === 'lead_form_open')).toBe(true);
  });

  test('«Підібрати вакансію» на першому екрані теж відкриває форму', async ({ page }) => {
    await page.goto('/');
    await page.locator('.hero [data-lead]').click();
    await expect(page.locator('#lead')).toBeVisible();
  });

  test('без телефону заявка не надсилається', async ({ page }) => {
    const sent = await mockLead(page);
    await page.goto('/');
    await page.locator('[data-lead="hero"]').click();
    await page.locator('#lead [name="name"]').fill('Олена');
    await page.locator('#lead [type="submit"]').click();
    await expect(page.locator('#lead [name="phone"]')).toHaveAttribute('aria-invalid', 'true');
    expect(sent).toEqual([]);
  });

  for (const [method, text] of [['call', /зателефонує вам на \+380 67 123 45 67/], ['telegram', /напише вам у Telegram/], ['viber', /напише вам у Viber/]]) {
    test(`успішна заявка, спосіб «${method}»: дані пішли, подяка з обраним способом`, async ({ page }) => {
      const sent = await mockLead(page);
      await page.goto('/');
      await page.locator('[data-lead="cta"]').click();
      const f = page.locator('#lead');
      await f.locator('[name="name"]').fill('Олена');
      await f.locator('[name="phone"]').fill('+380 67 123 45 67');
      await f.locator(`label:has([name="contact"][value="${method}"])`).click();
      await f.locator('label:has([name="interest"][value="work_visa"])').click();
      await f.locator('[type="submit"]').click();
      await expect(f.locator('.lead__ok')).toBeVisible();
      await expect(f.locator('.lead__ok')).toContainText('Дякуємо, Олено');
      await expect(f.locator('.lead__ok')).toContainText(text);
      await expect(f.locator('.lead__ok a[href*="t.me/"]')).toBeVisible();
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ name: 'Олена', phone: '+380671234567', contact: method, interest: 'work_visa', lang: 'uk', page: '/' });
      expect(sent[0]).not.toHaveProperty('age');
      expect((await events(page)).some((e) => e.name === 'generate_lead' && e.params.contact === method)).toBe(true);
    });
  }

  test('помилка сервера: повідомлення і запасні способи зв’язку', async ({ page }) => {
    await mockLead(page, 500);
    await page.goto('/');
    await page.locator('[data-lead="hero"]').click();
    await page.locator('#lead [name="name"]').fill('Олена');
    await page.locator('#lead [name="phone"]').fill('+380671234567');
    await page.locator('#lead [type="submit"]').click();
    await expect(page.locator('#lead .lead__err')).toBeVisible();
    await expect(page.locator('#lead .lead__err a[href^="tel:"]')).toBeVisible();
  });

  test('вбудована форма на головній після «Як це працює»', async ({ page }) => {
    await page.goto('/');
    const order = await page.evaluate(() => {
      const steps = document.querySelector('#steps'), form = document.querySelector('#lead-inline');
      return steps && form ? steps.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING : 0;
    });
    expect(order, 'форма йде після кроків').toBeTruthy();
  });

  test('російська версія форми надсилає lang=ru', async ({ page }) => {
    const sent = await mockLead(page);
    await page.goto('/ru/');
    await page.locator('[data-lead="hero"]').click();
    await page.locator('#lead [name="name"]').fill('Олена');
    await page.locator('#lead [name="phone"]').fill('+380671234567');
    await page.locator('#lead [type="submit"]').click();
    await expect(page.locator('#lead .lead__ok')).toBeVisible();
    expect(sent[0].lang).toBe('ru');
  });
});

test('кліки по контактах дають події в GA і Umami на кожній сторінці', async ({ page }) => {
  await spyAnalytics(page);
  for (const path of ALL) {
    await page.goto(path);
    await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }));
    const tel = page.locator('a[href="tel:+380962517686"]:visible').first();
    await tel.click();
    const ev = await events(page);
    expect(ev.filter((e) => e.name === 'phone_call').map((e) => e.to).sort(), path).toEqual(['ga', 'umami']);
  }
});

// Вакансії з бази (етап 2): картки як у макеті + сторінка вакансії з повною структурою.
// Дані додає tests/e2e-setup.js: дві активні, одна прихована.
test.describe('вакансії з бази', () => {
  for (const path of ['/vakansii/', '/ru/vakansii/', '/']) {
    test(`${path}: картки активних вакансій як у макеті, прихованої немає`, async ({ page }) => {
      await page.goto(path);
      const cards = page.locator('.vac');
      expect(await cards.count(), 'активні вакансії (адмін-тести можуть додати свої)').toBeGreaterThanOrEqual(2);
      for (let k = 0; k < 2; k++) {
        const c = cards.nth(k);
        await expect(c.locator('h3')).not.toBeEmpty();
        await expect(c.locator('.vac__pay')).toContainText(/\d/);
        expect(await c.locator('.vac__meta > span').count(), 'місто, графік, житло').toBe(3);
        await expect(c.locator('h3 a.vac__link')).toHaveAttribute('href', /\/vakansii\/[a-z0-9-]+\/$/);
      }
      await expect(page.locator('.tag--demo')).toHaveCount(0);
      expect(await page.content()).not.toContain('Прихована вакансія');
      expect(await page.content(), 'партнер не видно').not.toContain('Партнер-Секрет');
    });
  }

  for (const lang of ['uk', 'ru']) {
    test(`сторінка вакансії (${lang}): повна структура, у пошуку, заявка з назвою`, async ({ page, request }) => {
      await spyAnalytics(page);
      const sent = await mockLead(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(lang === 'uk' ? '/vakansii/' : '/ru/vakansii/');
      const href = await page.locator('.vac h3 a[href*="sklad-hermes"]').getAttribute('href');
      const res = await page.goto(href);
      expect(res.status()).toBe(200);
      await expect(page.locator('link[href^="/css/site.css"]')).toHaveCount(1);
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('.vpay')).toContainText(/\d/);
      const nf = await page.locator('.facts dt').count();
      expect(nf, 'умови без повторів плиток (рішення 2026-12-09)').toBeGreaterThanOrEqual(1);
      expect(nf).toBeLessThanOrEqual(7);
      expect(await page.locator('.facts').textContent()).not.toMatch(/Уточнюйте|Уточняйте/);
      expect(await page.locator('.vbody .card').count(), 'обов’язки, вимоги, допомога та ін.').toBeGreaterThanOrEqual(3);
      const ld = await page.locator('script[type="application/ld+json"]').textContent();
      expect(JSON.parse(ld)['@graph'].some((x) => x['@type'] === 'JobPosting')).toBe(true);
      const title = (await page.locator('h1').textContent()).trim();
      await page.locator('.apply [data-lead]').click();
      await expect(page.locator('#lead [name="vacancy"]')).toHaveValue(title);
      await expect(page.locator('#lead .lead__vac')).toContainText(title);
      await page.locator('#lead [name="name"]').fill('Олена');
      await page.locator('#lead [name="phone"]').fill('+380671234567');
      await page.locator('#lead [type="submit"]').click();
      await expect(page.locator('#lead .lead__ok')).toBeVisible();
      expect(sent[0].vacancy).toBe(title);
      const sitemap = await (await request.get('/sitemap.xml')).text();
      expect(sitemap, 'активна вакансія є в sitemap').toContain('https://andriy-vizoviy.com.ua' + href);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(over).toBeLessThanOrEqual(0);
    });
  }

  test('прихована: відкривається за посиланням, але noindex і немає в sitemap', async ({ page, request }) => {
    const res = await page.goto('/vakansii/prykhovana-vakansiia-konin-zaganski/');
    expect(res.status()).toBe(200);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    expect(await (await request.get('/sitemap.xml')).text()).not.toContain('prykhovana');
  });
});

test.describe('захист від спаму (етап 2, крок 1)', () => {
  test('у формах є приховане поле-пастка, людина його не бачить, заявка передає його порожнім', async ({ page }) => {
    let sent = null;
    await page.route('**/api/lead', (r) => { sent = JSON.parse(r.request().postData()); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    await page.goto('/');
    for (const f of ['#lead', '#lead-inline']) {
      const hp = page.locator(`${f} [name="website"]`);
      await expect(hp).toHaveCount(1);
      await expect(hp).toBeHidden();
      await expect(hp).toHaveAttribute('tabindex', '-1');
      await expect(hp).toHaveAttribute('autocomplete', 'off');
    }
    await page.locator('[data-lead="hero"]').click();
    await page.locator('#lead [name="name"]').fill('Олена');
    await page.locator('#lead [name="phone"]').fill('+380671234567');
    await page.locator('#lead [type="submit"]').click();
    await expect(page.locator('#lead .lead__ok')).toBeVisible();
    expect(sent).toMatchObject({ website: '' });
  });
});

test.describe('звідки заявка (рішення 2026-12-09)', () => {
  async function sendFrom(page, open) {
    let sent = null;
    await page.route('**/api/lead', (r) => { sent = JSON.parse(r.request().postData()); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    await open();
    const root = (await page.locator('#lead').isVisible()) ? '#lead' : '#lead-inline';
    await page.locator(`${root} [name="name"]`).fill('Олена');
    await page.locator(`${root} [name="phone"]`).fill('+380671234567');
    await page.locator(`${root} [type="submit"]`).click();
    await expect(page.locator(`${root} .lead__ok`)).toBeVisible();
    return sent;
  }
  test('utm_source з посилання зберігається на весь візит; кнопка блоку «Готові поїхати?» → form=cta', async ({ page }) => {
    await page.goto('/?utm_source=instagram_bio');
    await page.goto('/pro-nas/');
    const sent = await sendFrom(page, () => page.locator('#contacts [data-lead="cta"]').click());
    expect(sent).toMatchObject({ source: 'instagram_bio', form: 'cta' });
  });
  test('вбудована форма → form=inline; прямий захід → «Прямий захід»', async ({ page }) => {
    await page.goto('/');
    const sent = await sendFrom(page, async () => {});
    expect(sent).toMatchObject({ source: 'Прямий захід', form: 'inline' });
  });
  test('вбудований браузер Instagram розпізнається', async ({ browser }) => {
    const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0.0', viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto('/vakansii/sklad-hermes-konin-zaganski/');
    const sent = await sendFrom(page, () => page.locator('.apply [data-lead]').click());
    expect(sent).toMatchObject({ source: 'Instagram', form: 'vacancy' });
    await ctx.close();
  });
});

test.describe('оформлення вакансій (UI/UX)', () => {
  test('клік по фото чи будь-якому місцю картки відкриває вакансію', async ({ page }) => {
    await page.goto('/vakansii/');
    const card = page.locator('.vac').first();
    const href = await card.locator('h3 a').getAttribute('href');
    await card.locator('.vac__pay').scrollIntoViewIfNeeded();
    const box = await card.locator('.vac__pay').boundingBox();
    await page.mouse.click(box.x + 5, box.y + 5);
    await expect(page).toHaveURL(new RegExp(href.replace(/\//g, '\\/') + '$'));
  });
  test('фільтри: вікно, місто, житло, «Показати N», скинути (рішення 2026-12-10)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/vakansii/');
    const all = await page.locator('.vac:visible').count();
    await page.locator('.vf-open').click();
    const sheet = page.locator('#vfilter');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('h2')).toHaveText('Фільтри');
    await sheet.locator('select[name="city"]').selectOption('Konin Żagański');
    await expect(sheet.locator('[data-vf-show]')).toContainText('Показати 1');
    await sheet.locator('[data-vf-show]').click();
    await expect(sheet).toBeHidden();
    await expect(page.locator('.vac:visible')).toHaveCount(1);
    await expect(page.locator('.vf-open')).toContainText('1');
    await page.locator('.vf-open').click();
    await sheet.locator('[data-vf-reset]').click();
    await expect(sheet.locator('[data-vf-show]')).toContainText(`Показати ${all}`);
    await sheet.locator('[data-vf-show]').click();
    expect(await page.locator('.vac:visible').count()).toBe(all);
  });
  test('фільтр «Житло безкоштовно» лишає лише такі вакансії', async ({ page }) => {
    await page.goto('/vakansii/');
    await page.locator('.vf-open').click();
    await page.locator('#vfilter label:has([name="free"])').click();
    await page.locator('#vfilter [data-vf-show]').click();
    for (const f of await page.locator('.vac:visible').evaluateAll((els) => els.map((e) => e.dataset.filters))) expect(f).toContain('free');
  });
  test('під ставкою немає кнопок заявки й дзвінка; на ПК бічна картка (рішення 2026-12-09)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/vakansii/sklad-hermes-konin-zaganski/');
    await expect(page.locator('.vcta')).toHaveCount(0);
    await expect(page.locator('#dock [data-lead]')).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator('.apply')).toBeVisible();
  });
  test('нижня панель на сторінці вакансії відкриває форму з назвою вакансії', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/vakansii/sklad-hermes-konin-zaganski/');
    const title = (await page.locator('h1').textContent()).trim();
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight / 2));
    await page.locator('#dock [data-lead]').click();
    await expect(page.locator('#lead [name="vacancy"]')).toHaveValue(title);
  });
});

test('фільтри: при відкритті вікна фокус на заголовку, а не на списку «Сфера» (інакше на iPhone одразу відкривається вибір)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/vakansii/');
  await page.locator('.vf-open').click();
  await expect(page.locator('#vfilter')).toBeVisible();
  const tag = await page.evaluate(() => document.activeElement.tagName);
  expect(tag).not.toBe('SELECT');
  await expect(page.locator('#vf-title')).toBeFocused();
});
