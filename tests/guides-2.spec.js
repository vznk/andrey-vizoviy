// Два нові гайди (SPEC: «Два нові гайди в блог», 2026-12-12).
const { test, expect } = require('@playwright/test');

const NEW = [
  { path: '/vidkryty-vizu-perebuvaiuchy-za-kordonom/', pair: '/ru/otkryt-vizu-nakhodyas-za-granitsei/', img: '/img/za-kordonom/', words: ['не можна', 'CUKR', '30 днів'] },
  { path: '/ru/otkryt-vizu-nakhodyas-za-granitsei/', pair: '/vidkryty-vizu-perebuvaiuchy-za-kordonom/', img: '/img/za-kordonom/', words: ['нельзя', 'CUKR', '30 дней'] },
  { path: '/vyizd-z-polshchi-pislia-podachi-na-kartu-pobytu/', pair: '/ru/vyezd-iz-polshi-posle-podachi-na-kartu-pobyta/', img: '/img/vyizd/', words: ['безвіз', '27 квітня 2026', '6 місяців'] },
  { path: '/ru/vyezd-iz-polshi-posle-podachi-na-kartu-pobyta/', pair: '/vyizd-z-polshchi-pislia-podachi-na-kartu-pobytu/', img: '/img/vyizd/', words: ['безвиз', '27 апреля 2026', '6 месяцев'] },
];

for (const g of NEW) {
  test.describe(g.path, () => {
    test('1. JSON-LD: Article, FAQPage з питаннями, BreadcrumbList; дата оновлення', async ({ page }) => {
      await page.goto(g.path);
      const types = await page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')]
        .flatMap((s) => { const j = JSON.parse(s.textContent); return (j['@graph'] || [j]).map((x) => ({ t: x['@type'], n: (x.mainEntity || []).length })); }));
      expect(types.map((x) => x.t)).toEqual(expect.arrayContaining(['Article', 'FAQPage', 'BreadcrumbList']));
      expect(types.find((x) => x.t === 'FAQPage').n).toBeGreaterThanOrEqual(4);
      await expect(page.locator('.article .meta time[datetime="2026-12-12"]')).toHaveCount(1);
      // кількість питань у FAQ на сторінці = у розмітці
      expect(await page.locator('#faq details').count()).toBe(types.find((x) => x.t === 'FAQPage').n);
    });

    test('2. зміст веде на наявні розділи; є джерела з посиланнями на gov.pl', async ({ page }) => {
      await page.goto(g.path);
      const ids = await page.locator('.article > .toc a').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)));
      expect(ids.length).toBeGreaterThanOrEqual(5);
      for (const id of ids) await expect(page.locator(`.article section#${id}`)).toHaveCount(1);
      expect(await page.locator('.article .sources a[href*="gov.pl"]').count()).toBeGreaterThanOrEqual(1);
    });

    test('3. ключові факти в тексті; без довгих тире', async ({ page }) => {
      await page.goto(g.path);
      const text = await page.locator('.article').innerText();
      for (const w of g.words) expect(text).toContain(w);
      expect(text).not.toContain('—');
      expect(await page.title()).not.toContain('—');
    });

    test('4. обкладинка й інфографіка в стилі гайдів: og:image і картинка в статті відкриваються', async ({ page, request }) => {
      await page.goto(g.path);
      const og = await page.locator('meta[property="og:image"]').getAttribute('content');
      expect(og).toContain(g.img + 'og-');
      expect((await request.get(new URL(og).pathname)).status()).toBe(200);
      const img = page.locator('.article figure img').first();
      await img.scrollIntoViewIfNeeded();
      expect(await img.getAttribute('src')).toContain(g.img);
      // srcset: браузер бере 720w або 1080w, тому перевіряємо, що файл завантажився і він із папки гайду (погоджено 2026-12-12)
      await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0)).toBe(true);
      expect(await img.evaluate((e) => e.currentSrc)).toContain(g.img + 'scheme-');
    });

    test('5. телефон: без горизонтальної прокрутки', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto(g.path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    });
  });
}

test('6. блог і «Читайте також»: нові статті є в списку блогу і в старих гайдах', async ({ page }) => {
  for (const [blog, ru] of [['/blog/', false], ['/ru/blog/', true]]) {
    await page.goto(blog);
    for (const g of NEW.filter((x) => x.path.startsWith('/ru/') === ru)) await expect(page.locator(`.blog a.post[href="${g.path}"]`)).toHaveCount(1);
  }
  await page.goto('/dokumenty-na-robochu-vizu/');
  await expect(page.locator('.guide-more a.post[href="/vidkryty-vizu-perebuvaiuchy-za-kordonom/"]')).toHaveCount(1);
  await expect(page.locator('.guide-more a.post[href="/vyizd-z-polshchi-pislia-podachi-na-kartu-pobytu/"]')).toHaveCount(1);
});

test('7. гайди посилаються один на одного', async ({ page }) => {
  await page.goto('/vidkryty-vizu-perebuvaiuchy-za-kordonom/');
  expect(await page.locator('.article section a[href="/vyizd-z-polshchi-pislia-podachi-na-kartu-pobytu/"]').count()).toBeGreaterThanOrEqual(1);
  await page.goto('/ru/vyezd-iz-polshi-posle-podachi-na-kartu-pobyta/');
  expect(await page.locator('.article section a[href="/ru/otkryt-vizu-nakhodyas-za-granitsei/"]').count()).toBeGreaterThanOrEqual(1);
});
