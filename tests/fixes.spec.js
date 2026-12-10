// Виправлення за аудитом UI/UX (2026-12-09). Кожен тест відповідає пункту звіту.
const { test, expect } = require('@playwright/test');

async function mockLead(page, status = 200) {
  await page.route('**/api/lead', (r) => r.fulfill({ status, contentType: 'application/json', body: '{"ok":true}' }));
}
async function fillAndSend(page, root) {
  await page.locator(`${root} [name="name"]`).fill('Олена');
  await page.locator(`${root} [name="phone"]`).fill('+380671234567');
  await page.locator(`${root} [type="submit"]`).click();
}

test.describe('аудит UI/UX', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 390, height: 844 }));

  for (const [status, box] of [[200, '.lead__ok'], [500, '.lead__err']]) {
    test(`п.1: після відправки (${status}) форма зникає, результат на екрані й у фокусі`, async ({ page }) => {
      await mockLead(page, status);
      await page.goto('/');
      await page.locator('[data-lead="hero"]').click();
      await fillAndSend(page, '#lead');
      await expect(page.locator('#lead form')).toBeHidden();
      await expect(page.locator(`#lead ${box}`)).toBeInViewport();
      expect(await page.evaluate((b) => document.querySelector(`#lead ${b}`).contains(document.activeElement), box)).toBe(true);
    });
  }

  test('п.1: вбудована форма теж ховається після відправки', async ({ page }) => {
    await mockLead(page);
    await page.goto('/');
    await fillAndSend(page, '#lead-inline');
    await expect(page.locator('#lead-inline form')).toBeHidden();
    await expect(page.locator('#lead-inline .lead__ok')).toBeInViewport();
  });

  for (const [name, open, box] of [['п.2: вікно форми', '[data-lead="hero"]', '#lead'], ['п.3: меню', '.burger', '#menu']]) {
    test(`${name}: Tab не виводить фокус назовні`, async ({ page }) => {
      await page.goto('/');
      await page.locator(open).first().click();
      for (let k = 0; k < 25; k++) {
        await page.keyboard.press(k % 7 === 6 ? 'Shift+Tab' : 'Tab');
        expect(await page.evaluate((b) => document.querySelector(b).contains(document.activeElement), box), `крок ${k}`).toBe(true);
      }
    });
  }

  test('п.4, п.12: нижня панель — лише заявка й дзвінок (рішення 2026-12-09), в один рядок навіть на 320 px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/pro-nas/');
    const dock = page.locator('#dock');
    await expect(dock.locator('[data-lead]')).toHaveCount(1);
    await expect(dock.locator('a[href^="tel:"]')).toHaveCount(1);
    await expect(dock.locator('a[href*="t.me/"]')).toHaveCount(0);
    await expect(dock.locator('a[href^="viber:"]')).toHaveCount(0);
    const h = await dock.locator('.btn').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    expect(Math.max(...h), 'кнопки однієї висоти, без переносу тексту').toBeLessThanOrEqual(54);
  });

  test('п.5: головні заголовки без автоматичних переносів', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const path of ['/', '/robota-v-polshchi/', '/vakansii/sklad-hermes-konin-zaganski/']) {
      await page.goto(path);
      expect(await page.locator('h1').evaluate((e) => getComputedStyle(e).hyphens), path).not.toBe('auto');
    }
  });

  test('п.6: перемикач мови в меню — обидві мови однакового розміру', async ({ page }) => {
    await page.goto('/');
    await page.locator('.burger').click();
    const [a, b] = await page.locator('#menu .lang > *').evaluateAll((els) => els.map((e) => [parseFloat(getComputedStyle(e).fontSize), Math.round(e.getBoundingClientRect().height)]));
    expect(a).toEqual(b);
  });

  test('п.7: нижня панель ховається, коли людина заповнює вбудовану форму', async ({ page }) => {
    await page.goto('/');
    await page.locator('#lead-inline [name="name"]').scrollIntoViewIfNeeded();
    await page.locator('#lead-inline [name="name"]').focus();
    await page.waitForTimeout(400);
    await expect(page.locator('#dock')).not.toHaveClass(/is-visible/);
  });

  test('п.8: рамки полів форми з контрастом від 3:1', async ({ page }) => {
    await page.goto('/');
    const k = await page.locator('#lead-inline [name="phone"]').evaluate((el) => {
      const c = getComputedStyle(el).borderTopColor.match(/\d+/g).map(Number);
      const L = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const lum = 0.2126 * L(c[0]) + 0.7152 * L(c[1]) + 0.0722 * L(c[2]);
      return 1.05 / (lum + 0.05);
    });
    expect(k).toBeGreaterThanOrEqual(3);
  });

  test('п.9, п.10: шторка враховує панелі браузера, без подвійної рамки фокусу', async ({ request }) => {
    const css = await (await request.get('/css/site.css')).text();
    expect(css).toMatch(/max-height:\s*92dvh/);
    expect(css).not.toMatch(/label:focus-within/);
  });

  test('п.11: поля «Вік» немає в жодній формі (рішення клієнта)', async ({ page }) => {
    for (const path of ['/', '/ru/', '/vakansii/sklad-hermes-konin-zaganski/']) {
      await page.goto(path);
      await expect(page.locator('form.lform [name="age"]'), path).toHaveCount(0);
    }
  });

  test('п.13: телефон з літерами не приймається', async ({ page }) => {
    let sent = 0;
    await page.route('**/api/lead', (r) => { sent++; r.fulfill({ status: 200, body: '{}' }); });
    await page.goto('/');
    await page.locator('[data-lead="hero"]').click();
    await page.locator('#lead [name="phone"]').fill('abc+38 (096) 2517686zzz');
    await page.locator('#lead [type="submit"]').click();
    await expect(page.locator('#lead [name="phone"]')).toHaveAttribute('aria-invalid', 'true');
    expect(sent).toBe(0);
  });

  for (const [path, about] of [['/videoveryfikatsiya-na-vizu/', '/pro-nas/'], ['/dokumenty-na-robochu-vizu/', '/pro-nas/'], ['/ru/videoverifikatsiya-na-vizu/', '/ru/o-nas/'], ['/ru/dokumenty-na-rabochuyu-vizu/', '/ru/o-nas/']]) {
    test(`п.14: ${path}: автор Andriy Vizoviy з посиланням на «Про нас» тією ж мовою`, async ({ page }) => {
      await page.goto(path);
      const a = page.locator('.article .meta a').first();
      await expect(a).toHaveText('Andriy Vizoviy');
      await expect(a).toHaveAttribute('href', about);
      const authors = await page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => (JSON.parse(s.textContent)['@graph'] || [])).filter((x) => x.author).map((x) => x.author.name));
      expect(authors).toEqual(['Andriy Vizoviy']);
    });
  }

  test('п.15: заголовки йдуть по порядку, посилання підвалу від 44 px', async ({ page }) => {
    for (const path of ['/vakansii/', '/blog/', '/ru/vakansii/', '/ru/blog/']) {
      await page.goto(path);
      const skip = await page.evaluate(() => { let prev = 1; for (const h of document.querySelectorAll('main h1, main h2, main h3')) { const n = +h.tagName[1]; if (n > prev + 1) return h.textContent.trim(); prev = n; } return null; });
      expect(skip, `${path}: H3 без H2 перед ним`).toBeNull();
    }
    const small = await page.locator('.foot a, .crumbs a').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 44).length);
    expect(small).toBe(0);
  });
});

test.describe('форма: поля й сторінка «Вакансії» (2026-12-09)', () => {
  test('поля оформлені: ім’я з іконкою; телефон — список коду країни й поле, висота ≥ 52, скруглені кути', async ({ page }) => {
    await page.goto('/');
    const style = (sel) => page.locator(sel).evaluate((e) => { const s = getComputedStyle(e); return { h: e.getBoundingClientRect().height, r: parseFloat(s.borderTopLeftRadius), pl: parseFloat(s.paddingLeft), bg: s.backgroundImage }; });
    const nm = await style('#lead-inline [name="name"]');
    expect(nm.h).toBeGreaterThanOrEqual(52);
    expect(nm.r).toBeGreaterThanOrEqual(12);
    expect(nm.pl).toBeGreaterThanOrEqual(44);
    expect(nm.bg).toContain('url(');
    // Телефон: замість іконки — список коду країни з прапорцем (рішення 2026-12-09)
    for (const sel of ['#lead-inline [name="phone"]', '#lead-inline select[name="cc"]']) {
      const st = await style(sel);
      expect(st.h, sel).toBeGreaterThanOrEqual(52);
      expect(st.r, sel).toBeGreaterThanOrEqual(12);
    }
  });
  for (const path of ['/vakansii/', '/ru/vakansii/']) {
    test(`${path}: без вбудованої форми заявки`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('#lead-inline')).toHaveCount(0);
      await expect(page.locator('#contacts')).toHaveCount(1);
    });
  }
});

test('швидкий перехід у «Телефон» одразу після відкриття форми: курсор не стрибає в «Ім’я»', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-lead="hero"]').click();
  await page.locator('#lead [name="phone"]').focus();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.activeElement.name)).toBe('phone');
});

test.describe('правки 2026-12-09: футер і сторінка вакансії', () => {
  for (const [path, text] of [['/', 'Працюємо по всій Україні'], ['/ru/', 'Работаем по всей Украине']]) {
    test(`${path}: у футері «${text}»`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('footer')).toContainText(text);
    });
  }
  test('сторінка вакансії без блоку «Готові поїхати?»; список вакансій — з ним', async ({ page }) => {
    await page.goto('/vakansii/sklad-hermes-konin-zaganski/');
    await expect(page.locator('#contacts')).toHaveCount(0);
    await page.goto('/vakansii/');
    await expect(page.locator('#contacts')).toHaveCount(1);
  });
});

test.describe('головна на телефоні: заголовки й вакансії (2026-12-09)', () => {
  test('заголовки секцій без автоматичних переносів; «Усі вакансії» під заголовком', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    for (const h of await page.locator('main h2').all()) expect(await h.evaluate((e) => getComputedStyle(e).hyphens)).not.toBe('auto');
    const head = page.locator('#vacancies .head');
    const [t, m] = await Promise.all([head.locator('h2').boundingBox(), head.locator('.more').boundingBox()]);
    expect(m.y, 'посилання нижче заголовка').toBeGreaterThan(t.y + t.height - 2);
  });
  test('вакансії гортаються вбік, є підказка; на ПК — звичайна сітка без підказки', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const grid = page.locator('#vacancies .grid');
    const st = await grid.evaluate((g) => ({ ox: getComputedStyle(g).overflowX, sw: g.scrollWidth, cw: g.clientWidth, snap: getComputedStyle(g).scrollSnapType }));
    expect(st.ox).toBe('auto');
    expect(st.sw).toBeGreaterThan(st.cw);
    expect(st.snap).toContain('x');
    await expect(page.locator('#vacancies .swipe-hint')).toBeVisible();
    await expect(page.locator('#vacancies .swipe-hint')).toContainText('Гортайте вбік, щоб побачити більше');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'сторінка не їде вбік').toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator('#vacancies .swipe-hint')).toBeHidden();
    expect(await grid.evaluate((g) => g.scrollWidth <= g.clientWidth)).toBe(true);
  });
  test('RU: підказка російською', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/ru/');
    await expect(page.locator('#vacancies .swipe-hint')).toContainText('Листайте в сторону');
  });
});

test('форма «Не знаєте, з чого почати?» без блоку «Що вас цікавить»; у вікні заявки він є (рішення 2026-12-10)', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#lead-inline fieldset.f-interest')).toHaveCount(0);
  await expect(page.locator('#lead-inline')).not.toContainText('Що вас цікавить');
  await expect(page.locator('#lead fieldset.f-interest')).toHaveCount(1);
});

for (const path of ['/robota-v-polshchi/', '/robocha-viza/', '/ru/rabota-v-polshe/', '/ru/rabochaya-viza/']) {
  test(`${path}: без блоку «Готові поїхати?» (рішення 2026-12-10)`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('#contacts')).toHaveCount(0);
  });
}

test.describe('головна: правки 2026-12-10 (фото, стрічка складів, вакансії)', () => {
  test('телефон: фото Андрія видно одразу на першому екрані', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const b = await page.locator('.hero .photo img').boundingBox();
    expect(b.y, 'фото вгорі').toBeLessThan(220);
    expect(b.y + b.height, 'фото вміщається на першому екрані').toBeLessThanOrEqual(844);
    const h1 = await page.locator('.hero h1').boundingBox();
    expect(h1.y, 'заголовок теж на першому екрані').toBeLessThan(844);
  });
  test('стрічка складів: підпис, 5 назв, плавний рух; без руху при «зменшити анімацію»', async ({ page }) => {
    await page.goto('/');
    const m = page.locator('.brands');
    await expect(m).toContainText('Наші люди працюють на складах');
    for (const n of ['Amazon', 'Temu', 'Shein', 'Spedimex', 'Inter Cars']) await expect(m.locator('.brands__item', { hasText: n }).first()).toBeVisible();
    expect(await m.locator('.brands__track').evaluate((e) => getComputedStyle(e).animationName)).not.toBe('none');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    expect(await page.locator('.brands__track').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  });
  test('телефон: підказка «Гортайте вбік…» під картками; картки нижчі; без «Детальніше» і тегів «для кого»', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const after = await page.evaluate(() => { const g = document.querySelector('#vacancies .grid'), h = document.querySelector('#vacancies .swipe-hint'); return !!(g.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING); });
    expect(after).toBe(true);
    const card = page.locator('#vacancies .vac').first();
    expect((await card.boundingBox()).height).toBeLessThanOrEqual(470);
    await expect(card.locator('.vac__more')).toBeHidden();
    expect(await card.locator('.tags .tag:not(.tag--start):not(.tag--ok)').evaluateAll((els) => els.filter((e) => e.getClientRects().length).length)).toBe(0);
  });
  test('телефон: нижня панель ховається, поки на екрані блок вакансій', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.locator('#vacancies .grid').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await expect(page.locator('#dock')).not.toHaveClass(/is-visible/);
  });
});

for (const path of ['/vakansii/', '/ru/vakansii/']) {
  test(`${path}: нижньої панелі немає взагалі (рішення 2026-12-10)`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await expect(page.locator('#dock')).toHaveCount(0);
  });
}
test('сторінка окремої вакансії: нижня панель є', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/vakansii/sklad-hermes-konin-zaganski/');
  await expect(page.locator('#dock')).toHaveCount(1);
});

test.describe('головна на телефоні: перший екран і відгуки (2026-12-10)', () => {
  // 390×664 — видима частина екрана iPhone у Safari з панелями
  test('при заході текст першого екрана видно повністю, нижня панель його не закриває', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await page.goto('/');
    await page.waitForTimeout(400);
    const lead = await page.locator('.hero__lead').boundingBox();
    expect(lead.y + lead.height, 'опис під заголовком повністю на екрані').toBeLessThanOrEqual(664);
    await expect(page.locator('.hero .photo img')).toBeInViewport();
    await expect(page.locator('#dock')).not.toHaveClass(/is-visible/);
  });
  test('нижня панель з’являється після першого екрана', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await page.goto('/');
    await page.locator('#services').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await expect(page.locator('#dock')).toHaveClass(/is-visible/);
  });
  test('відгуки гортаються вбік, підказка під ними; на ПК — сітка', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const g = page.locator('#reviews .grid');
    const st = await g.evaluate((e) => ({ ox: getComputedStyle(e).overflowX, sw: e.scrollWidth, cw: e.clientWidth }));
    expect(st.ox).toBe('auto');
    expect(st.sw).toBeGreaterThan(st.cw);
    await expect(page.locator('#reviews .swipe-hint')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const x2 = await page.locator('#reviews .grid > *').nth(1).evaluate((e) => e.getBoundingClientRect().x);
    expect(x2, 'наступний відгук виглядає з-за краю екрана').toBeLessThan(390);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator('#reviews .swipe-hint')).toBeHidden();
  });
});

// Заголовки не рвуться посеред слова на жодній ширині (скриншот замовника 2026-12-10: «Працевлаштуванн / я» на ПК).
for (const path of ['/', '/ru/', '/robota-v-polshchi/', '/robocha-viza/', '/vakansii/', '/pro-nas/']) {
  for (const w of [360, 390, 768, 1024, 1180, 1280, 1440, 1920]) {
    test(`${path} ${w}px: h1/h2 без розриву посеред слова`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const broken = await page.evaluate(() => {
        const out = [];
        for (const h of document.querySelectorAll('h1, h2')) {
          if (!h.getClientRects().length) continue;
          const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = walker.nextNode())) {
            const re = /[^\s ]+/g; let m;
            while ((m = re.exec(n.data))) {
              const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
              const tops = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top)));
              if (tops.size > 1) out.push(m[0]);
            }
          }
        }
        return out;
      });
      expect(broken).toEqual([]);
    });
  }
}

// «Про нас»: фото Андрія в офісі (замовник, 2026-12-10)
for (const path of ['/pro-nas/', '/ru/o-nas/']) {
  test(`${path}: фото Андрія — на ПК праворуч від тексту, на телефоні після вступу`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    const img = page.locator('.about-photo img');
    await expect(img).toBeVisible();
    expect(await img.getAttribute('alt')).toMatch(/Андр/);
    expect(await img.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
    const ib = await img.boundingBox(), tb = await page.locator('.about-grid .prose').boundingBox();
    expect(ib.x).toBeGreaterThan(tb.x + tb.width - 1);
    await page.setViewportSize({ width: 390, height: 844 });
    const ib2 = await img.boundingBox(), h2 = await page.locator('.about-grid .prose h2').first().boundingBox();
    expect(ib2.y + ib2.height).toBeLessThanOrEqual(h2.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

// «Віза»: стрічка фото клієнтів з готовими візами, як на старому сайті (замовник, 2026-12-10)
for (const [path, h] of [['/robocha-viza/', 'Візи, які ми вже допомогли отримати'], ['/ru/rabochaya-viza/', 'Визы, которые мы уже помогли получить']]) {
  test(`${path}: стрічка «${h}» — 9 фото, легкі, гортаються, відкриваються на весь екран`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const sec = page.locator('#visas');
    await expect(sec.locator('h2')).toHaveText(h);
    const items = sec.locator('.visas__item');
    await expect(items).toHaveCount(9);
    await sec.scrollIntoViewIfNeeded();
    const row = sec.locator('.visas__row');
    const st = await row.evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth, ox: getComputedStyle(e).overflowX }));
    expect(st.ox).toBe('auto');
    expect(st.sw).toBeGreaterThan(st.cw);
    await expect(sec.locator('.swipe-hint')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // кожне фото має webp-версію, alt і розміри
    for (const i of [0, 8]) {
      await expect(items.nth(i).locator('source[type="image/webp"]')).toHaveCount(1);
      expect(await items.nth(i).locator('img').getAttribute('alt')).toBeTruthy();
      expect(await items.nth(i).locator('img').getAttribute('width')).toBe('400');
    }
    await items.first().locator('img').evaluate((i) => i.decode());
    await items.first().click();
    await expect(page.locator('#lightbox')).toBeVisible();
    await expect(page.locator('#lightbox img')).toHaveAttribute('src', /visa-client-1\.(webp|jpg)$/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#lightbox')).toBeHidden();
  });
}

test('фото віз стиснуті: мініатюри webp ≤ 40 КБ, повні ≤ 120 КБ', async () => {
  const fs = require('fs');
  for (let i = 1; i <= 9; i++) {
    expect(fs.statSync(`img/visas/visa-client-${i}-400.webp`).size).toBeLessThanOrEqual(40 * 1024);
    expect(fs.statSync(`img/visas/visa-client-${i}.webp`).size).toBeLessThanOrEqual(120 * 1024);
  }
});
