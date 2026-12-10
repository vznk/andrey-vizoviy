// Критерії 1, 4, 5, 9, 10, 15: сторінки відкриваються, SEO-теги, розмітка, старі адреси, sitemap
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const { ORIGIN, UA, ALL, pairOf, KEEP } = require('./pages');

const meta = {};

for (const path of ALL) {
  test(`сторінка ${path}: відкривається, SEO-теги, розмітка`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !/favicon|fonts\.g/.test(m.text()) && errors.push(m.text()));
    const res = await page.goto(path, { waitUntil: 'load' });
    expect(res.status(), 'код відповіді').toBe(200);
    await expect(page.locator('link[href^="/css/site.css"]'), 'новий дизайн').toHaveCount(1);

    const info = await page.evaluate(() => ({
      title: document.title,
      desc: document.querySelector('meta[name="description"]')?.content || '',
      canonical: document.querySelector('link[rel="canonical"]')?.href || '',
      h1: document.querySelectorAll('h1').length,
      lang: document.documentElement.lang,
      alt: Object.fromEntries([...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => [l.hreflang, l.href])),
      ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent),
      faqVisible: [...document.querySelectorAll('#faq summary')].map((s) => s.textContent.trim()),
    }));

    expect(info.title.length, 'title до 60 символів').toBeLessThanOrEqual(60);
    expect(info.title.length).toBeGreaterThan(10);
    expect(info.desc.length, 'description 50–160 символів').toBeGreaterThanOrEqual(50);
    expect(info.desc.length).toBeLessThanOrEqual(160);
    expect(info.h1, 'один H1').toBe(1);
    expect(info.canonical).toBe(ORIGIN + path);
    expect(info.lang).toBe(path.startsWith('/ru/') ? 'ru' : 'uk');

    // Критерій 15: кожна сторінка має пару UA/RU через hreflang
    const ua = UA.includes(path) ? path : pairOf(path);
    expect(info.alt.uk, 'hreflang uk').toBe(ORIGIN + ua);
    expect(info.alt.ru, 'hreflang ru').toBe(ORIGIN + pairOf(ua));
    expect(info.alt['x-default'], 'hreflang x-default').toBe(ORIGIN + ua);

    // Критерій 5: JSON-LD розбирається, FAQPage збігається з видимими питаннями
    expect(info.ld.length, 'є JSON-LD').toBeGreaterThan(0);
    for (const raw of info.ld) {
      const data = JSON.parse(raw);
      const faq = (data['@graph'] || [data]).find((x) => x['@type'] === 'FAQPage');
      if (faq) expect(faq.mainEntity.map((q) => q.name)).toEqual(info.faqVisible);
    }

    // Критерій 9: статті, що вже в Google, зберегли заголовок
    if (KEEP[path]) expect(info.title).toBe(KEEP[path]);

    expect(errors, 'без помилок у консолі').toEqual([]);
    meta[path] = info;
  });
}

test('title і description унікальні на всіх сторінках', async ({ request }) => {
  const seen = { title: new Map(), desc: new Map() };
  for (const path of ALL) {
    const html = await (await request.get(path)).text();
    const title = (html.match(/<title>([^<]*)/) || [])[1];
    const desc = (html.match(/<meta name="description" content="([^"]*)/) || [])[1];
    for (const [k, v] of [['title', title], ['desc', desc]]) {
      expect(seen[k].has(v), `${k} повторюється: ${path} і ${seen[k].get(v)}`).toBe(false);
      seen[k].set(v, path);
    }
  }
});

test('старі якорі головної існують: #about, #services, #reviews, #contacts', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('link[href^="/css/site.css"]'), 'новий дизайн').toHaveCount(1);
  for (const id of ['about', 'services', 'reviews', 'contacts']) {
    await expect(page.locator(`#${id}`), `#${id}`).toHaveCount(1);
  }
});

test('sitemap і llms.txt містять усі сторінки', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const llms = await (await request.get('/llms.txt')).text();
  for (const path of ALL) expect(sitemap, `sitemap: ${path}`).toContain(`<loc>${ORIGIN}${path}</loc>`);
  for (const path of UA) expect(llms, `llms.txt: ${path}`).toContain(ORIGIN + path);
});

test('тестові адреси *.pages.dev закриті від індексації, службові файли не віддаються', async () => {
  const headers = fs.readFileSync('_headers', 'utf8');
  expect(headers).toMatch(/andriy-vizoviy\.pages\.dev\/\*\s+X-Robots-Tag: noindex/);
  const redirects = fs.readFileSync('_redirects', 'utf8');
  for (const p of ['/tools/*', '/tests/*', '/package.json']) expect(redirects).toContain(p);
});

// Кеш браузера: CSS/JS з версією за вмістом, щоб після виходу нових стилів телефон не тримав старі 4 години (2026-12-10).
test('сторінки підключають site.css і site.js з версією, що відповідає вмісту файлу', async ({ page }) => {
  const crypto = require('crypto'), fs = require('fs');
  const v = (f) => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex').slice(0, 10);
  for (const path of ['/', '/robocha-viza/', '/vakansii/', '/ru/']) {
    const html = await (await page.request.get(path)).text();
    expect(html, path).toContain(`/css/site.css?v=${v('css/site.css')}`);
    expect(html, path).toContain(`/js/site.js?v=${v('js/site.js')}`);
  }
  const vac = await (await page.request.get('/vakansii/')).text();
  const href = vac.match(/href="(\/vakansii\/[^"]+\/)"/)[1];
  const one = await (await page.request.get(href)).text();
  expect(one, 'сторінка вакансії').toContain(`/css/site.css?v=${v('css/site.css')}`);
  // /admin з 2026-12-10 видно лише «своєму пристрою» (мітка av_dev).
  const mark = require('node:crypto').createHash('sha256').update('dev:test').digest('hex').slice(0, 32);
  const adm = await (await page.request.get('/admin/', { headers: { Cookie: 'av_dev=' + mark } })).text();
  expect(adm).toContain(`/admin/admin.js?v=${v('admin/admin.js')}`);
});
