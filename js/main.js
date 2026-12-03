(function () {
  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  // Липка панель видна, поки головної кнопки Viber (data-dock-anchor) немає на екрані:
  // і до неї на низьких екранах, і після неї. Відступи — висота шапки та самої панелі.
  var dock = document.getElementById('dock');
  var links = document.querySelector('[data-dock-anchor] .btn--viber');
  if ('IntersectionObserver' in window && dock && links) {
    new IntersectionObserver(function (entries) {
      dock.classList.toggle('is-visible', entries[entries.length - 1].intersectionRatio < 0.9);
    }, { rootMargin: '-66px 0px -74px 0px', threshold: [0, 0.9] }).observe(links);
  }

  // Аналітика: кожне натискання на кнопку чи посилання — окрема подія в Google Analytics та Umami
  //   phone_call      — дзвінки
  //   visa_center_call — дзвінки до візового центру TLScontact зі статей
  //   viber_chat_click  — особистий чат у Viber
  //   viber_group_click — група у Viber
  //   telegram_click  — Telegram-канал
  //   instagram_click — Instagram (account: основний чи резервний)
  //   viber_help_view — Viber не відкрився, показали підказку з номером
  //   review_click    — «Залишити відгук у Google»
  //   button_click    — усе інше (меню, фото, перегляд галереї)
  function track(name, params) {
    if (typeof window.gtag === 'function') gtag('event', name, params);
    if (window.umami && typeof umami.track === 'function') umami.track(name, params);
  }

  function sectionOf(el) {
    if (el.closest('#dock')) return 'dock';
    if (el.closest('.topbar')) return 'header';
    if (el.closest('#lightbox')) return 'lightbox';
    if (el.closest('#tg-popup')) return 'tg_popup';
    if (el.closest('#viber-help')) return 'viber_help';
    if (el.closest('.footer')) return 'footer';
    var s = el.closest('section');
    return (s && (s.id || s.className.split(' ')[0])) || 'page';
  }

  function labelOf(el) {
    var main = el.querySelector('b'); // у кнопках-картках головний рядок у <b>, підпис у <small>
    var text = (el.getAttribute('aria-label') || (main || el).textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) {
      var img = el.querySelector('img');
      text = img ? img.alt : '';
    }
    return text.slice(0, 100);
  }

  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    var el = e.target.closest('a[href], button');
    if (!el) return;

    var section = sectionOf(el);
    var label = labelOf(el);
    var href = el.tagName === 'A' ? el.getAttribute('href') : '';

    if (href.indexOf('tel:') === 0 && href !== 'tel:+380962517686') {
      track('visa_center_call', { section: section }); // телефони візового центру зі статей
      return;
    }

    if (href.indexOf('tel:') === 0) {
      track('phone_call', { section: section, button_text: label });
      return;
    }

    if (href.indexOf('viber://') === 0) {
      track('viber_chat_click', { section: section, button_text: label });
      return;
    }

    if (href.indexOf('invite.viber.com') > -1) {
      track('viber_group_click', { section: section, button_text: label });
      return;
    }

    if (href.indexOf('t.me') > -1) {
      track('telegram_click', { section: section, button_text: label });
      return;
    }

    if (href.indexOf('instagram.com') > -1) {
      track('instagram_click', { account: href.split('instagram.com/')[1].replace(/[/?].*$/, ''), section: section, button_text: label });
      return;
    }

    if (href.indexOf('writereview') > -1) {
      track('review_click', { section: section });
      return;
    }

    var params = { section: section, button_text: label };
    var gallery = el.closest('[data-gallery]');
    if (gallery) {
      params.gallery = gallery.getAttribute('data-gallery');
      params.photo_number = Array.prototype.indexOf.call(gallery.querySelectorAll('.thumb'), el) + 1;
    }
    if (href) params.link_url = href;
    track('button_click', params);
  });

  // Підказка «гортайте» під горизонтальними стрічками: смужка прогресу + легке похитування,
  // коли стрічка вперше з'являється на екрані. Якщо гортати нічого (ПК) — підказка схована.
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Запускаємо, коли браузер звільниться після показу сторінки — вимірювання ширини стрічок
  // не повинно гальмувати першу відмальовку на слабких телефонах
  function initScrollHints() {
    document.querySelectorAll('[data-scroll-hint]').forEach(function (strip) {
      var hint = document.createElement('div');
      hint.className = 'scroll-hint';
      hint.setAttribute('aria-hidden', 'true');
      hint.innerHTML = '<span class="scroll-hint__label">Гортайте</span><span class="scroll-hint__track"><span class="scroll-hint__thumb"></span></span>';
      strip.insertAdjacentElement('afterend', hint);
      var thumb = hint.querySelector('.scroll-hint__thumb');

      function update() {
        var max = strip.scrollWidth - strip.clientWidth;
        hint.hidden = max < 8;
        if (hint.hidden) return;
        var ratio = strip.clientWidth / strip.scrollWidth;
        thumb.style.width = (ratio * 100) + '%';
        thumb.style.transform = 'translateX(' + (strip.scrollLeft / max) * ((1 - ratio) / ratio) * 100 + '%)';
        if (strip.scrollLeft > 20) hint.classList.add('is-done');
      }
      strip.addEventListener('scroll', update, { passive: true });
      if ('ResizeObserver' in window) new ResizeObserver(update).observe(strip);
      else window.addEventListener('resize', update);
      strip.querySelectorAll('img').forEach(function (img) { img.addEventListener('load', update); });
      update();

      if (!reduceMotion && 'IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
          if (!entries[0].isIntersecting) return;
          io.disconnect();
          if (hint.hidden || strip.scrollLeft > 0) return;
          setTimeout(function () {
            strip.scrollBy({ left: 70, behavior: 'smooth' });
            setTimeout(function () { strip.scrollBy({ left: -70, behavior: 'smooth' }); }, 550);
          }, 300);
        }, { threshold: 0.6 });
        io.observe(strip);
      }
    });
  }
  if ('requestIdleCallback' in window) window.addEventListener('load', function () { requestIdleCallback(initScrollHints, { timeout: 2000 }); });
  else window.addEventListener('load', initScrollHints);

  // Запрошення підписатися на Telegram.
  // З'являється через 15–20 с на сайті. Рішення відвідувача зберігається в cookie tg_popup:
  //   subscribed — натиснув «Підписатися» (або будь-яке посилання на Telegram) → не показуємо 180 днів
  //   closed     — закрив хрестиком / «Не зараз»                              → не показуємо 14 днів
  //   seen       — побачив і нічого не натиснув                                 → не показуємо 7 днів
  var TG_COOKIE = 'tg_popup';
  var TG_DAYS = { subscribed: 180, closed: 14, seen: 7 };
  var tgPopup = document.getElementById('tg-popup');

  function readCookie(name) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : null;
  }
  function writeCookie(name, value, days) {
    document.cookie = name + '=' + encodeURIComponent(value) + '; max-age=' + days * 86400 + '; path=/; SameSite=Lax';
  }
  function tgRemember(state) {
    var current = readCookie(TG_COOKIE);
    if (current === 'subscribed' && state !== 'subscribed') return; // «підписався» сильніше за інші стани
    writeCookie(TG_COOKIE, state, TG_DAYS[state]);
  }

  function tgHide(state) {
    if (!tgPopup || tgPopup.hidden) return;
    tgRemember(state);
    tgPopup.classList.add('is-leaving');
    setTimeout(function () { tgPopup.hidden = true; tgPopup.classList.remove('is-leaving'); }, reduceMotion ? 0 : 250);
  }

  function tgShow() {
    if (readCookie(TG_COOKIE)) return;
    // Не заважаємо, поки людина дивиться фото на весь екран — спробуємо трохи пізніше
    if (!box.hidden || !viberHelp.hidden) { setTimeout(tgShow, 5000); return; }
    tgPopup.hidden = false;
    tgRemember('seen');
    track('tg_popup_view');
  }

  if (tgPopup) {
    // Будь-яке натискання на посилання Telegram на сайті — вважаємо, що людина підписалась
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href*="t.me"]');
      if (!a) return;
      tgRemember('subscribed');
      if (!tgPopup.hidden) tgHide('subscribed');
    });
    tgPopup.querySelector('.tg-popup__close').addEventListener('click', function () { tgHide('closed'); });
    tgPopup.querySelector('.tg-popup__later').addEventListener('click', function () { tgHide('closed'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box.hidden) tgHide('closed'); });

    if (!readCookie(TG_COOKIE)) setTimeout(tgShow, 15000 + Math.random() * 5000);
  }

  // Якщо після натискання на Viber сторінка лишилась на екрані — застосунок не відкрився
  // (не встановлений або його блокує браузер Instagram/TikTok). Показуємо номер.
  var viberHelp = document.getElementById('viber-help');
  var viberCopy = viberHelp.querySelector('.viber-help__copy');
  var copyLabel = viberCopy.textContent;
  var viberTimer = null;
  var touchScreen = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  function viberHelpHide() {
    clearTimeout(viberTimer);
    viberHelp.hidden = true;
  }

  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('a[href^="viber://chat"]')) return;
    viberHelpHide();
    viberTimer = setTimeout(function () {
      // На ПК Viber відкривається окремим вікном: сторінка видима, але вже без фокуса
      if (document.hidden || (!touchScreen && !document.hasFocus())) return;
      if (tgPopup) tgPopup.hidden = true;
      viberCopy.textContent = copyLabel;
      viberHelp.hidden = false;
      track('viber_help_view');
    }, 2000);
  });
  // Перейшли у Viber або на дзвінок — підказка вже не потрібна
  document.addEventListener('visibilitychange', function () { if (document.hidden) viberHelpHide(); });
  window.addEventListener('pagehide', viberHelpHide);
  viberHelp.querySelector('.tg-popup__close').addEventListener('click', viberHelpHide);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') viberHelpHide(); });

  // Запасний спосіб копіювання для вбудованих браузерів без Clipboard API
  function copyFallback(text) {
    var field = document.createElement('textarea');
    field.value = text;
    field.readOnly = true;
    field.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
    document.body.appendChild(field);
    field.select();
    field.setSelectionRange(0, text.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { /* не підтримується */ }
    field.remove();
    return ok;
  }

  viberCopy.addEventListener('click', function () {
    var number = '+380962517686';
    function done(ok) { viberCopy.textContent = ok ? viberCopy.dataset.done : viberCopy.dataset.hold; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(number).then(function () { done(true); }, function () { done(copyFallback(number)); });
    } else {
      done(copyFallback(number));
    }
  });

  // Шапка стає непрозорою після початку прокрутки
  var topbar = document.getElementById('topbar');
  if (topbar) {
    var onScroll = function () { topbar.classList.toggle('is-solid', window.scrollY > 40); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // Лайтбокс для галерей
  var box = document.getElementById('lightbox');
  if (!box) return; // у статтях галерей немає — далі лише код перегляду фото
  var img = box.querySelector('.lightbox__img');
  var count = box.querySelector('.lightbox__count');
  var items = [];
  var index = 0;
  var lastFocus = null;

  function show(i) {
    index = (i + items.length) % items.length;
    setZoom(1, 0, 0);
    img.src = items[index].src;
    img.alt = items[index].alt;
    count.textContent = (index + 1) + ' / ' + items.length + ' · двічі натисніть, щоб збільшити';
  }

  function open(gallery, i) {
    // У стрічці — маленькі прев'ю, у перегляді — повний розмір (data-full) у тому ж форматі, що обрав браузер
    items = Array.prototype.map.call(gallery.querySelectorAll('.thumb'), function (btn) {
      var img = btn.querySelector('img');
      var shown = img.currentSrc || img.src;
      var full = btn.getAttribute('data-full');
      return { src: full ? full + (/\.webp(\?|$)/.test(shown) ? '.webp' : '.jpg') : shown, alt: img.alt };
    });
    lastFocus = document.activeElement;
    box.hidden = false;
    document.body.style.overflow = 'hidden';
    show(i);
    box.querySelector('.lightbox__close').focus();
  }

  function close() {
    box.hidden = true;
    document.body.style.overflow = '';
    img.removeAttribute('src');
    if (lastFocus) lastFocus.focus();
  }

  document.querySelectorAll('[data-gallery]').forEach(function (gallery) {
    gallery.querySelectorAll('.thumb').forEach(function (btn, i) {
      btn.addEventListener('click', function () { open(gallery, i); });
    });
  });

  box.querySelector('.lightbox__close').addEventListener('click', close);
  box.querySelector('.lightbox__nav--prev').addEventListener('click', function () { show(index - 1); });
  box.querySelector('.lightbox__nav--next').addEventListener('click', function () { show(index + 1); });
  box.addEventListener('click', function (e) { if (e.target === box && !moved) close(); });

  document.addEventListener('keydown', function (e) {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(index - 1);
    if (e.key === 'ArrowRight') show(index + 1);
  });

  // Жести в перегляді: два пальці або подвійне натискання — збільшити, одним пальцем — рухати
  // збільшене фото. Без збільшення: свайп убік — гортати, вниз — закрити.
  var MAX_ZOOM = 4;
  var TAP_ZOOM = 2.5;
  var zoom = 1, panX = 0, panY = 0;
  var pointers = {};
  var from = null;       // положення на початку жесту
  var moved = false;
  var pinched = false;
  var lastTap = null;

  function setZoom(z, x, y) {
    zoom = Math.min(MAX_ZOOM, Math.max(1, z));
    // Не даємо відтягнути фото за край екрана
    var maxX = Math.max(0, (img.offsetWidth * zoom - box.clientWidth) / 2);
    var maxY = Math.max(0, (img.offsetHeight * zoom - box.clientHeight) / 2);
    panX = zoom === 1 ? 0 : Math.min(maxX, Math.max(-maxX, x));
    panY = zoom === 1 ? 0 : Math.min(maxY, Math.max(-maxY, y));
    img.style.transform = zoom === 1 ? '' : 'translate(' + panX + 'px,' + panY + 'px) scale(' + zoom + ')';
    box.classList.toggle('is-zoomed', zoom > 1);
  }

  // Центр дотиків відносно центра фото та відстань між пальцями
  function gesture() {
    var p = Object.keys(pointers).map(function (id) { return pointers[id]; });
    var b = p[1] || p[0];
    return {
      x: (p[0].x + b.x) / 2 - (img.offsetLeft + img.offsetWidth / 2),
      y: (p[0].y + b.y) / 2 - (img.offsetTop + img.offsetHeight / 2),
      dist: Math.hypot(p[0].x - b.x, p[0].y - b.y),
      count: p.length, zoom: zoom, panX: panX, panY: panY
    };
  }

  // Збільшення навколо точки: те, що було під пальцями, лишається під ними
  function zoomTo(z, start, x, y) {
    z = Math.min(MAX_ZOOM, Math.max(1, z));
    var k = z / start.zoom;
    setZoom(z, x - (start.x - start.panX) * k, y - (start.y - start.panY) * k);
  }

  box.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.isPrimary) { pointers = {}; moved = pinched = false; }
    if (Object.keys(pointers).length === 2) return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    from = gesture();
    if (from.count === 2) pinched = moved = true;
  });

  box.addEventListener('pointermove', function (e) {
    if (!pointers[e.pointerId]) return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var now = gesture();
    if (Math.hypot(now.x - from.x, now.y - from.y) > 8) moved = true;
    if (now.count === 2) zoomTo(from.zoom * now.dist / Math.max(from.dist, 1), from, now.x, now.y);
    else if (zoom > 1) setZoom(zoom, from.panX + now.x - from.x, from.panY + now.y - from.y);
  });

  function release(e) {
    if (!pointers[e.pointerId]) return;
    var now = gesture();
    delete pointers[e.pointerId];
    if (Object.keys(pointers).length) { from = gesture(); return; } // один палець ще на екрані — далі рухаємо фото
    if (e.type === 'pointercancel' || pinched) { lastTap = null; return; }

    if (!moved) {
      if (e.target !== img) return;
      if (lastTap && e.timeStamp - lastTap.time < 350 && Math.hypot(now.x - lastTap.x, now.y - lastTap.y) < 40) {
        lastTap = null;
        if (zoom > 1) setZoom(1, 0, 0);
        else zoomTo(TAP_ZOOM, now, now.x, now.y);
      } else {
        lastTap = { time: e.timeStamp, x: now.x, y: now.y };
      }
      return;
    }

    lastTap = null;
    if (zoom > 1 || e.pointerType === 'mouse') return;
    var dx = now.x - from.x;
    var dy = now.y - from.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(index + (dx < 0 ? 1 : -1));
    else if (dy > 90) close(); // свайп вниз — закрити
  }
  box.addEventListener('pointerup', release);
  box.addEventListener('pointercancel', release);
  img.addEventListener('dragstart', function (e) { e.preventDefault(); });
})();
