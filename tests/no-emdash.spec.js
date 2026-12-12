// Без довгих тире «—» на сайті (рішення замовника 2026-12-12): текст, title, description, JSON-LD.
const { test, expect } = require('@playwright/test');
const { ALL } = require('./pages');

for (const path of [...ALL, '/vakansii/sklad-temu-viskitky/', '/ru/vakansii/sklad-temu-viskitki/', '/ne-isnue/']) {
  test(`${path}: немає «—»`, async ({ page }) => {
    await page.goto(path);
    const r = await page.evaluate(() => ({
      text: document.body.innerText,
      title: document.title,
      meta: [...document.querySelectorAll('meta[content]')].map((m) => m.content).join('\n'),
      ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent).join('\n'),
    }));
    for (const [k, v] of Object.entries(r)) {
      const i = v.indexOf('—');
      expect(i, `${k}: …${v.slice(Math.max(0, i - 40), i + 30)}…`).toBe(-1);
    }
  });
}
