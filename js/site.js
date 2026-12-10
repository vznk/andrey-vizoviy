(function () {
  var LANG = document.documentElement.lang === 'ru' ? 'ru' : 'uk';
  var T = {
    uk: {
      thanks: 'Дякуємо',
      call: 'Андрій зателефонує вам на {phone} найближчим часом.',
      telegram: 'Андрій напише вам у Telegram найближчим часом.',
      viber: 'Андрій напише вам у Viber найближчим часом.',
      phone: { '380': 'Введіть 9 цифр після +380, наприклад 67 123 45 67', '48': 'Введіть 9 цифр після +48, наприклад 512 345 678' },
      sending: 'Надсилаємо…'
    },
    ru: {
      thanks: 'Спасибо',
      call: 'Андрей позвонит вам на {phone} в ближайшее время.',
      telegram: 'Андрей напишет вам в Telegram в ближайшее время.',
      viber: 'Андрей напишет вам в Viber в ближайшее время.',
      phone: { '380': 'Введите 9 цифр после +380, например 67 123 45 67', '48': 'Введите 9 цифр после +48, например 512 345 678' },
      sending: 'Отправляем…'
    }
  }[LANG];

  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  // ---------- Аналітика: одна подія — і в Google Analytics, і в Umami ----------
  function track(name, params) {
    if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
    if (window.umami && typeof window.umami.track === 'function') window.umami.track(name, params || {});
  }

  function sectionOf(el) {
    if (el.closest('#dock')) return 'dock';
    if (el.closest('.topbar')) return 'header';
    if (el.closest('#menu')) return 'menu';
    if (el.closest('#lead')) return 'lead_form';
    if (el.closest('.foot')) return 'footer';
    var s = el.closest('section');
    return (s && (s.id || s.className.split(' ')[0])) || 'page';
  }

  function labelOf(el) {
    var main = el.querySelector('b');
    return ((el.getAttribute('aria-label') || (main || el).textContent || '').replace(/\s+/g, ' ').trim()).slice(0, 100);
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('a[href], button');
    if (!el) return;
    var href = el.tagName === 'A' ? el.getAttribute('href') : '';
    var p = { section: sectionOf(el), button_text: labelOf(el) };

    if (el.classList.contains('vac__link')) {
      var card = el.closest('.vac'), grid = card && card.parentElement;
      return track('vacancy_click', {
        vacancy: labelOf(el), list: el.closest('#list') ? 'jobs' : 'home',
        position: grid ? [].indexOf.call(grid.querySelectorAll('.vac'), card) + 1 : 0
      });
    }
    if (el.closest('.lang') && href) return track('lang_switch', { to: el.getAttribute('hreflang') || '' });

    if (href.indexOf('tel:') === 0) return track(href === 'tel:+380962517686' ? 'phone_call' : 'visa_center_call', p);
    if (href.indexOf('viber://') === 0) return track('viber_chat_click', p);
    if (href.indexOf('invite.viber.com') > -1) return track('viber_group_click', p);
    if (href.indexOf('t.me') > -1) return track('telegram_click', p);
    if (href.indexOf('instagram.com') > -1) return track('instagram_click', p);
    if (href.indexOf('tiktok.com') > -1) return track('tiktok_click', p);
    if (href.indexOf('writereview') > -1) return track('review_click', p);
    if (el.hasAttribute('data-lead')) return; // подію відкриття форми надсилає openLead
    if (href) p.link_url = href;
    track('button_click', p);
  });

  // ---------- Мобільне меню ----------
  var menu = document.getElementById('menu');
  var burger = document.querySelector('.burger');
  function menuToggle(open) {
    if (!menu || !burger) return;
    menu.hidden = !open;
    burger.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) menu.querySelector('.x').focus(); else burger.focus();
    if (open) track('menu_open', {});
  }
  // Tab і Shift+Tab ходять по колу всередині відкритого вікна або меню.
  function trapFocus(e, box) {
    var f = [].filter.call(box.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'),
      function (el) { return !el.disabled && el.getClientRects().length; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1], a = document.activeElement;
    if (!box.contains(a)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  }
  if (burger) burger.addEventListener('click', function () { menuToggle(true); });
  if (menu) {
    menu.querySelector('.x').addEventListener('click', function () { menuToggle(false); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a, [data-lead]')) menuToggle(false); });
  }

  // ---------- Нижня панель на телефоні ----------
  // Якщо на сторінці є головні кнопки (data-dock-anchor), панель з’являється, коли їх не видно.
  // Інакше панель видно одразу.
  // Поки людина бачить або заповнює вбудовану форму, панель ховається, щоб не закривати поля.
  var dock = document.getElementById('dock');
  var anchor = document.querySelector('[data-dock-anchor]');
  var inline = document.querySelector('#lead-inline .lead-card') || document.getElementById('lead-inline');
  var vacBlock = document.querySelector('#vacancies .grid, #list .grid');  // головна і сторінка «Вакансії»
  var anchorSeen = !!anchor, formSeen = false, formFocus = false, vacSeen = false;
  function dockUpdate() { if (dock) dock.classList.toggle('is-visible', !anchorSeen && !formSeen && !formFocus && !vacSeen); }
  if (dock) {
    if ('IntersectionObserver' in window) {
      if (anchor) new IntersectionObserver(function (en) { anchorSeen = en[0].isIntersecting; dockUpdate(); }, { rootMargin: '-64px 0px -74px 0px' }).observe(anchor);
      if (inline) new IntersectionObserver(function (en) { formSeen = en[0].isIntersecting; dockUpdate(); }, { rootMargin: '-64px 0px -74px 0px' }).observe(inline);
      // Над блоком вакансій панель не показуємо: вона закривала б картки.
      if (vacBlock) new IntersectionObserver(function (en) { vacSeen = en[0].isIntersecting; dockUpdate(); }, { rootMargin: '-64px 0px -74px 0px' }).observe(vacBlock);
    } else { anchorSeen = false; }
    if (inline) {
      inline.addEventListener('focusin', function () { formFocus = true; dockUpdate(); });
      inline.addEventListener('focusout', function () { formFocus = false; setTimeout(dockUpdate, 0); });
    }
    dockUpdate();
  }

  // ---------- Звідки прийшла людина (на весь візит) ----------
  // utm_source з посилання, вбудований браузер соцмережі або сайт, з якого перейшли.
  var SRC_KEY = 'av_source';
  function detectSource() {
    var utm = new URLSearchParams(location.search).get('utm_source');
    if (utm) return utm.slice(0, 60);
    var ua = navigator.userAgent || '';
    if (/Instagram/i.test(ua)) return 'Instagram';
    if (/musical_ly|TikTok|BytedanceWebview|trill/i.test(ua)) return 'TikTok';
    if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook';
    if (/Telegram/i.test(ua)) return 'Telegram';
    var ref = '';
    try { ref = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch (e) {}
    if (!ref || ref === location.hostname) return '';
    var known = [[/google\./, 'Google'], [/bing\./, 'Bing'], [/instagram\./, 'Instagram'], [/tiktok\./, 'TikTok'], [/facebook\.|fb\./, 'Facebook'], [/t\.me|telegram/, 'Telegram'], [/viber/, 'Viber'], [/youtube\./, 'YouTube'], [/chatgpt|openai/, 'ChatGPT']];
    for (var k = 0; k < known.length; k++) if (known[k][0].test(ref)) return known[k][1];
    return ref;
  }
  var trafficSource = '';
  try {
    trafficSource = sessionStorage.getItem(SRC_KEY) || '';
    if (!trafficSource) { trafficSource = detectSource() || 'Прямий захід'; sessionStorage.setItem(SRC_KEY, trafficSource); }
  } catch (e) { trafficSource = detectSource() || 'Прямий захід'; }

  // ---------- Вікно форми заявки ----------
  var modal = document.getElementById('lead');
  var lastFocus = null;

  // На сторінці вакансії будь-яка кнопка заявки (шапка, нижня панель) передає назву вакансії.
  var pageVac = document.querySelector('[data-page-vacancy]');
  function openLead(source, vacancy, docsForm) {
    if (!modal) return;
    if (!vacancy && pageVac) vacancy = pageVac.getAttribute('data-page-vacancy');
    lastFocus = document.activeElement;
    resetForm(modal);
    modal.setAttribute('data-form', source || '');
    var v = modal.querySelector('[name="vacancy"]');
    if (v) v.value = vacancy || '';
    // Заявка з вакансії: «Забронювати місце» і питання про документи замість «Що вас цікавить».
    // Заголовок: вакансія — «Забронювати місце»; «Підібрати вакансію» — «Підберемо вакансію»; інші кнопки — «Залиште заявку».
    var h2 = modal.querySelector('#lead-title'), sub = modal.querySelector('.modal__head p[data-vac-p]');
    if (h2) {
      if (!h2.hasAttribute('data-default')) h2.setAttribute('data-default', h2.textContent);
      h2.textContent = vacancy ? h2.getAttribute('data-vac-title') : docsForm ? h2.getAttribute('data-default') : (h2.getAttribute('data-gen-title') || h2.getAttribute('data-default'));
    }
    if (sub) {
      if (!sub.hasAttribute('data-default')) sub.setAttribute('data-default', sub.textContent);
      sub.textContent = vacancy ? sub.getAttribute('data-vac-p') : sub.getAttribute('data-default');
    }
    // Форма «як у вакансіях» (документи) — для заявки з вакансії і для кнопки «Підібрати вакансію» (2026-12-10).
    var withDocs = !!vacancy || !!docsForm;
    // Якщо на сторінці є вбудована форма без «Що вас цікавить», вікно повторює її (замовник, 2026-12-10).
    var inl = document.querySelector('#lead-inline form.lform');
    var plain = !!inl && !inl.querySelector('.f-interest') && !document.querySelector('.hero');  // лише внутрішні сторінки («Робота», «Віза»)
    var fi = modal.querySelector('.f-interest'), fd = modal.querySelector('.f-docs');
    if (fi) fi.hidden = withDocs || plain;
    if (fd) fd.hidden = !withDocs;
    modal.querySelectorAll('[name="docs"]').forEach(function (r) { r.checked = false; });
    var vl = modal.querySelector('.lead__vac');
    if (vl) { vl.hidden = !vacancy; vl.textContent = vacancy ? vl.getAttribute('data-label') + ': ' + vacancy : ''; }
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    // Ставимо курсор в «Ім’я», лише якщо людина ще не почала вводити в іншому полі (інакше текст піде не туди).
    setTimeout(function () {
      var a = document.activeElement;
      if (!(a && modal.contains(a) && a.matches('input, textarea, select'))) modal.querySelector('[name="name"]').focus();
    }, 50);
    track('lead_form_open', { source: source || 'page', vacancy: vacancy || '', form: withDocs ? 'docs' : plain ? 'plain' : 'full' });
  }

  function closeLead() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-lead]');
    if (!b) return;
    e.preventDefault();
    openLead(b.getAttribute('data-lead'), b.getAttribute('data-vacancy'), b.hasAttribute('data-lead-docs'));
  });
  if (modal) {
    modal.querySelector('.modal__shade').addEventListener('click', closeLead);
    modal.querySelector('.x').addEventListener('click', closeLead);
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') {
      if (menu && !menu.hidden) return trapFocus(e, menu);
      if (modal && !modal.hidden) return trapFocus(e, modal.querySelector('.modal__box'));
      return;
    }
    if (e.key !== 'Escape') return;
    if (lightbox && !lightbox.hidden) return closeShot();
    if (menu && !menu.hidden) return menuToggle(false);
    closeLead();
  });

  // ---------- Надсилання заявки ----------
  function resetForm(box) {
    var form = box.querySelector('form');
    form.hidden = false;
    box.querySelector('.lead__ok').hidden = true;
    box.querySelector('.lead__err').hidden = true;
    var head = box.querySelector('.modal__head > div, .lead-card__text');
    if (head) head.hidden = false;
    // Помилка номера з минулого разу не лишається (аудит UI/UX сайту, п.2)
    var ph = form.querySelector('[name="phone"]');
    if (ph) ph.removeAttribute('aria-invalid');
    var pe = form.querySelector('.err-msg');
    if (pe) { pe.hidden = true; pe.textContent = ''; }
  }
  // Після відправки (успіх чи помилка) заголовок вікна «Залиште контакти…» ховаємо (п.5)
  function hideModalHead(box) { var h = box.querySelector('.modal__head > div'); if (h) h.hidden = true; }

  // Кличний відмінок для українських жіночих імен на -а (Олена → Олено). Інакше ім’я як є.
  function vocative(name) {
    if (LANG !== 'uk') return name;
    return /[бвгґджзклмнпрстфхцчшщ]а$/i.test(name) ? name.slice(0, -1) + 'о' : name;
  }

  function digits(s) { return (s || '').replace(/\D/g, ''); }
  // Повний номер у міжнародному форматі або '' якщо номер неправильний. Приймаємо «67 123 45 67», «067…», «+380…».
  function fullPhone(cc, raw) {
    raw = (raw || '').trim();
    if (!raw || !/^[+\d\s()\-]+$/.test(raw)) return '';
    var d = digits(raw);
    if (d.indexOf(cc) === 0 && d.length === cc.length + 9) d = d.slice(cc.length);
    else if (cc === '380' && d.length === 10 && d.charAt(0) === '0') d = d.slice(1);
    return d.length === 9 ? '+' + cc + d : '';
  }
  function prettyPhone(full) {
    var m = full.match(/^\+380(\d{2})(\d{3})(\d{2})(\d{2})$/) || full.match(/^\+48(\d{3})(\d{3})(\d{3})$/);
    if (!m) return full;
    return full.indexOf('+380') === 0 ? '+380 ' + m.slice(1).join(' ') : '+48 ' + m.slice(1).join(' ');
  }
  function phoneOk(form) { var cc = form.querySelector('[name="cc"]'); return !!fullPhone(cc ? cc.value : '380', form.querySelector('[name="phone"]').value); }

  document.querySelectorAll('form.lform [name="cc"]').forEach(function (sel) {
    sel.addEventListener('change', function () {
      var ph = sel.options[sel.selectedIndex].getAttribute('data-ph');
      var form = sel.closest('form');
      form.querySelector('[name="phone"]').placeholder = ph;
      var hint = form.querySelector('.phint');
      if (hint) hint.textContent = sel.getAttribute('data-hint') + ' ' + ph;
    });
  });

  document.querySelectorAll('form.lform').forEach(function (form) {
    var box = form.closest('[data-lead-box]');
    var phone = form.querySelector('[name="phone"]');
    var phoneErr = form.querySelector('.err-msg');
    // Перше введення в цю форму: скільки людей почали заповнювати (без самих даних).
    form.addEventListener('input', function onStart() {
      form.removeEventListener('input', onStart);
      track('lead_start', { section: sectionOf(form) });
    });
    phone.addEventListener('input', function () {
      if (phoneOk(form)) { phone.removeAttribute('aria-invalid'); phoneErr.hidden = true; }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ccSel = form.querySelector('[name="cc"]');
      var cc = ccSel ? ccSel.value : '380';
      if (!phoneOk(form)) {
        phone.setAttribute('aria-invalid', 'true');
        phoneErr.textContent = T.phone[cc];
        phoneErr.hidden = false;
        phone.focus();
        track('lead_invalid', { field: 'phone', section: sectionOf(form) });
        return;
      }
      var fd = new FormData(form);
      var data = {
        name: (fd.get('name') || '').toString().trim(),
        phone: fullPhone(cc, (fd.get('phone') || '').toString()),
        docs: form.querySelector('.f-docs') && !form.querySelector('.f-docs').hidden ? (fd.get('docs') || '').toString() : '',
        contact: (fd.get('contact') || 'call').toString(),
        interest: (fd.get('interest') || 'work').toString(),
        vacancy: (fd.get('vacancy') || '').toString(),
        website: (fd.get('website') || '').toString(),
        source: trafficSource,
        form: box.id === 'lead' ? (box.getAttribute('data-form') || '') : 'inline',
        lang: LANG,
        page: location.pathname
      };
      var btn = form.querySelector('[type="submit"]');
      var label = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = T.sending;

      fetch('/api/lead', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function () {
          var ok = box.querySelector('.lead__ok');
          ok.querySelector('h3').textContent = T.thanks + (data.name ? ', ' + vocative(data.name) : '') + '!';
          ok.querySelector('.lead__msg').textContent = T[data.contact].replace('{phone}', prettyPhone(data.phone));
          form.hidden = true;
          ok.hidden = false;
          hideModalHead(box);
          form.reset();  // щоб не надіслати ту саму заявку вдруге (п.11)
          showResult(ok);
          track('generate_lead', {
            contact: data.contact, interest: data.interest, section: sectionOf(form), vacancy: data.vacancy,
            docs: data.docs, form: data.form === 'inline' ? 'inline' : 'modal', source: data.source
          });
        })
        .catch(function () {
          form.hidden = true;
          hideModalHead(box);
          box.querySelector('.lead__err').hidden = false;
          showResult(box.querySelector('.lead__err'));
          track('lead_error', { section: sectionOf(form) });
        })
        .then(function () { btn.disabled = false; btn.innerHTML = label; });
    });
  });

  function showResult(el) {
    var h = el.querySelector('h3, b, p');
    h.setAttribute('tabindex', '-1');
    h.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  document.querySelectorAll('[data-lead-retry]').forEach(function (b) {
    b.addEventListener('click', function () {
      var box = b.closest('[data-lead-box]');
      resetForm(box);
      box.querySelector('[name="phone"]').focus();
    });
  });

  // ---------- Фільтри вакансій: вікно «Фільтри» ----------
  var vf = document.getElementById('vfilter');
  var vfOpen = document.querySelector('.vf-open');
  if (vf && vfOpen) {
    var vfCards = document.querySelectorAll('#list .vac, .vacs .vac');
    var vfShow = vf.querySelector('[data-vf-show]');
    var vfLast = null;
    var vfState = function () {
      var st = { sphere: vf.querySelector('[name="sphere"]').value, city: vf.querySelector('[name="city"]').value, flags: [] };
      vf.querySelectorAll('input[type="checkbox"]:checked').forEach(function (c) { st.flags.push(c.name); });
      return st;
    };
    var vfMatch = function (c, st) {
      if (st.sphere && c.getAttribute('data-sphere') !== st.sphere) return false;
      if (st.city && c.getAttribute('data-city') !== st.city) return false;
      var f = ' ' + c.getAttribute('data-filters') + ' ';
      return st.flags.every(function (k) { return f.indexOf(' ' + k + ' ') > -1; });
    };
    var vfCount = function () {
      var st = vfState(), n = 0;
      vfCards.forEach(function (c) { if (vfMatch(c, st)) n++; });
      vfShow.textContent = vfShow.getAttribute('data-label') + ' ' + n;
      vfShow.disabled = n === 0;
    };
    var vfClose = function () { vf.hidden = true; document.body.style.overflow = ''; if (vfLast) vfLast.focus(); };
    vfOpen.addEventListener('click', function () {
      vfLast = document.activeElement; vf.hidden = false; document.body.style.overflow = 'hidden'; vfCount();
      track('filter_open', {});
      // Фокус на заголовок, а не на список: на iPhone фокус на <select> одразу відкриває вибір.
      var title = vf.querySelector('#vf-title');
      title.setAttribute('tabindex', '-1');
      title.focus({ preventScroll: true });
    });
    vf.addEventListener('change', vfCount);
    vf.addEventListener('click', function (e) {
      if (e.target.closest('[data-vf-close]')) return vfClose();
      if (e.target.closest('[data-vf-reset]')) {
        vf.querySelectorAll('select').forEach(function (s) { s.value = ''; });
        vf.querySelectorAll('input[type="checkbox"]').forEach(function (c) { c.checked = false; });
        return vfCount();
      }
      if (e.target.closest('[data-vf-show]')) {
        var st = vfState(), active = (st.sphere ? 1 : 0) + (st.city ? 1 : 0) + st.flags.length;
        vfCards.forEach(function (c) { c.hidden = !vfMatch(c, st); });
        var badge = vfOpen.querySelector('.vf-count');
        badge.hidden = !active; badge.textContent = active;
        vfOpen.classList.toggle('is-active', !!active);
        track('vacancy_filter', { sphere: st.sphere, city: st.city, flags: st.flags.join(',') });
        vfClose();
      }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !vf.hidden) vfClose(); });
  }

  // ---------- Перегляд скрінів відгуків ----------
  var lightbox = document.getElementById('lightbox');
  function closeShot() { lightbox.hidden = true; document.body.style.overflow = ''; }
  if (lightbox) {
    var shotImg = lightbox.querySelector('img');
    document.querySelectorAll('[data-full]').forEach(function (b) {
      b.addEventListener('click', function () {
        shotImg.src = b.getAttribute('data-full');
        track('photo_open', { kind: b.closest('.visas') ? 'visa' : b.closest('.vgal') ? 'vacancy' : 'review' });
        shotImg.alt = b.querySelector('img').alt;
        lightbox.hidden = false;
        document.body.style.overflow = 'hidden';
        lightbox.querySelector('.x').focus();
      });
    });
    lightbox.addEventListener('click', function (e) { if (e.target === lightbox || e.target.closest('.x')) closeShot(); });
    // Інфографіка в статтях: збільшуємо тут же, а не відкриваємо голий JPG у новій вкладці.
    document.querySelectorAll('.article figure a[href$=".jpg"], .article figure a[href$=".webp"], .article figure a[href$=".png"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        shotImg.src = a.getAttribute('href');
        track('photo_open', { kind: 'article' });
        var im = a.querySelector('img');
        shotImg.alt = im ? im.alt : '';
        lightbox.hidden = false;
        document.body.style.overflow = 'hidden';
        lightbox.querySelector('.x').focus();
      });
    });
  }

  // Зміст статті на ПК: підсвічуємо розділ, який зараз читають.
  var sideLinks = document.querySelectorAll('.toc--side a[href^="#"]');
  if (sideLinks.length && 'IntersectionObserver' in window) {
    var byId = {};
    sideLinks.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        sideLinks.forEach(function (a) { a.removeAttribute('aria-current'); });
        var a = byId[en.target.id];
        if (a) a.setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-20% 0px -70% 0px' });
    Object.keys(byId).forEach(function (id) { var el = document.getElementById(id); if (el) io.observe(el); });
  }
  // ---------- Аналітика: перегляд вакансії, FAQ, глибина прокрутки ----------
  var vacBtn = document.querySelector('[data-lead="vacancy"][data-vacancy]');
  if (vacBtn) track('vacancy_view', { vacancy: vacBtn.getAttribute('data-vacancy') });
  // toggle не спливає, тому ловимо на етапі перехоплення.
  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (d.tagName === 'DETAILS' && d.open && d.closest('#faq')) {
      var q = d.querySelector('summary');
      track('faq_open', { question: (q ? q.textContent : '').replace(/\s+/g, ' ').trim().slice(0, 80) });
    }
  }, true);
  var depthSent = {};
  function depthCheck() {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    if (max <= 0) return;
    var pct = (window.scrollY / max) * 100;
    [50, 90].forEach(function (d) {
      if (pct >= d && !depthSent[d]) { depthSent[d] = true; track('scroll_depth', { depth: d }); }
    });
  }
  window.addEventListener('scroll', depthCheck, { passive: true });
})();
