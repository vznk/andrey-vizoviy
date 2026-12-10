// Критерій 9: адмінка вакансій на телефоні. Вакансії, які тут змінюються, створює сам тест («Автотест …»).
const { test, expect } = require('@playwright/test');

const BASE = 'http://localhost:8790';
async function signIn(page) {
  const r = await page.request.post('/api/admin/login/dev', { data: { token: 'e2e' }, headers: { Origin: BASE } });
  expect(r.ok()).toBe(true);
}
// З 2026-12-10 сторінку входу бачить лише «свій пристрій» (мітка після першого входу), інакше 404.
const { createHash } = require('node:crypto');
async function own(page) {
  const mark = createHash('sha256').update('dev:test').digest('hex').slice(0, 32);
  await page.context().addCookies([{ name: 'av_dev', value: mark, url: BASE }]);
}
async function createVia(page, title, extra = async () => {}) {
  await page.request.post('/api/admin/partners', { data: { name: 'Секрет Партнер ТОВ' }, headers: { Origin: BASE } });  // 409, якщо вже є
  await page.goto('/admin/#/new');
  await page.reload();  // якщо форма вже була відкрита (той самий адрес), список партнерів має підтягнутися заново
  await page.locator('[name="uk.title"]').fill(title);
  await page.locator('[name="uk.city"]').fill('Вроцлав');
  await page.locator('[name="rate.amount"]').first().fill('30');
  await page.locator('[name="uk.schedule"]').fill('8 год, 5 днів');
  await page.locator('[name="common.housing_free"]').check();
  await page.locator('details.adm-more summary').click();  // «Партнер» тепер у «Ще умови» (аудит UI/UX, п.11)
  // З 2026-12-10 партнер вибирається зі списку партнерів (SPEC «Адмінка: компактний список…»)
  await page.locator('select[name="partner"]').selectOption('Секрет Партнер ТОВ');
  await extra();
  await page.locator('#save').click();
  await expect(page.locator('.toast')).toContainText('Збережено');
  await expect(page).toHaveURL(/#\/edit\/\d+$/);
  return Number(page.url().match(/(\d+)$/)[1]);
}

test.describe('адмінка', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 390, height: 844 }));

  test('без входу: кнопка «Увійти через Telegram» → посилання на бота й очікування; сторінка закрита від пошуку', async ({ page }) => {
    await own(page);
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
    await page.locator('#more').click();
    await page.locator('#copy').click();
    await expect(page.locator('[name="uk.title"]')).toHaveValue('Автотест Редагування 2 (копія)');
    await expect(page.locator('[name="status"][value="hidden"]')).toBeChecked();
    const copyId = Number(page.url().match(/(\d+)$/)[1]);
    expect(copyId).not.toBe(id);
    await page.goto('/admin/');
    const row = page.locator('.adm-item', { hasText: 'Автотест Редагування 2' }).filter({ hasNotText: 'копія' });
    // З 2026-12-10 статус у списку — перемикач і меню «⋯» (варіант B)
    await row.locator('.adm-dots').click();
    await page.locator('.adm-pop [data-act="off"]').click();
    await expect(page.locator('.toast')).toContainText('Неактивна');
    const pub = await page.request.get('/vakansii/avtotest-redahuvannia-2-vrotslav/', { headers: { Cookie: '' } });
    expect([404, 200]).toContain(pub.status());
    for (const vid of [id, copyId]) {
      await page.goto(`/admin/#/edit/${vid}`);
      await page.locator('#more').click();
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

test.describe('адмінка: виправлення за аудитом UI/UX (2026-12-10)', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 390, height: 844 }));

  test('1. «Назад» браузера з незбереженими змінами питає підтвердження', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/');
    await page.goto('/admin/#/new');
    await page.locator('[name="uk.title"]').fill('Незбережена');
    await page.goBack();
    await expect(page.locator('#confirm')).toBeVisible();
    await page.locator('#confirm-no').click();
    await expect(page.locator('[name="uk.title"]')).toHaveValue('Незбережена');
  });
  test('1. чернетка: після перезавантаження пропонує відновити', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/#/new');
    await page.locator('[name="uk.title"]').fill('Чернетка вакансії');
    await page.waitForTimeout(800);
    await page.reload();
    await page.locator('#draft-restore').click();
    await expect(page.locator('[name="uk.title"]')).toHaveValue('Чернетка вакансії');
  });
  test('2–3. вхід: під час очікування лише кнопка бота; помилка червона з role=alert', async ({ page }) => {
    await page.route('**/api/admin/login/check**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"expired"}' }));
    await own(page);
    await page.goto('/admin/');
    await page.locator('#login-btn').click();
    await expect(page.locator('#login-err')).toBeVisible();
    await expect(page.locator('#login-err')).toHaveAttribute('role', 'alert');
    expect(await page.locator('#login-err').evaluate((e) => getComputedStyle(e).color)).toBe('rgb(180, 35, 24)');
  });
  test('2. вхід: кнопка «Увійти» ховається, поки чекаємо бота', async ({ page }) => {
    await page.route('**/api/admin/login/check**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"pending"}' }));
    await own(page);
    await page.goto('/admin/');
    await page.locator('#login-btn').click();
    await expect(page.locator('#tg-link')).toBeVisible();
    await expect(page.locator('#login-btn')).toBeHidden();
  });
  test('4–6. панель в один ряд, «Видалити» в меню «⋯», тост угорі, панель ховається, коли відкрита клавіатура', async ({ page }) => {
    await signIn(page);
    const id = await createVia(page, 'Автотест Панель');
    const bar = page.locator('.adm-bar');
    expect(await bar.evaluate((e) => e.getBoundingClientRect().height)).toBeLessThanOrEqual(80);
    await expect(page.locator('#delete')).toBeHidden();
    await page.locator('#more').click();
    await expect(page.locator('#delete')).toBeVisible();
    await page.keyboard.press('Escape');
    // чекаємо відповідь сервера: після неї форма перемальовується, і фокус, поставлений раніше, зникає
    const saved = page.waitForResponse((r) => r.url().includes('/api/admin/vacancies/') && r.request().method() === 'PUT');
    await page.locator('#save').click();
    await saved;
    await page.waitForTimeout(100);
    const t = await page.locator('.toast').boundingBox();
    expect(t.y, 'тост угорі').toBeLessThan(200);
    await page.locator('[name="uk.title"]').focus();
    await expect(bar, 'без клавіатури панель на місці').toBeVisible();
    await page.setViewportSize({ width: 390, height: 480 });  // імітуємо відкриту екранну клавіатуру
    await expect(bar).toBeHidden();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.request.delete(`/api/admin/vacancies/${id}`, { headers: { Origin: BASE } });
  });
  test('7. поля не жирні, підказки світлі й тонкі', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/#/new');
    const w = await page.locator('[name="uk.title"]').evaluate((e) => [getComputedStyle(e).fontWeight, getComputedStyle(e, '::placeholder').fontWeight]);
    expect(Number(w[0])).toBeLessThanOrEqual(500);
    expect(Number(w[1])).toBeLessThanOrEqual(400);
  });
  test('8. помилки: червона рамка, фокус на першому полі, перелік у тості', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/#/new');
    await page.locator('#save').click();
    await expect(page.locator('[name="uk.title"]')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('[name="uk.title"]')).toBeFocused();
    await expect(page.locator('.toast')).toContainText('Не заповнено');
    await page.locator('[name="uk.title"]').fill('x');
    await expect(page.locator('[name="uk.title"]')).not.toHaveAttribute('aria-invalid', 'true');
  });
  test('10–11. ставка: «Нетто, зл/год» і «Кому ця ставка»; рідкісні поля під «Ще умови»', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/#/new');
    await expect(page.locator('[data-rate] label').first()).toContainText('Нетто, зл/год');
    await expect(page.locator('[data-rate]').first()).toContainText('Кому ця ставка');
    const more = page.locator('details.adm-more');
    await expect(more).toHaveCount(1);
    expect(await more.evaluate((d) => d.open)).toBe(false);
    await expect(more.locator('[name="uk.region"]')).toHaveCount(1);
  });
  test('12. вимкнений переклад виглядає вимкненим, підказка зрозуміла', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/#/new');
    expect(Number(await page.locator('#translate').evaluate((e) => getComputedStyle(e).opacity))).toBeLessThan(1);
    await expect(page.locator('#translate-hint')).toContainText('Автопереклад поки вимкнено');
  });
  test('13. підтвердження закривається Esc і тапом по фону', async ({ page }) => {
    await signIn(page);
    const id = await createVia(page, 'Автотест Діалог');
    await page.locator('#more').click();
    await page.locator('#delete').click();
    await expect(page.locator('#confirm')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#confirm')).toBeHidden();
    await page.locator('#more').click();
    await page.locator('#delete').click();
    await page.mouse.click(10, 10);
    await expect(page.locator('#confirm')).toBeHidden();
    await page.request.delete(`/api/admin/vacancies/${id}`, { headers: { Origin: BASE } });
  });
  test('14. фото: підписи блоків', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/#/new');
    await expect(page.locator('#photo-box')).toContainText('Головне фото');
    await expect(page.locator('#gallery-box')).toContainText('Житло та умови');
  });
  test('15. список: заглушка фото в квадраті (фільтри з 2026-12-10 — в один рядок, див. admin-list.spec)', async ({ page }) => {
    await signIn(page);
    await page.goto('/admin/');
    await expect(page.locator('.adm-item').first()).toBeVisible();
    const ph = page.locator('span.adm-thumb').first();
    if (await ph.count()) expect(await ph.evaluate((e) => getComputedStyle(e).display)).toBe('grid');
  });
  test('9. вакансія з минулою «Актуальна до»: пояснення в списку', async ({ page }) => {
    await signIn(page);
    const { sampleInput } = await import('./unit/fixtures.mjs');
    const v = sampleInput({ valid_until: '2020-01-01' }); v.uk = { ...v.uk, title: 'Автотест Прострочена' };
    const r = await page.request.post('/api/admin/vacancies', { data: v, headers: { Origin: BASE } });
    const { id } = await r.json();
    await page.goto('/admin/');
    await expect(page.locator('.adm-item', { hasText: 'Автотест Прострочена' }).locator('.adm-expired')).toContainText('Актуальна до');
    await page.request.delete(`/api/admin/vacancies/${id}`, { headers: { Origin: BASE } });
  });
});

test.describe('адмінка на телефоні: аудит 2 (2026-12-10)', () => {
  test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 360, height: 740 }); await signIn(page); });

  test('є бокові відступи у списку і формі; довге слово в назві не розтягує сторінку', async ({ page }) => {
    const long = 'Автотест-Комплектувальник-замовлень-без-пробілів-дуже-довгий';
    await createVia(page, long);
    for (const url of ['/admin/#/', page.url().replace(BASE, '')]) {
      await page.goto(url);
      await page.waitForTimeout(300);
      const box = await page.locator(url.includes('edit') ? 'form fieldset' : '.adm-item').first().boundingBox();
      expect(box.x, url + ': відступ зліва').toBeGreaterThanOrEqual(12);
      expect(360 - (box.x + box.width), url + ': відступ справа').toBeGreaterThanOrEqual(12);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), url + ': без прокрутки вбік').toBeLessThanOrEqual(360);
    }
  });

  test('ставка на вузькому екрані: «Кому ця ставка» на всю ширину; «Дата» і «Місць» на одній висоті', async ({ page }) => {
    await page.goto('/admin/#/new');
    const desc = await page.locator('.adm-rep__row:not(.adm-rep__row--date)').first().locator('input[name="rate.uk"]').boundingBox();
    expect(desc.width).toBeGreaterThanOrEqual(280);
    await page.locator('text=+ Додати дату').click();
    const row = page.locator('.adm-rep__row--date').first();
    const a = await row.locator('input[type="date"]').boundingBox(), b = await row.locator('input[type="number"]').boundingBox();
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(a.height - b.height)).toBeLessThanOrEqual(1);
  });
});

test('ставка: галочки «Чоловіки / Жінки / Пари» замість ручного тексту → підпис на сайті (2026-12-10)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  const id = await createVia(page, 'Автотест Кому ставка', async () => {
    const row = page.locator('[data-rate]').first();
    await expect(row.locator('.adm-who')).toContainText('Кому ця ставка');
    for (const w of ['Чоловіки', 'Жінки', 'Пари']) {
      const chip = row.locator('label.adm-chip', { hasText: w });
      await expect(chip).toBeVisible();
      expect((await chip.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
    await row.locator('label.adm-chip', { hasText: 'Чоловіки' }).click();
    await row.locator('label.adm-chip', { hasText: 'Пари' }).click();
    await row.locator('[name="rate.uk"]').fill('студенти до 26');
  });
  const v = await (await page.request.get(`/api/admin/vacancies/${id}`)).json();
  expect(v.common.rates[0].who).toEqual(['men', 'couples']);
  await page.reload();
  await expect(page.locator('[data-rate]').first().locator('input[name="rate.who"][value="men"]')).toBeChecked();
  await expect(page.locator('[data-rate]').first().locator('input[name="rate.who"][value="women"]')).not.toBeChecked();
  const href = await page.locator('#preview').getAttribute('href');
  await page.goto(href);
  await expect(page.locator('.vrates')).toContainText('Чоловіки, пари · студенти до 26');
  await page.request.delete(`/api/admin/vacancies/${id}`, { headers: { Origin: BASE } });
});
