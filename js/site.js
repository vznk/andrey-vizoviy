(function () {
  var LANG = document.documentElement.lang === 'ru' ? 'ru' : 'uk';
  var T = {
    uk: {
      thanks: 'Дякуємо',
      call: 'Андрій зателефонує вам на {phone} найближчим часом.',
      telegram: 'Андрій напише вам у Telegram найближчим часом.',
      viber: 'Андрій напише вам у Viber найближчим часом.',
      phone: 'Вкажіть номер телефону, щоб ми могли зв’язатися',
      sending: 'Надсилаємо…'
    },
    ru: {
      thanks: 'Спасибо',
      call: 'Андрей позвонит вам на {phone} в ближайшее время.',
      telegram: 'Андрей напишет вам в Telegram в ближайшее время.',
      viber: 'Андрей напишет вам в Viber в ближайшее время.',
      phone: 'Укажите номер телефона, чтобы мы могли связаться',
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
  }
  if (burger) burger.addEventListener('click', function () { menuToggle(true); });
  if (menu) {
    menu.querySelector('.x').addEventListener('click', function () { menuToggle(false); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a, [data-lead]')) menuToggle(false); });
  }

  // ---------- Нижня панель на телефоні ----------
  // Якщо на сторінці є головні кнопки (data-dock-anchor), панель з’являється, коли їх не видно.
  // Інакше панель видно одразу.
  var dock = document.getElementById('dock');
  var anchor = document.querySelector('[data-dock-anchor]');
  if (dock) {
    if (anchor && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        dock.classList.toggle('is-visible', !entries[0].isIntersecting);
      }, { rootMargin: '-64px 0px -74px 0px' }).observe(anchor);
    } else {
      dock.classList.add('is-visible');
    }
  }

  // ---------- Вікно форми заявки ----------
  var modal = document.getElementById('lead');
  var lastFocus = null;

  function openLead(source, vacancy) {
    if (!modal) return;
    lastFocus = document.activeElement;
    resetForm(modal);
    var v = modal.querySelector('[name="vacancy"]');
    if (v) v.value = vacancy || '';
    var vl = modal.querySelector('.lead__vac');
    if (vl) { vl.hidden = !vacancy; vl.textContent = vacancy ? vl.getAttribute('data-label') + ': ' + vacancy : ''; }
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { modal.querySelector('[name="name"]').focus(); }, 50);
    track('lead_form_open', { source: source || 'page' });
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
    openLead(b.getAttribute('data-lead'), b.getAttribute('data-vacancy'));
  });
  if (modal) {
    modal.querySelector('.modal__shade').addEventListener('click', closeLead);
    modal.querySelector('.x').addEventListener('click', closeLead);
  }
  document.addEventListener('keydown', function (e) {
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
    var head = box.querySelector('.modal__head h2, .lead-card__text');
    if (head) head.hidden = false;
  }

  // Кличний відмінок для українських жіночих імен на -а (Олена → Олено). Інакше ім’я як є.
  function vocative(name) {
    if (LANG !== 'uk') return name;
    return /[бвгґджзклмнпрстфхцчшщ]а$/i.test(name) ? name.slice(0, -1) + 'о' : name;
  }

  function digits(s) { return (s || '').replace(/\D/g, ''); }

  document.querySelectorAll('form.lform').forEach(function (form) {
    var box = form.closest('[data-lead-box]');
    var phone = form.querySelector('[name="phone"]');
    var phoneErr = form.querySelector('.err-msg');
    phone.addEventListener('input', function () {
      if (digits(phone.value).length >= 10) { phone.removeAttribute('aria-invalid'); phoneErr.hidden = true; }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (digits(phone.value).length < 10) {
        phone.setAttribute('aria-invalid', 'true');
        phoneErr.textContent = T.phone;
        phoneErr.hidden = false;
        phone.focus();
        return;
      }
      var fd = new FormData(form);
      var data = {
        name: (fd.get('name') || '').toString().trim(),
        age: (fd.get('age') || '').toString().trim(),
        phone: (fd.get('phone') || '').toString().trim(),
        contact: (fd.get('contact') || 'call').toString(),
        interest: (fd.get('interest') || 'work').toString(),
        vacancy: (fd.get('vacancy') || '').toString(),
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
          ok.querySelector('.lead__msg').textContent = T[data.contact].replace('{phone}', data.phone);
          form.hidden = true;
          ok.hidden = false;
          track('generate_lead', { contact: data.contact, interest: data.interest, section: sectionOf(form) });
        })
        .catch(function () {
          form.hidden = true;
          box.querySelector('.lead__err').hidden = false;
          track('lead_error', { section: sectionOf(form) });
        })
        .then(function () { btn.disabled = false; btn.innerHTML = label; });
    });
  });

  document.querySelectorAll('[data-lead-retry]').forEach(function (b) {
    b.addEventListener('click', function () { resetForm(b.closest('[data-lead-box]')); });
  });

  // ---------- Перегляд скрінів відгуків ----------
  var lightbox = document.getElementById('lightbox');
  function closeShot() { lightbox.hidden = true; document.body.style.overflow = ''; }
  if (lightbox) {
    var shotImg = lightbox.querySelector('img');
    document.querySelectorAll('[data-full]').forEach(function (b) {
      b.addEventListener('click', function () {
        shotImg.src = b.getAttribute('data-full');
        shotImg.alt = b.querySelector('img').alt;
        lightbox.hidden = false;
        document.body.style.overflow = 'hidden';
        lightbox.querySelector('.x').focus();
      });
    });
    lightbox.addEventListener('click', function (e) { if (e.target === lightbox || e.target.closest('.x')) closeShot(); });
  }
})();
