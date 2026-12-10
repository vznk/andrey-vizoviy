// Адмінка 2026-12-10: компактний список (варіант B), партнери, договір. Див. SPEC «Адмінка: компактний список…».
const { test, expect } = require('@playwright/test');

const BASE = 'http://localhost:8790';
const H = { headers: { Origin: BASE } };
async function signIn(page) {
  const r = await page.request.post('/api/admin/login/dev', { data: { token: 'e2e' }, ...H });
  expect(r.ok()).toBe(true);
}
async function mkVac(page, title, over = {}) {
  const { sampleInput } = await import('./unit/fixtures.mjs');
  const { common, ...rest } = over;  // common доповнюємо, а не замінюємо цілком
  const v = sampleInput(rest); v.uk = { ...v.uk, title, city: 'Вроцлав' };
  if (common) v.common = { ...v.common, ...common };
  const r = await page.request.post('/api/admin/vacancies', { data: v, ...H });
  expect(r.status()).toBe(201);
  return (await r.json()).id;
}
const delVac = (page, id) => page.request.delete(`/api/admin/vacancies/${id}`, H);
async function mkPartner(page, name) {
  const r = await page.request.post('/api/admin/partners', { data: { name }, ...H });
  if (r.status() === 409) return (await (await page.request.get('/api/admin/partners')).json()).items.find((p) => p.name === name).id;
  return (await r.json()).id;
}
const card = (page, title) => page.locator('.adm-item', { hasText: title });

test.describe('адмінка: список варіант B', () => {
  test('2. телефон 390: ≥ 5 карток на першому екрані, під назвою лише місто', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    const ids = [];
    for (let i = 1; i <= 4; i++) ids.push(await mkVac(page, `Автотест Компакт ${i}`));
    await page.goto('/admin/');
    await expect(card(page, 'Автотест Компакт 1')).toBeVisible();
    const tabsTop = await page.locator('.adm-tabbar').evaluate((e) => e.getBoundingClientRect().top);
    const fully = await page.locator('.adm-item').evaluateAll((els, t) => els.filter((e) => e.getBoundingClientRect().bottom <= t).length, tabsTop);
    expect(fully).toBeGreaterThanOrEqual(5);
    await expect(card(page, 'Автотест Компакт 1').locator('.adm-meta')).toHaveText('Вроцлав');
    for (const id of ids) await delVac(page, id);
  });

  test('2. ПК 1280: місто й ставка, підпис біля перемикача, бокова панель замість вкладок', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await signIn(page);
    const id = await mkVac(page, 'Автотест ПК');
    await page.goto('/admin/');
    const c = card(page, 'Автотест ПК');
    await expect(c.locator('.adm-meta')).toContainText('Вроцлав');
    await expect(c.locator('.adm-meta')).toContainText('зл');
    await expect(c.locator('.adm-sw__label')).toHaveText('На сайті');
    await expect(page.locator('.adm-side')).toBeVisible();
    await expect(page.locator('.adm-tabbar')).toBeHidden();
    await expect(page.locator('.adm-fab')).toBeHidden();
    await delVac(page, id);
  });

  test('3. перемикач: на сайті ↔ прихована; у неактивної вимкнений', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    const id = await mkVac(page, 'Автотест Перемикач');
    const off = await mkVac(page, 'Автотест Неактивна', { status: 'inactive' });
    await page.goto('/admin/');
    const sw = card(page, 'Автотест Перемикач').locator('[role="switch"]');
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    expect((await sw.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await sw.click();
    await expect(page.locator('.toast')).toContainText('Прихована');
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    expect((await (await page.request.get(`/api/admin/vacancies/${id}`)).json()).status).toBe('hidden');
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    expect((await (await page.request.get(`/api/admin/vacancies/${id}`)).json()).status).toBe('active');
    await expect(card(page, 'Автотест Неактивна').locator('[role="switch"]')).toBeDisabled();
    await expect(card(page, 'Автотест Неактивна')).toContainText('Неактивна');
    await delVac(page, id); await delVac(page, off);
  });

  test('3. прострочена: мітка «Прострочена», перемикач вимкнений, посилання «Змінити дату»', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    const id = await mkVac(page, 'Автотест Минула', { valid_until: '2020-01-01' });
    await page.goto('/admin/');
    const c = card(page, 'Автотест Минула');
    await expect(c.locator('.adm-badge')).toHaveText('Прострочена');
    await expect(c.locator('[role="switch"]')).toBeDisabled();
    await expect(c.locator(`.adm-expired a[href="#/edit/${id}"]`)).toHaveText('Змінити дату');
    await delVac(page, id);
  });

  test('4. меню «⋯»: копія, зняти з сайту, видалення з підтвердженням', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    const id = await mkVac(page, 'Автотест Меню');
    await page.goto('/admin/');
    const c = card(page, 'Автотест Меню').filter({ hasNotText: 'копія' });
    await c.locator('.adm-dots').click();
    await page.locator('.adm-pop [data-act="copy"]').click();
    await expect(card(page, 'Автотест Меню (копія)')).toBeVisible();
    await c.locator('.adm-dots').click();
    await page.locator('.adm-pop [data-act="off"]').click();
    await expect(page.locator('.toast')).toContainText('Неактивна');
    expect((await (await page.request.get(`/api/admin/vacancies/${id}`)).json()).status).toBe('inactive');
    for (const t of ['Автотест Меню (копія)', 'Автотест Меню']) {
      const x = card(page, t).first();
      await x.locator('.adm-dots').click();
      await page.locator('.adm-pop [data-act="delete"]').click();
      await page.locator('#confirm-yes').click();
      await expect(page.locator('.toast')).toContainText('Видалено');
    }
    await expect(card(page, 'Автотест Меню')).toHaveCount(0);
  });

  test('2. фільтри в один рядок', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page);
    await page.goto('/admin/');
    await expect(page.locator('.adm-item').first()).toBeVisible();
    const tops = await page.locator('[data-filter]').evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().top)))]);
    expect(tops).toHaveLength(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
});

test.describe('адмінка: вкладки і партнери', () => {
  test('5. вкладки внизу і «+»: вакансії → нова вакансія; партнери → новий партнер', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    await page.goto('/admin/');
    await expect(page.locator('.adm-tabbar a[href="#/"]')).toHaveAttribute('aria-current', 'page');
    await page.locator('.adm-fab').click();
    await expect(page).toHaveURL(/#\/new$/);
    await expect(page.locator('.adm-tabbar')).toBeHidden();
    await page.goto('/admin/#/partners');
    await expect(page.locator('.adm-tabbar a[href="#/partners"]')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.adm-top h1')).toHaveText('Партнери');
    await page.locator('.adm-fab').click();
    await expect(page).toHaveURL(/#\/partner\/new$/);
    await expect(page.locator('[name="p.name"]')).toBeVisible();
  });

  test('1,5. новий партнер через форму → у списку з кількістю вакансій; «Показати вакансії»', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    const name = 'Автотест Партнер ' + Date.now();
    await page.goto('/admin/#/partner/new');
    await page.locator('#psave').click();
    await expect(page.locator('.err[data-for="name"]')).toBeVisible();
    await page.locator('[name="p.name"]').fill(name);
    await page.locator('[name="p.contact"]').fill('Марек');
    await page.locator('[name="p.phone"]').fill('+48 500 100 200');
    await page.locator('#psave').click();
    await expect(page.locator('.toast')).toContainText('Збережено');
    const vid = await mkVac(page, 'Автотест Вакансія Партнера', { partner: name });
    await page.goto('/admin/#/partners');
    const row = page.locator('.adm-item', { hasText: name });
    await expect(row).toContainText('Марек');
    await expect(row).toContainText('1 вакансія');
    await row.locator('a').first().click();
    await page.locator('#pshow').click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('.adm-item')).toHaveCount(1);
    await expect(card(page, 'Автотест Вакансія Партнера')).toBeVisible();
    await delVac(page, vid);
  });

  test('8. партнера з вакансіями не видалити: показує кількість', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    const name = 'Автотест Зайнятий ' + Date.now();
    const pid = await mkPartner(page, name);
    const vid = await mkVac(page, 'Автотест Зайнята вакансія', { partner: name });
    await page.goto(`/admin/#/partner/${pid}`);
    await page.locator('#pdelete').click();
    await expect(page.locator('.toast')).toContainText('Є 1 вакансія з цим партнером');
    expect((await (await page.request.get('/api/admin/partners')).json()).items.some((p) => p.id === pid)).toBe(true);
    await delVac(page, vid);
    await page.goto(`/admin/#/partner/${pid}`);
    await page.reload();  // той самий адрес — без перезавантаження лишилася б стара кількість вакансій
    await page.locator('#pdelete').click();
    await page.locator('#confirm-yes').click();
    await expect(page.locator('.toast')).toContainText('Видалено');
    await expect(page).toHaveURL(/#\/partners$/);
  });

  test('6. партнер у вакансії: випадний список і «+ Новий партнер…» прямо у формі', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    const name = 'Автотест З форми ' + Date.now();
    await page.goto('/admin/#/new');
    await page.locator('details.adm-more summary').click();
    const sel = page.locator('select[name="partner"]');
    await expect(sel.locator('option').first()).toHaveText('Без партнера');
    await sel.selectOption('__new');
    await page.locator('#partner-new-name').fill(name);
    await page.locator('#partner-new-add').click();
    await expect(sel).toHaveValue(name);
    expect((await (await page.request.get('/api/admin/partners')).json()).items.some((p) => p.name === name)).toBe(true);
  });

  test('7. договір: випадний список з 2 варіантів; старе інше значення не губиться', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    await page.goto('/admin/#/new');
    const sel = page.locator('select[name="common.contract"]');
    await expect(sel.locator('option')).toHaveText(['Umowa o pracę', 'Umowa zlecenie']);
    const id = await mkVac(page, 'Автотест Договір', { common: { contract: 'Umowa tymczasowa' } });
    await page.goto(`/admin/#/edit/${id}`);
    await expect(page.locator('select[name="common.contract"]')).toHaveValue('Umowa tymczasowa');
    await delVac(page, id);
  });
});
