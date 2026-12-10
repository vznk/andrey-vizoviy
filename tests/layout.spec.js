// Критерії 2, 3, 6: без горизонтальної прокрутки, звернення на першому екрані, контраст, розмір кнопок
const { test, expect } = require('@playwright/test');
const { ALL } = require('./pages');

const WIDTHS = [320, 390, 768, 1024, 1440];

// Сторінка має відкриватися (200) і бути в новому дизайні, інакше перевірки нижче нічого не означають
async function open(page, path) {
  const res = await page.goto(path, { waitUntil: 'load' });
  expect(res.status(), `${path}: код відповіді`).toBe(200);
  await expect(page.locator('link[href^="/css/site.css"]'), `${path}: новий дизайн`).toHaveCount(1);
}

for (const path of ALL) {
  test(`${path}: без горизонтальної прокрутки на 320–1440 px`, async ({ page }) => {
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w, height: 800 });
      await open(page, path);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, `ширина ${w}`).toBeLessThanOrEqual(0);
    }
  });

  // Виняток — сторінка «Вакансії»: там нижньої панелі немає за рішенням замовника (2026-12-10).
  const noDock = ['/vakansii/', '/ru/vakansii/'].includes(path);
  (noDock ? test.skip : test)(`${path}: на телефоні 390×844 звернення видно на першому екрані`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, path);
    await expect(page.locator('header [data-lead]'), 'у шапці кнопки заявки немає (рішення 2026-12-09)').toHaveCount(0);
    const visible = await page.evaluate(() => {
      const inView = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight; };
      const dock = document.querySelector('#dock');
      const dockShown = dock && dock.classList.contains('is-visible') && inView(dock);
      const hero = document.querySelector('main [data-lead], main a[href^="tel:"], main a[href^="viber:"]');
      return Boolean(dockShown || (hero && inView(hero)));
    });
    expect(visible, 'нижня панель або кнопка звернення на першому екрані').toBe(true);
  });

  test(`${path}: контраст тексту і розмір кнопок`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, path);
    const res = await page.evaluate(() => {
      const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
      const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
        .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      const bgOf = (el) => {
        for (let n = el; n; n = n.parentElement) {
          const s = getComputedStyle(n);
          if (s.backgroundImage !== 'none' && !s.backgroundImage.startsWith('linear-gradient')) return null; // текст на фото не рахуємо
          const c = rgb(s.backgroundColor);
          if (c.length === 3 || c[3] === 1) return c.slice(0, 3);
          if (s.backgroundImage.startsWith('linear-gradient')) { const g = rgb(s.backgroundImage); return g.slice(0, 3); }
        }
        return [255, 255, 255];
      };
      const bad = [];
      const nodes = [...document.querySelectorAll('main p, main li, main h1, main h2, main h3, main a, main button, main label, main small, main td, header a, header button, footer p, footer a')];
      for (const el of nodes) {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (!r.width || s.visibility === 'hidden' || s.opacity === '0' || !el.textContent.trim()) continue;
        if (s.color.includes('rgba') && rgb(s.color)[3] === 0) continue; // текст із градієнтом (логотип)
        const bg = bgOf(el);
        if (!bg) continue;
        const size = parseFloat(s.fontSize), bold = Number(s.fontWeight) >= 700;
        const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
        const k = ratio(rgb(s.color).slice(0, 3), bg);
        if (k < need) bad.push(`${el.tagName.toLowerCase()} «${el.textContent.trim().slice(0, 30)}» ${k.toFixed(2)}`);
      }
      const small = [...document.querySelectorAll('.btn, button, [data-lead], .dock a')]
        .filter((el) => { const r = el.getBoundingClientRect(); return r.width && getComputedStyle(el).visibility !== 'hidden' && (r.height < 44 || r.width < 44); })
        .map((el) => `«${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 25)}» ${Math.round(el.getBoundingClientRect().width)}×${Math.round(el.getBoundingClientRect().height)}`);
      return { bad: [...new Set(bad)], small: [...new Set(small)] };
    });
    expect(res.bad, 'контраст від 4.5:1 (великий текст від 3:1)').toEqual([]);
    expect(res.small, 'кнопки від 44×44 px').toEqual([]);
  });
}
