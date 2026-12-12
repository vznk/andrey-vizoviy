// Детальна аналітика Umami (SPEC «Детальна аналітика Umami», 2026-12-10).
// Підміняємо window.umami і збираємо всі події; заявки перехоплюються, у Telegram нічого не йде.
const { test, expect } = require('@playwright/test');

const NAME = 'Тарас', PHONE = '671234567';

async function spy(page) {
  await page.addInitScript(() => {
    window.__ev = [];
    window.umami = { track: (n, p) => window.__ev.push({ n, p: p || {} }) };
  });
  await page.route('**/analytics.zavalniuk.dev/**', (r) => r.abort());
  await page.route('**/api/lead', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
}
const events = (page) => page.evaluate(() => window.__ev);
const find = async (page, name) => (await events(page)).filter((e) => e.n === name);
const waitEv = (page, name) => expect.poll(async () => (await find(page, name)).length, { message: name }).toBeGreaterThan(0);

test.describe('аналітика Umami', () => {
  test('1. заявка: lead_start, lead_invalid, generate_lead з vacancy/form/source; без імені й телефону', async ({ page }) => {
    await spy(page);
    await page.goto('/');
    const f = page.locator('#lead-inline form.lform');
    await f.locator('[type="submit"]').click();
    await waitEv(page, 'lead_invalid');
    expect((await find(page, 'lead_invalid'))[0].p.field).toBe('phone');
    await f.locator('input[name="name"]').fill(NAME);
    await waitEv(page, 'lead_start');
    expect((await find(page, 'lead_start')).length).toBe(1);
    await f.locator('input[name="phone"]').fill(PHONE);
    expect((await find(page, 'lead_start')).length).toBe(1);  // лише раз на форму
    await f.locator('[type="submit"]').click();
    await waitEv(page, 'generate_lead');
    const g = (await find(page, 'generate_lead'))[0].p;
    expect(g.form).toBe('inline');
    expect(g).toHaveProperty('source');
    expect(g).toHaveProperty('contact');
    const all = JSON.stringify(await events(page));
    expect(all).not.toContain(NAME);
    expect(all).not.toContain(PHONE);
  });

  test('1. вакансія: vacancy_view, вікно заявки з вакансії передає назву, generate_lead з vacancy', async ({ page }) => {
    await spy(page);
    await page.goto('/vakansii/');
    await page.locator('.vac .vac__link').first().click();
    await page.waitForURL(/\/vakansii\/.+/);
    await waitEv(page, 'vacancy_view');
    const title = (await find(page, 'vacancy_view'))[0].p.vacancy;
    expect(title).toBeTruthy();
    await page.locator('[data-lead="vacancy"]').first().click();
    await waitEv(page, 'lead_form_open');
    const o = (await find(page, 'lead_form_open'))[0].p;
    expect(o.vacancy).toBe(title);
    expect(o.form).toBe('docs');
    const f = page.locator('#lead form.lform');
    await f.locator('input[name="phone"]').fill(PHONE);
    await f.locator('[type="submit"]').click();
    await waitEv(page, 'generate_lead');
    const g = (await find(page, 'generate_lead'))[0].p;
    expect(g.vacancy).toBe(title);
    expect(g.form).toBe('modal');
  });

  test('1. клік по картці вакансії: vacancy_click з назвою, номером і списком', async ({ page }) => {
    await spy(page);
    await page.goto('/vakansii/');
    // Не переходимо по посиланню, щоб устигнути прочитати подію.
    await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('.vac__link')) e.preventDefault(); }));
    await page.locator('.vac .vac__link').nth(1).click();
    await waitEv(page, 'vacancy_click');
    const p = (await find(page, 'vacancy_click'))[0].p;
    expect(p.position).toBe(2);
    expect(p.list).toBe('jobs');
    expect(p.vacancy).toBeTruthy();
    expect(await find(page, 'button_click')).toHaveLength(0);
  });

  test('1. фільтр, меню, мова', async ({ page }) => {
    await spy(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/vakansii/');
    await page.locator('.vf-open').click();
    await waitEv(page, 'filter_open');
    await page.keyboard.press('Escape');
    await page.locator('.burger').click();
    await waitEv(page, 'menu_open');
    await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('.lang a')) e.preventDefault(); }));
    await page.locator('#menu .lang a').click();
    await waitEv(page, 'lang_switch');
    expect((await find(page, 'lang_switch'))[0].p.to).toBe('ru');
  });

  test('1. фото віз, FAQ, глибина прокрутки', async ({ page }) => {
    await spy(page);
    await page.goto('/robocha-viza/');
    await page.locator('.visas__item').first().click();
    await waitEv(page, 'photo_open');
    expect((await find(page, 'photo_open'))[0].p.kind).toBe('visa');
    await page.locator('#lightbox .x').click();
    await page.locator('#faq summary').first().click();
    await waitEv(page, 'faq_open');
    expect((await find(page, 'faq_open'))[0].p.question.length).toBeGreaterThan(5);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(async () => (await find(page, 'scroll_depth')).map((e) => e.p.depth).sort()).toEqual([50, 90]);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    expect((await find(page, 'scroll_depth')).length).toBe(2);  // раз на сторінку
  });

  test('3. старі події лишилися: telegram_click, phone_call', async ({ page }) => {
    await spy(page);
    await page.goto('/kontakty/');
    await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }));
    await page.locator('.clink[href^="tel:+380962517686"]').click();
    await page.locator('.clink[href*="t.me"]').first().click();
    await waitEv(page, 'phone_call');
    await waitEv(page, 'telegram_click');
  });
});
