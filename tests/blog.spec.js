// Блог: виправлення за аудитом UI/UX (2026-12-10). Тексти статей не змінюємо.
const { test, expect } = require('@playwright/test');

const GUIDES = ['/dokumenty-na-robochu-vizu/', '/ru/dokumenty-na-rabochuyu-vizu/', '/videoveryfikatsiya-na-vizu/', '/ru/videoverifikatsiya-na-vizu/',
  '/vidkryty-vizu-perebuvaiuchy-za-kordonom/', '/ru/otkryt-vizu-nakhodyas-za-granitsei/', '/vyizd-z-polshchi-pislia-podachi-na-kartu-pobytu/', '/ru/vyezd-iz-polshi-posle-podachi-na-kartu-pobyta/'];

for (const path of GUIDES) {
  test.describe(path, () => {
    test('1. кроки статті: жирне не рветься в окремий рядок, вкладені списки — без карток і номерів', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);
      const r = await page.evaluate(() => {
        const b = [...document.querySelectorAll('.article .steps li b')].map((e) => getComputedStyle(e).display);
        const nested = [...document.querySelectorAll('.article .steps li li')].map((e) => ({ border: getComputedStyle(e).borderTopWidth, before: getComputedStyle(e, '::before').content }));
        return { b, nested };
      });
      expect(r.b.every((d) => d === 'inline')).toBe(true);
      for (const n of r.nested) { expect(n.border).toBe('0px'); expect(['none', 'normal']).toContain(n.before); }
    });

    test('2. ритм тексту: відступи в абзаців і заголовків, h2 line-height ≥ 1.2', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);
      const s = await page.evaluate(() => {
        const h2 = document.querySelector('.article section h2'), p = document.querySelector('.article section > p');
        const cs = getComputedStyle(h2);
        return { h2top: parseFloat(cs.marginTop), lh: parseFloat(cs.lineHeight) / parseFloat(cs.fontSize), pb: parseFloat(getComputedStyle(p).marginBottom), h2fs: parseFloat(cs.fontSize) };
      });
      expect(s.h2top).toBeGreaterThanOrEqual(32);
      expect(s.lh).toBeGreaterThanOrEqual(1.2);
      expect(s.pb).toBeGreaterThanOrEqual(12);
      expect(s.h2fs).toBeGreaterThanOrEqual(24);
    });

    test('3–4. ПК 1440: рядок ≤ ~75 знаків; зміст справа відкритий і липкий; на телефоні — у тексті', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(path);
      const m = await page.evaluate(() => {
        const p = document.querySelector('.article section > p');
        const fs = parseFloat(getComputedStyle(p).fontSize);
        return { perLine: p.getBoundingClientRect().width / (fs * 0.5), fs };
      });
      expect(m.fs).toBeGreaterThanOrEqual(18);
      expect(m.perLine).toBeLessThanOrEqual(84);  // ~0.5em на знак ≈ 75 знаків
      const side = page.locator('.guide-side .toc');
      await expect(side).toBeVisible();
      await expect(side.locator('details')).toHaveAttribute('open', '');
      expect(await page.locator('.guide-side').evaluate((e) => getComputedStyle(e).position)).toBe('sticky');
      await expect(page.locator('.article > .toc')).toBeHidden();
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.locator('.article > .toc')).toBeVisible();
      await expect(page.locator('.guide-side')).toBeHidden();
    });

    test('5. наприкінці «Читайте також»: інша стаття, віза, вакансії', async ({ page }) => {
      await page.goto(path);
      const more = page.locator('.guide-more');
      await expect(more).toBeVisible();
      const ru = path.startsWith('/ru/');
      expect(await more.locator('a.post').count()).toBeGreaterThanOrEqual(1);
      await expect(more.locator(`a[href="${ru ? '/ru/rabochaya-viza/' : '/robocha-viza/'}"]`)).toHaveCount(1);
      await expect(more.locator(`a[href="${ru ? '/ru/vakansii/' : '/vakansii/'}"]`)).toHaveCount(1);
      await expect(more.locator(`a.post[href="${path}"]`)).toHaveCount(0);
    });

    test('6. пункти змісту ≥ 44 px; «Блог» у меню підсвічений', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);
      await page.locator('.article > .toc summary').click();
      const hs = await page.locator('.article > .toc a').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
      expect(Math.min(...hs)).toBeGreaterThanOrEqual(44);
      await page.setViewportSize({ width: 1280, height: 800 });
      await expect(page.locator(`header nav a[href="${path.startsWith('/ru/') ? '/ru/blog/' : '/blog/'}"]`).first()).toHaveAttribute('aria-current', 'page');
    });

    test('10. інфографіка відкривається на весь екран у переглядачі', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);
      const fig = page.locator('.article figure').first();
      await fig.scrollIntoViewIfNeeded();
      await fig.locator('img').click();
      await expect(page.locator('#lightbox')).toBeVisible();
      await expect(page).toHaveURL(new RegExp(path.replace(/\//g, '\\/') + '$'));
      await page.keyboard.press('Escape');
      await expect(page.locator('#lightbox')).toBeHidden();
    });
  });
}

test('7. список блогу: на картках дата оновлення і час читання', async ({ page }) => {
  for (const path of ['/blog/', '/ru/blog/']) {
    await page.goto(path);
    const cards = page.locator('.blog a.post');
    expect(await cards.count()).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < await cards.count(); i++) {
      await expect(cards.nth(i).locator('time[datetime]')).toHaveCount(1);
      await expect(cards.nth(i).locator('.post__meta')).toContainText(path.startsWith('/ru/') ? 'мин' : 'хв');
    }
  }
});
