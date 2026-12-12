// Перелінковка статей (2026-12-12): кожна стаття в тексті веде на сторінку візи
// і щонайменше на 2 інші статті своєю мовою; сторінка «Робоча віза» перелічує всі статті.
const { test, expect } = require('@playwright/test');

const G = {
  uk: ['/videoveryfikatsiya-na-vizu/', '/dokumenty-na-robochu-vizu/', '/vidkryty-vizu-perebuvaiuchy-za-kordonom/', '/vyizd-z-polshchi-pislia-podachi-na-kartu-pobytu/'],
  ru: ['/ru/videoverifikatsiya-na-vizu/', '/ru/dokumenty-na-rabochuyu-vizu/', '/ru/otkryt-vizu-nakhodyas-za-granitsei/', '/ru/vyezd-iz-polshi-posle-podachi-na-kartu-pobyta/'],
};
const VISA = { uk: '/robocha-viza/', ru: '/ru/rabochaya-viza/' };

for (const L of ['uk', 'ru']) {
  for (const path of G[L]) {
    test(`${path}: у тексті посилання на «Робочу візу» і на 2+ інші статті`, async ({ page }) => {
      await page.goto(path);
      const hrefs = await page.locator('.article section a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      const others = new Set(hrefs.filter((h) => G[L].includes(h) && h !== path));
      expect(others.size, `інші статті: ${[...others]}`).toBeGreaterThanOrEqual(2);
      expect(hrefs).toContain(VISA[L]);
      // без посилань на іншу мову
      const other = L === 'uk' ? G.ru : G.uk;
      expect(hrefs.filter((h) => other.includes(h))).toEqual([]);
    });
  }

  test(`${VISA[L]}: блок «Корисні статті» містить усі статті`, async ({ page }) => {
    await page.goto(VISA[L]);
    for (const g of G[L]) await expect(page.locator(`main a[href="${g}"]`).first()).toBeVisible();
  });
}
