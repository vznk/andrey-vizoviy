/* Адмінка Andriy Vizoviy. Без бібліотек: вхід через Telegram-бота (або міні-застосунок), вакансії, партнери, заявки, адміни. */
(function () {
  'use strict';

  var app = document.getElementById('app');
  var state = { me: null, items: [], filter: 'all', q: '', vacancy: null, dirty: false };

  var STATUS = { active: 'Активна', hidden: 'Прихована', inactive: 'Неактивна' };
  var PERKS = [
    ['no_experience', 'Без досвіду'], ['training', 'Навчання на місці'], ['own_language', 'Навчання вашою мовою'],
    ['lunch', 'Безкоштовний обід'], ['clothes', 'Робочий одяг'], ['drinks', 'Безкоштовні напої'],
    ['ticket', 'Повернення коштів за квиток'], ['bonus_pay', 'Премії'],
  ];
  var SPHERES = [['warehouse', 'Склад / логістика'], ['production', 'Виробництво'], ['food', 'Харчове виробництво'], ['auto', 'Автомобільні заводи'], ['hotel', 'Готелі, ресторани, клінінг'], ['other', 'Інше']];
  var MONTHS = ['січ', 'лют', 'бер', 'квіт', 'трав', 'черв', 'лип', 'серп', 'вер', 'жовт', 'лист', 'груд'];

  // ---------- Дрібниці ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function fmt(n) { return String(n).replace('.', ','); }
  function today() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' }); }

  var toastTimer;
  function toast(text, isErr, sticky) {
    var t = $('.toast');
    t.textContent = text;
    t.classList.toggle('toast--err', !!isErr);
    t.hidden = false;
    clearTimeout(toastTimer);
    if (!sticky) toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }

  function confirmBox(text, yes) {
    return new Promise(function (resolve) {
      var m = $('#confirm'), yesB = $('#confirm-yes'), noB = $('#confirm-no');
      $('#confirm-text').textContent = text;
      yesB.textContent = yes || 'Видалити';
      m.hidden = false;
      noB.focus();
      function key(e) {
        if (e.key === 'Escape') { e.preventDefault(); done(false); }
        else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === noB ? yesB : noB).focus(); }
      }
      function outside(e) { if (!e.target.closest('.adm-modal__box')) done(false); }
      function done(v) {
        m.hidden = true; yesB.onclick = null; noB.onclick = null;
        document.removeEventListener('keydown', key, true); m.removeEventListener('click', outside);
        resolve(v);
      }
      yesB.onclick = function () { done(true); };
      noB.onclick = function () { done(false); };
      document.addEventListener('keydown', key, true);
      m.addEventListener('click', outside);
    });
  }

  function api(method, path, body, raw) {
    var opt = { method: method, credentials: 'same-origin', headers: {} };
    if (raw) { opt.body = raw; opt.headers['Content-Type'] = raw.type; }
    else if (body !== undefined) { opt.body = JSON.stringify(body); opt.headers['Content-Type'] = 'application/json'; }
    return fetch(path, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401 && path.indexOf('/api/admin/login/') !== 0) { state.me = null; renderLogin(); throw new Error('auth'); }
        return { status: r.status, ok: r.ok, data: data };
      });
    }).catch(function (e) {
      if (e.message !== 'auth') toast('Немає зв’язку із сервером. Спробуйте ще раз.', true);
      throw e;
    });
  }

  function payText(v) {
    var a = (v.common.rates || []).map(function (r) { return r.amount; });
    if (!a.length) return '';
    var min = Math.min.apply(null, a), max = Math.max.apply(null, a);
    return (min === max ? fmt(min) : fmt(min) + '–' + fmt(max)) + '\u00a0зл';
  }
  function nextStart(v) {
    var t = today();
    var s = (v.common.starts || []).filter(function (x) { return x.date >= t; })[0];
    if (!s) return '';
    var p = s.date.split('-');
    return 'вихід ' + Number(p[2]) + '\u00a0' + MONTHS[Number(p[1]) - 1];
  }

  // ---------- Вхід ----------
  var pollTimer;
  function renderLogin() {
    clearTimeout(pollTimer);
    app.innerHTML =
      '<main class="adm-login">' +
      '<img src="/img/logo.webp" alt="Andriy Vizoviy" width="145" height="56">' +
      '<h1>Адмінка вакансій</h1>' +
      '<p>Вхід через Telegram-бота. Пароль не потрібен.</p>' +
      '<button class="btn btn--navy" type="button" id="login-btn">Увійти через Telegram</button>' +
      '<div id="login-wait" hidden>' +
      '<a class="btn btn--tg" id="tg-link" target="_blank" rel="noopener">Відкрити бота в Telegram</a>' +
      '<p><b>Крок 2 з 2.</b> Відкрийте бота й натисніть «Старт», потім поверніться сюди. Чекаю підтвердження…</p></div>' +
      '<p class="err" id="login-err" role="alert" hidden></p></main>';
    $('#login-btn').onclick = startLogin;
  }

  function loginError(text) {
    var e = $('#login-err');
    if (!e) return;
    e.textContent = text; e.hidden = false;
    $('#login-wait').hidden = true;
    $('#login-btn').hidden = false;
    $('#login-btn').textContent = 'Спробувати ще раз';
  }

  function startLogin() {
    $('#login-err').hidden = true;
    api('POST', '/api/admin/login/start', {}).then(function (r) {
      if (r.status === 429) return loginError('Забагато спроб входу. Зачекайте 10 хвилин.');
      if (!r.ok) return loginError('Не вдалося почати вхід. Спробуйте ще раз.');
      $('#tg-link').href = r.data.url;
      $('#login-wait').hidden = false;
      $('#login-btn').hidden = true;
      var started = Date.now();
      (function poll() {
        api('GET', '/api/admin/login/check?code=' + encodeURIComponent(r.data.code)).then(function (c) {
          var s = c.data.status;
          if (s === 'ok') { toast('Вітаю, ' + (c.data.name || '') + '!'); return boot(); }
          if (s === 'denied') return loginError('Цей Telegram-акаунт не має доступу до адмінки.');
          if (s === 'expired' || s === 'forbidden' || Date.now() - started > 5 * 60000) return loginError('Час на вхід вийшов. Натисніть кнопку ще раз.');
          pollTimer = setTimeout(poll, 2000);
        }).catch(function () { pollTimer = setTimeout(poll, 4000); });
      })();
    }).catch(function () {});
  }

  function logout(all) {
    var go = function () {
      api('POST', '/api/admin/logout', { all: !!all }).then(function () { state.me = null; location.hash = '#/'; renderLogin(); });
    };
    if (!all) return go();
    confirmBox('Вийти з адмінки на всіх телефонах і комп’ютерах?', 'Вийти всюди').then(function (y) { if (y) go(); });
  }

  // ---------- Каркас: вкладки внизу (телефон) і бокова панель (ПК ≥ 900 px) ----------
  var WIDE = window.matchMedia ? window.matchMedia('(min-width: 900px)') : { matches: false };
  var ICO = {
    vac: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    inbox: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5.5 5h13L21 13v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
    ppl: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/></svg>',
  };
  function plural(n, one, few, many) {
    var a = n % 10, b = n % 100;
    return n + ' ' + (a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? few : many);
  }
  function topBar(title, back, backText) {
    return '<header class="adm-top"><div class="adm-wrap">' +
      (back ? '<a class="back" href="' + back + '" id="back">← ' + esc(backText || 'Вакансії') + '</a>' : '') +
      '<h1>' + esc(title) + '</h1>' +
      (back ? '' : '<div class="adm-user"><button class="btn btn--sm" type="button" id="logout">Вийти</button></div>') +
      '</div></header>';
  }
  var TABS = [['vacancies', '#/', ICO.vac, 'Вакансії'], ['partners', '#/partners', ICO.ppl, 'Партнери'], ['leads', '#/leads', ICO.inbox, 'Заявки'], ['admins', '#/admins', ICO.shield, 'Адміни']];
  function shell(tab, title, content) {
    var isP = tab === 'partners', canAdd = tab === 'vacancies' || isP;
    var newHref = isP ? '#/partner/new' : '#/new', newText = isP ? 'Новий партнер' : 'Нова вакансія';
    var nav = function (cls) {
      return '<nav class="' + cls + '" aria-label="Розділи">' + TABS.map(function (t) {
        return '<a href="' + t[1] + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + t[2] + '<span>' + t[3] + '</span></a>';
      }).join('') + '</nav>';
    };
    app.innerHTML = '<div class="adm-shell"><aside class="adm-side">' + (canAdd ? '<a class="btn btn--navy" href="' + newHref + '">+ ' + newText + '</a>' : '') + nav('adm-side__nav') + '</aside>' +
      '<div class="adm-shell__main">' + topBar(title) + content + '</div></div>' +
      (canAdd ? '<a class="adm-fab" href="' + newHref + '" aria-label="' + newText + '"><span aria-hidden="true">+</span></a>' : '') + nav('adm-tabbar');
    $('#logout').onclick = function () { logout(false); };
  }

  // ---------- Список вакансій (варіант B: перемикач і «⋯») ----------
  function renderList() {
    shell('vacancies', 'Вакансії',
      '<main class="adm-wrap adm-list adm-list--b">' +
      '<div class="adm-tools">' +
      '<div class="adm-chips" role="group" aria-label="Фільтр за статусом">' +
      [['all', 'Усі'], ['active', 'Активні'], ['hidden', 'Приховані'], ['inactive', 'Неактивні']].map(function (f) {
        return '<button type="button" data-filter="' + f[0] + '" aria-pressed="' + (state.filter === f[0]) + '">' + f[1] + ' <span data-count="' + f[0] + '"></span></button>';
      }).join('') + '</div>' +
      '<input id="q" type="search" placeholder="Пошук: назва, місто, партнер" aria-label="Пошук" value="' + esc(state.q) + '">' +
      '</div><div id="items"><p class="adm-loading">Завантаження…</p></div>' +
      '<button class="btn btn--sm" type="button" id="logout-all" style="justify-self:start">Вийти на всіх пристроях</button>' +
      '</main>');
    $('#logout-all').onclick = function () { logout(true); };
    $$('[data-filter]').forEach(function (b) {
      b.onclick = function () { state.filter = b.getAttribute('data-filter'); $$('[data-filter]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); drawItems(); };
    });
    $('#q').oninput = function () { state.q = this.value; drawItems(); };
    api('GET', '/api/admin/vacancies').then(function (r) { state.items = r.data.items || []; drawItems(); }).catch(function () {});
  }

  function itemHtml(v) {
    var thumb = v.photo ? '<img class="adm-thumb" src="/img/' + esc(v.photo) + '" alt="" width="56" height="56" loading="lazy">' : '<span class="adm-thumb" aria-hidden="true">💼</span>';
    // Телефон — лише місто; ПК — місто · ставка · найближчий виїзд (SPEC 2026-12-10).
    var meta = WIDE.matches ? [v.uk.city, payText(v), nextStart(v)].filter(Boolean).join(' · ') : v.uk.city;
    var badge = v.expired ? '<span class="adm-badge adm-badge--expired">Прострочена</span>' : v.status === 'inactive' ? '<span class="adm-badge adm-badge--inactive">' + STATUS.inactive + '</span>' : '';
    var on = v.status === 'active', locked = v.expired || v.status === 'inactive';
    var label = locked ? '' : on ? 'На сайті' : 'Прихована';
    return '<div class="adm-item" data-id="' + v.id + '"><a class="adm-link" href="#/edit/' + v.id + '">' + thumb +
      '<div class="adm-txt"><b>' + esc(v.uk.title) + '</b><span class="adm-subline">' + badge + '<span class="adm-meta">' + esc(meta) + '</span></span></div></a>' +
      '<div class="adm-sw">' + (WIDE.matches && label ? '<span class="adm-sw__label">' + label + '</span>' : '') +
      '<button class="adm-switch" type="button" role="switch" aria-checked="' + on + '" data-sw="' + v.id + '"' + (locked ? ' disabled' : '') +
      ' aria-label="Показувати на сайті: ' + esc(v.uk.title) + '"></button></div>' +
      '<button class="adm-dots" type="button" data-dots="' + v.id + '" aria-haspopup="menu" aria-label="Дії: ' + esc(v.uk.title) + '">⋯</button>' +
      (v.expired ? '<p class="adm-expired">Минула дата «Актуальна до», тому вакансії немає на сайті. <a href="#/edit/' + v.id + '">Змінити дату</a></p>' : '') + '</div>';
  }

  function drawItems() {
    var box = $('#items');
    if (!box) return;
    var counts = { all: state.items.length, active: 0, hidden: 0, inactive: 0 };
    state.items.forEach(function (v) { counts[v.status]++; });
    Object.keys(counts).forEach(function (k) { var e = $('[data-count="' + k + '"]'); if (e) e.textContent = counts[k]; });
    var q = state.q.trim().toLowerCase();
    var list = state.items.filter(function (v) {
      if (state.filter !== 'all' && v.status !== state.filter) return false;
      if (!q) return true;
      return [v.uk.title, v.uk.city, v.ru.title, v.ru.city, v.partner].join(' ').toLowerCase().indexOf(q) > -1;
    });
    if (!list.length) { box.innerHTML = '<p class="adm-empty">' + (state.items.length ? 'Нічого не знайдено.' : 'Вакансій ще немає. Натисніть «+».') + '</p>'; return; }
    box.innerHTML = '<div class="adm-list" style="padding:0">' + list.map(itemHtml).join('') + '</div>';
    $$('[data-sw]', box).forEach(function (b) {
      b.onclick = function () {
        var id = Number(b.getAttribute('data-sw')), next = b.getAttribute('aria-checked') === 'true' ? 'hidden' : 'active';
        setItemStatus(id, next);
      };
    });
    $$('[data-dots]', box).forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); openPop(b, Number(b.getAttribute('data-dots'))); }; });
  }
  if (WIDE.addEventListener) WIDE.addEventListener('change', function () { drawItems(); });

  function setItemStatus(id, status) {
    return api('POST', '/api/admin/vacancy-action', { id: id, action: 'status', status: status }).then(function (r) {
      if (!r.ok) return toast('Не вдалося змінити статус', true);
      toast('Статус: ' + STATUS[status]);
      state.items.forEach(function (v) { if (v.id === id) { v.stored_status = status; v.status = v.expired ? 'inactive' : status; } });
      drawItems();
    }).catch(function () {});
  }

  // Меню «⋯» картки: одне на сторінку, ставиться під кнопку.
  function closePop() { var p = $('.adm-pop'); if (p) p.remove(); }
  function openPop(btn, id) {
    closePop();
    var v = state.items.filter(function (x) { return x.id === id; })[0];
    if (!v) return;
    var off = (v.stored_status || v.status) === 'inactive';
    var pop = document.createElement('div');
    pop.className = 'adm-pop'; pop.setAttribute('role', 'menu');
    pop.innerHTML = '<a class="btn" role="menuitem" href="#/edit/' + id + '">Редагувати</a>' +
      '<button class="btn" type="button" role="menuitem" data-act="copy">Копіювати</button>' +
      (off ? '<button class="btn" type="button" role="menuitem" data-act="on">Повернути на сайт</button>'
        : '<button class="btn" type="button" role="menuitem" data-act="off">Зняти з сайту</button>') +
      '<button class="btn adm-pop__danger" type="button" role="menuitem" data-act="delete">Видалити</button>';
    document.body.appendChild(pop);
    var r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    var top = r.bottom + 6 + h > window.innerHeight - 8 ? r.top - h - 6 : r.bottom + 6;
    pop.style.top = Math.max(8, top) + window.scrollY + 'px';
    pop.style.left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) + 'px';
    pop.querySelector('[role="menuitem"]').focus();
    pop.onclick = function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.getAttribute('data-act');
      closePop();
      if (act === 'off') return setItemStatus(id, 'inactive');
      if (act === 'on') return setItemStatus(id, 'active');
      if (act === 'copy') {
        return api('POST', '/api/admin/vacancy-action', { id: id, action: 'copy' }).then(function (x) {
          if (!x.ok) return toast('Не вдалося скопіювати', true);
          toast('Скопійовано. Копія прихована.');
          renderList();
        }).catch(function () {});
      }
      if (act === 'delete') {
        confirmBox('Видалити вакансію «' + v.uk.title + '»? Її не можна буде відновити.').then(function (y) {
          if (!y) return;
          api('DELETE', '/api/admin/vacancies/' + id).then(function (x) {
            if (!x.ok) return toast('Не вдалося видалити', true);
            state.items = state.items.filter(function (z) { return z.id !== id; });
            drawItems();
            toast('Видалено');
          }).catch(function () {});
        });
      }
    };
  }
  document.addEventListener('click', function (e) { if (!e.target.closest('.adm-pop')) closePop(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); });
  window.addEventListener('hashchange', closePop);

  // ---------- Партнери (видно лише в адмінці) ----------
  function renderPartners() {
    shell('partners', 'Партнери', '<main class="adm-wrap adm-list adm-list--b"><div id="pitems"><p class="adm-loading">Завантаження…</p></div></main>');
    api('GET', '/api/admin/partners').then(function (r) {
      var items = (r.data && r.data.items) || [], box = $('#pitems');
      if (!box) return;
      if (!items.length) { box.innerHTML = '<p class="adm-empty">Партнерів ще немає. Натисніть «+».</p>'; return; }
      box.innerHTML = '<div class="adm-list" style="padding:0">' + items.map(function (p) {
        var meta = [p.contact, p.phone].filter(Boolean).join(' · ');
        return '<div class="adm-item adm-item--p"><a class="adm-link" href="#/partner/' + p.id + '"><span class="adm-thumb adm-thumb--p" aria-hidden="true">' + esc(p.name.charAt(0).toUpperCase()) + '</span>' +
          '<div class="adm-txt"><b>' + esc(p.name) + '</b><span class="adm-subline"><span class="adm-meta">' + esc(meta || 'Контакт не вказано') + '</span></span></div></a>' +
          '<span class="adm-count">' + (p.vacancies ? plural(p.vacancies, 'вакансія', 'вакансії', 'вакансій') : 'Без вакансій') + '</span></div>';
      }).join('') + '</div>';
    }).catch(function () {});
  }

  function renderPartnerForm(p) {
    var isNew = !p; p = p || { name: '', contact: '', phone: '', note: '', vacancies: 0 };
    var f = function (n, label, v, type, ph) {
      return '<label class="f">' + label + '<input type="' + (type || 'text') + '" name="p.' + n + '" value="' + esc(v) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '></label>';
    };
    app.innerHTML = topBar(isNew ? 'Новий партнер' : p.name, '#/partners', 'Партнери') +
      '<form class="adm-wrap adm-form" id="pform" novalidate><fieldset><legend>Партнер</legend>' +
      '<p class="adm-hint">Бачите лише ви, на сайті не показується.</p>' +
      f('name', 'Назва *', p.name, 'text', 'Напр.: Inditex Polska') + '<p class="err" data-for="name" hidden></p>' +
      f('contact', 'Контактна особа', p.contact, 'text', 'Напр.: Марек') +
      f('phone', 'Телефон', p.phone, 'tel', '+48 …') +
      '<label class="f">Примітка<textarea name="p.note" rows="4" placeholder="Умови співпраці, коли платять тощо">' + esc(p.note) + '</textarea></label></fieldset>' +
      (isNew ? '' : '<fieldset><legend>Вакансії</legend><p>' + (p.vacancies ? plural(p.vacancies, 'вакансія', 'вакансії', 'вакансій') + ' з цим партнером.' : 'Вакансій з цим партнером немає.') + '</p>' +
        '<button class="btn btn--sm" type="button" id="pshow">Показати вакансії</button></fieldset>') +
      '</form><div class="adm-bar"><div class="adm-wrap"><button class="btn btn--navy" type="button" id="psave">Зберегти</button>' +
      (isNew ? '' : '<button class="btn adm-pop__danger" type="button" id="pdelete">Видалити</button>') + '</div></div>';
    var form = $('#pform'), err = $('.err[data-for="name"]', form), nameI = $('[name="p.name"]', form);
    form.addEventListener('input', function () { err.hidden = true; nameI.removeAttribute('aria-invalid'); });
    var fail = function (text) { err.textContent = text; err.hidden = false; nameI.setAttribute('aria-invalid', 'true'); nameI.focus(); toast(text, true); };
    $('#psave').onclick = function () {
      var body = {}; ['name', 'contact', 'phone', 'note'].forEach(function (k) { body[k] = $('[name="p.' + k + '"]', form).value; });
      if (!body.name.trim()) return fail('Вкажіть назву партнера');
      api(isNew ? 'POST' : 'PUT', isNew ? '/api/admin/partners' : '/api/admin/partners/' + p.id, body).then(function (r) {
        if (r.status === 409) return fail('Партнер з такою назвою вже є');
        if (r.status === 400) return fail('Вкажіть назву партнера');
        if (!r.ok) return toast('Не вдалося зберегти', true);
        toast('Збережено');
        if (isNew) location.hash = '#/partner/' + r.data.id;
        else $('.adm-top h1').textContent = body.name.trim();
      }).catch(function () {});
    };
    if (!isNew) {
      $('#pshow').onclick = function () { state.q = p.name; state.filter = 'all'; location.hash = '#/'; };
      $('#pdelete').onclick = function () {
        if (p.vacancies) return toast('Є ' + plural(p.vacancies, 'вакансія', 'вакансії', 'вакансій') + ' з цим партнером. Спершу змініть партнера в них.', true);
        confirmBox('Видалити партнера «' + p.name + '»?').then(function (y) {
          if (!y) return;
          api('DELETE', '/api/admin/partners/' + p.id).then(function (r) {
            if (r.status === 409) return toast('Є ' + plural(r.data.count, 'вакансія', 'вакансії', 'вакансій') + ' з цим партнером. Спершу змініть партнера в них.', true);
            if (!r.ok) return toast('Не вдалося видалити', true);
            location.hash = '#/partners';
            toast('Видалено');
          }).catch(function () {});
        });
      };
    }
  }

  // Партнер у формі вакансії: список партнерів + «+ Новий партнер…» прямо у формі.
  var CONTRACTS = ['Umowa o pracę', 'Umowa zlecenie'];
  function partnerField(cur) {
    return '<label class="f">Партнер (роботодавець) <small>бачите лише ви, на сайті не показується</small>' +
      '<select name="partner"><option value="">Без партнера</option>' + (cur ? '<option value="' + esc(cur) + '" selected>' + esc(cur) + '</option>' : '') +
      '<option value="__new">+ Новий партнер…</option></select></label>' +
      '<div class="adm-pnew" id="partner-new" hidden><label class="f">Назва нового партнера<input type="text" id="partner-new-name" placeholder="Напр.: Inditex Polska"></label>' +
      '<button class="btn btn--sm" type="button" id="partner-new-add">Додати</button></div>';
  }
  function bindPartnerField() {
    var sel = $('select[name="partner"]'), box = $('#partner-new');
    if (!sel) return;
    var prev = sel.value;
    var fill = function (names, pick) {
      var cur = pick != null ? pick : sel.value === '__new' ? prev : sel.value;
      if (cur && names.map(function (n) { return n.toLowerCase(); }).indexOf(cur.toLowerCase()) < 0) names.push(cur);
      names.sort(function (a, b) { return a.localeCompare(b, 'uk'); });
      sel.innerHTML = '<option value="">Без партнера</option>' + names.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + '</option>'; }).join('') +
        '<option value="__new">+ Новий партнер…</option>';
      var match = names.filter(function (n) { return n.toLowerCase() === (cur || '').toLowerCase(); })[0];
      sel.value = match || '';
      prev = sel.value;
    };
    var names = [];
    api('GET', '/api/admin/partners').then(function (r) {
      names = ((r.data && r.data.items) || []).map(function (p) { return p.name; });
      if (sel.value !== '__new') fill(names.slice());
    }).catch(function () {});
    sel.addEventListener('change', function () {
      if (sel.value === '__new') { box.hidden = false; $('#partner-new-name').focus(); return; }
      box.hidden = true; prev = sel.value;
    });
    $('#partner-new-add').onclick = function () {
      var name = $('#partner-new-name').value.replace(/\s+/g, ' ').trim();
      if (!name) { toast('Вкажіть назву партнера', true); return $('#partner-new-name').focus(); }
      api('POST', '/api/admin/partners', { name: name }).then(function (r) {
        if (!r.ok && r.status !== 409) return toast('Не вдалося додати партнера', true);
        if (names.indexOf(name) < 0) names.push(name);
        fill(names.slice(), name);
        box.hidden = true; $('#partner-new-name').value = '';
        state.dirty = true; saveDraftSoon();
        toast(r.status === 409 ? 'Такий партнер уже є — вибрано його' : 'Партнера додано');
      }).catch(function () {});
    };
  }
  function contractField(cur) {
    var list = CONTRACTS.slice();
    if (cur && list.indexOf(cur) < 0) list.push(cur);  // старе інше значення не губиться
    return '<label class="f">Договір<select name="common.contract">' + list.map(function (o) {
      return '<option value="' + esc(o) + '"' + (o === (cur || 'Umowa zlecenie') ? ' selected' : '') + '>' + esc(o) + '</option>';
    }).join('') + '</select></label>';
  }

  // ---------- Форма вакансії ----------
  function empty() {
    return {
      status: 'active', partner: '', valid_until: '', photo: '', gallery: [],
      common: { rates: [{ amount: '', uk: '', ru: '' }], men: true, women: true, couples: false, age_from: 18, age_to: '', housing_free: false, housing_price: '', housing_people: '', starts: [], perks: [], contract: 'Umowa zlecenie', sphere: 'warehouse' },
      uk: {}, ru: {},
    };
  }

  function txt(name, label, opts) {
    opts = opts || {};
    var both = ['uk', 'ru'].map(function (L) {
      var n = L + '.' + name;
      var v = state.vacancy[L][name];
      var field = opts.area
        ? '<textarea name="' + n + '" rows="' + (opts.rows || 4) + '"' + (opts.ph ? ' placeholder="' + esc(opts.ph) + '"' : '') + '>' + esc(Array.isArray(v) ? v.join('\n') : v || '') + '</textarea>'
        : '<input type="text" name="' + n + '" value="' + esc(v || '') + '"' + (opts.ph ? ' placeholder="' + esc(opts.ph) + '"' : '') + '>';
      return '<label class="f only-' + L + '">' + esc(label) + (opts.req && L === 'uk' ? ' *' : '') + (L === 'ru' ? ' <small>RU</small>' : '') +
        (opts.hint ? ' <small>' + esc(opts.hint) + '</small>' : '') + field + '</label>';
    }).join('');
    return both + (opts.err ? '<p class="err" data-for="' + opts.err + '" hidden></p>' : '');
  }

  function rateRow(r) {
    return '<div class="adm-rep__row" data-rate>' +
      '<label class="f">Нетто, зл/год<input type="number" name="rate.amount" inputmode="decimal" step="0.01" min="0" value="' + esc(r.amount) + '" placeholder="27,5"></label>' +
      '<label class="f only-uk">Примітка <small>необов’язково</small><input type="text" name="rate.uk" value="' + esc(r.uk) + '" placeholder="Напр.: студенти до 26 років"></label>' +
      '<label class="f only-ru">Примітка <small>RU</small><input type="text" name="rate.ru" value="' + esc(r.ru) + '"></label>' +
      '<button class="adm-x" type="button" data-del aria-label="Прибрати ставку">×</button>' +
      // Кому ставка — галочками (2026-12-10). Жодної або всі три — для всіх.
      '<div class="adm-who" role="group" aria-label="Кому ця ставка"><span class="adm-who__t">Кому ця ставка <small>нічого не вибрано — для всіх</small></span>' +
      [['men', 'Чоловіки'], ['women', 'Жінки'], ['couples', 'Пари']].map(function (w) {
        return '<label class="adm-chip"><input type="checkbox" name="rate.who" value="' + w[0] + '"' + ((r.who || []).indexOf(w[0]) > -1 ? ' checked' : '') + '><span>' + w[1] + '</span></label>';
      }).join('') + '</div></div>';
  }
  function startRow(s) {
    return '<div class="adm-rep__row adm-rep__row--date" data-start>' +
      '<label class="f">Дата<input type="date" name="start.date" value="' + esc(s.date) + '"></label>' +
      '<label class="f">Місць<input type="number" name="start.places" inputmode="numeric" min="0" value="' + esc(s.places == null ? '' : s.places) + '"></label>' +
      '<button class="adm-x" type="button" data-del aria-label="Прибрати дату">×</button></div>';
  }
  function chk(name, label, on) {
    return '<label class="adm-check"><input type="checkbox" name="' + name + '"' + (on ? ' checked' : '') + '> ' + esc(label) + '</label>';
  }
  function photoBlock() {
    var v = state.vacancy;
    return '<p class="adm-sub">Головне фото <small>картка вакансії на сайті</small></p><div class="adm-photo"><div id="photo-preview">' + (v.photo ? '<img src="/img/' + esc(v.photo) + '" alt="Головне фото">' : '') + '</div>' +
      '<div class="adm-row"><span class="btn adm-file">' + (v.photo ? 'Замінити фото' : 'Додати головне фото') + '<input type="file" id="photo-input" accept="image/*" aria-label="Головне фото"></span>' +
      (v.photo ? '<button class="btn" type="button" id="photo-del">Прибрати</button>' : '') + '</div></div>';
  }
  function galleryBlock() {
    var g = state.vacancy.gallery;
    return '<p class="adm-sub">Житло та умови <small>галерея на сторінці вакансії</small></p><div class="adm-gal" id="gal">' + g.map(function (k, i) {
      return '<div><img src="/img/' + esc(k) + '" alt="Фото ' + (i + 1) + '"><button class="adm-x" type="button" data-gal-del="' + i + '" aria-label="Прибрати фото ' + (i + 1) + '">×</button></div>';
    }).join('') + '</div>' +
      (g.length < 8 ? '<span class="btn adm-file adm-add">+ Фото житла чи умов<input type="file" id="gallery-input" accept="image/*" multiple aria-label="Фото житла чи умов"></span>' : '') +
      '<p class="adm-hint">До 8 фото. Без облич людей і документів у кадрі.</p>';
  }

  function renderForm(v) {
    state.vacancy = v || empty();
    state.dirty = false;
    var x = state.vacancy, c = x.common, isNew = !x.id;
    app.innerHTML = topBar(isNew ? 'Нова вакансія' : x.uk.title, '#/') +
      '<form class="adm-wrap adm-form" id="vform" data-lang="uk" novalidate>' +
      '<div class="adm-tabs" role="tablist"><button type="button" role="tab" data-tab="uk" aria-selected="true">Українською</button><button type="button" role="tab" data-tab="ru" aria-selected="false">Російською</button></div>' +
      '<div id="draft-box"></div>' +
      '<div class="adm-tr only-ru"><button class="btn" type="button" id="translate"' + (state.me && state.me.translate ? '' : ' disabled') + '>Перекласти UA → RU</button>' +
      '<p class="adm-hint" id="translate-hint">' + (state.me && state.me.translate ? 'Заповнить російські поля перекладом з української. Перевірте їх перед збереженням.' : 'Автопереклад поки вимкнено. Російську можна не заповнювати: на сайті покажеться українська.') + '</p></div>' +

      '<fieldset><legend>Основне</legend>' +
      txt('title', 'Назва вакансії', { req: true, err: 'title', ph: 'Напр.: Працівник складу (комплектація)' }) +
      txt('city', 'Місто роботи', { req: true, err: 'city', ph: 'Напр.: Вроцлав' }) +
      '<label class="f">Сфера <small>для фільтра на сайті</small><select name="common.sphere">' + SPHERES.map(function (o) { return '<option value="' + o[0] + '"' + ((c.sphere || 'warehouse') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
      '</fieldset>' +

      '<fieldset><legend>Оплата</legend><div class="adm-rep" id="rates">' + c.rates.map(rateRow).join('') + '</div>' +
      '<p class="err" data-for="rates" hidden></p>' +
      '<button class="btn btn--sm adm-add" type="button" id="add-rate">+ Додати ставку</button>' +
      txt('bonus', 'Премії', { ph: 'Напр.: до 1000 зл на місяць' }) + '</fieldset>' +

      '<fieldset><legend>Графік</legend>' + txt('schedule', 'Графік', { req: true, err: 'schedule', ph: 'Напр.: 10–12 год, 5–6 днів' }) + '</fieldset>' +

      '<fieldset><legend>Житло</legend>' + chk('common.housing_free', 'Безкоштовно', c.housing_free) +
      '<div class="adm-row"><label class="f">Ціна, зл/міс<input type="number" name="common.housing_price" inputmode="decimal" value="' + esc(c.housing_price == null ? '' : c.housing_price) + '"' + (c.housing_free ? ' disabled' : '') + '></label>' +
      '<label class="f">Осіб у кімнаті<input type="text" name="common.housing_people" value="' + esc(c.housing_people) + '" placeholder="Напр.: 2–4"></label></div>' +
      '<p class="err" data-for="housing" hidden></p>' + txt('housing_note', 'Примітка', { ph: 'Напр.: сімейні пари живуть окремо' }) + '</fieldset>' +

      '<fieldset><legend>Для кого</legend><div class="adm-checks">' + chk('common.men', 'Чоловіки', c.men) + chk('common.women', 'Жінки', c.women) + chk('common.couples', 'Пари', c.couples) + '</div>' +
      '<div class="adm-row"><label class="f">Вік від<input type="number" name="common.age_from" inputmode="numeric" value="' + esc(c.age_from == null ? '' : c.age_from) + '"></label>' +
      '<label class="f">Вік до<input type="number" name="common.age_to" inputmode="numeric" value="' + esc(c.age_to == null ? '' : c.age_to) + '"></label></div></fieldset>' +

      '<fieldset><legend>Доїзд і переваги</legend>' + txt('transport', 'Доїзд', { ph: 'Напр.: безкоштовний автобус роботодавця' }) +
      '<div class="adm-checks">' + PERKS.map(function (p) { return chk('perk.' + p[0], p[1], c.perks.indexOf(p[0]) > -1); }).join('') + '</div>' +
      txt('perks_other', 'Інші переваги', { ph: 'Напр.: фрукти щочетверга' }) + '</fieldset>' +

      '<fieldset><legend>Обов’язки і вимоги</legend>' +
      txt('duties', 'Обов’язки', { area: true, hint: 'кожен пункт з нового рядка' }) +
      txt('reqs', 'Вимоги', { area: true, hint: 'кожен пункт з нового рядка' }) + '</fieldset>' +

      '<fieldset><legend>Виходи на роботу</legend><div class="adm-rep" id="starts">' + c.starts.map(startRow).join('') + '</div>' +
      '<button class="btn btn--sm adm-add" type="button" id="add-start">+ Додати дату</button>' +
      '<p class="adm-hint">Минулі дати на сайті ховаються самі.</p></fieldset>' +

      '<fieldset><legend>Фото</legend><div id="photo-box">' + photoBlock() + '</div><div id="gallery-box">' + galleryBlock() + '</div></fieldset>' +

      '<details class="adm-more"' + (x.uk.region || x.uk.near || x.uk.living || x.uk.shifts || x.uk.extra || x.partner ? ' open' : '') + '><summary>Ще умови <small>необов’язково: воєводство, зміни, договір, партнер…</small></summary><div class="adm-more__in">' +
      txt('region', 'Воєводство', { ph: 'Напр.: Нижньосілезьке воєводство' }) +
      txt('near', 'Орієнтир, відстань', { ph: 'Напр.: 90 км від Вроцлава' }) +
      txt('living', 'Місце проживання', { hint: 'якщо інше, ніж місто роботи' }) +
      txt('shifts', 'Зміни', { ph: 'Напр.: 6:00–14:00, 14:00–22:00' }) +
      contractField(c.contract) +
      txt('min_term', 'Мінімальний строк', { ph: 'Напр.: від 1 місяця' }) + txt('visa', 'Віза / документи', { ph: 'Напр.: робоча віза D або біометрія' }) + txt('language', 'Мова', { ph: 'Напр.: не потрібна' }) +
      txt('extra', 'Додатково', { area: true, rows: 5, hint: 'виплата зарплати, їдальня тощо' }) +
      partnerField(x.partner) +
      '</div></details>' +

      '<fieldset><legend>Публікація</legend><div class="adm-radio">' + Object.keys(STATUS).map(function (s) {
        var hint = { active: 'на сайті й у пошуку', hidden: 'лише за прямим посиланням', inactive: 'знята з сайту' }[s];
        return '<label class="adm-check"><input type="radio" name="status" value="' + s + '"' + (s === (x.stored_status || x.status) ? ' checked' : '') + '> ' + STATUS[s] + ' <small class="adm-hint">' + hint + '</small></label>';
      }).join('') + '</div>' +
      '<label class="f">Актуальна до <small>після цієї дати вакансія вимкнеться сама</small><input type="date" name="valid_until" value="' + esc(x.valid_until) + '"></label></fieldset>' +
      '</form>' +

      '<div class="adm-bar"><div class="adm-wrap">' +
      '<button class="btn btn--navy" type="button" id="save">Зберегти</button>' +
      (isNew ? '' : '<a class="btn" id="preview" target="_blank" rel="noopener" href="/vakansii/' + esc(x.slug_uk) + '/">Переглянути</a>' +
        '<div class="adm-menu"><button class="btn adm-more-btn" type="button" id="more" aria-haspopup="menu" aria-expanded="false" aria-label="Ще дії">⋯</button>' +
        '<div class="adm-menu__list" role="menu" hidden><button class="btn" type="button" role="menuitem" id="copy">Копіювати</button>' +
        '<button class="btn btn--danger" type="button" role="menuitem" id="delete">Видалити</button></div></div>') +
      '</div></div>';
    bindForm();
  }

  function bindForm() {
    var f = $('#vform');
    f.addEventListener('input', function (e) {
      state.dirty = true;
      saveDraftSoon();
      var t = e.target;
      if (t.getAttribute && t.getAttribute('aria-invalid') === 'true') {
        t.removeAttribute('aria-invalid');
        var er = t.getAttribute('data-err') && $('.err[data-for="' + t.getAttribute('data-err') + '"]');
        if (er) er.hidden = true;
      }
    });
    f.addEventListener('change', function () { state.dirty = true; saveDraftSoon(); });
    showDraftOffer();
    $$('[data-tab]').forEach(function (b) {
      b.onclick = function () {
        f.setAttribute('data-lang', b.getAttribute('data-tab'));
        $$('[data-tab]').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); });
      };
    });
    f.querySelector('[name="common.housing_free"]').onchange = function () {
      var p = f.querySelector('[name="common.housing_price"]');
      p.disabled = this.checked; if (this.checked) p.value = '';
    };
    $('#add-rate').onclick = function () { $('#rates').insertAdjacentHTML('beforeend', rateRow({ amount: '', who: [], uk: '', ru: '' })); };
    $('#add-start').onclick = function () { $('#starts').insertAdjacentHTML('beforeend', startRow({ date: '', places: '' })); };
    f.addEventListener('click', function (e) {
      var d = e.target.closest('[data-del]');
      if (d) { d.parentNode.remove(); state.dirty = true; }
    });
    bindPhotos();
    bindPartnerField();
    $('#save').onclick = save;
    $('#translate').onclick = translate;
    var more = $('#more');
    if (more) {
      var list = $('.adm-menu__list');
      var closeMenu = function () { list.hidden = true; more.setAttribute('aria-expanded', 'false'); };
      more.onclick = function (e) { e.stopPropagation(); list.hidden = !list.hidden; more.setAttribute('aria-expanded', String(!list.hidden)); if (!list.hidden) $('#copy').focus(); };
      document.addEventListener('click', function (e) { if (!e.target.closest('.adm-menu')) closeMenu(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !list.hidden) { closeMenu(); more.focus(); } });
      $('#copy').onclick = function () { closeMenu(); copy(); };
      $('#delete').onclick = function () { closeMenu(); del(); };
    }
    $('#back').onclick = function (e) {
      if (!state.dirty) return;
      e.preventDefault();
      confirmBox('Є незбережені зміни. Вийти без збереження?', 'Вийти').then(function (y) { if (y) { state.dirty = false; clearDraft(); location.hash = '#/'; } });
    };
  }

  function bindPhotos() {
    var pi = $('#photo-input');
    if (pi) pi.onchange = function () {
      if (!pi.files[0]) return;
      uploadImage(pi.files[0]).then(function (key) { state.vacancy.photo = key; state.dirty = true; $('#photo-box').innerHTML = photoBlock(); bindPhotos(); }).catch(function () {});
    };
    var pd = $('#photo-del');
    if (pd) pd.onclick = function () { state.vacancy.photo = ''; state.dirty = true; $('#photo-box').innerHTML = photoBlock(); bindPhotos(); };
    var gi = $('#gallery-input');
    if (gi) gi.onchange = function () {
      var files = Array.prototype.slice.call(gi.files, 0, 8 - state.vacancy.gallery.length);
      files.reduce(function (p, file, i) {
        return p.then(function () { return uploadImage(file, 'Завантажую ' + (i + 1) + ' з ' + files.length + '…').then(function (key) { state.vacancy.gallery.push(key); }); });
      }, Promise.resolve()).then(function () { state.dirty = true; $('#gallery-box').innerHTML = galleryBlock(); bindPhotos(); }).catch(function () { $('#gallery-box').innerHTML = galleryBlock(); bindPhotos(); });
    };
    $$('[data-gal-del]').forEach(function (b) {
      b.onclick = function () { state.vacancy.gallery.splice(Number(b.getAttribute('data-gal-del')), 1); state.dirty = true; $('#gallery-box').innerHTML = galleryBlock(); bindPhotos(); };
    });
  }

  // Стискаємо фото в браузері: до 1600 px по довшій стороні, webp (або jpeg, якщо браузер не вміє webp).
  function uploadImage(file, label) {
    toast(label || 'Завантажую фото…', false, true);
    $$('.adm-file input').forEach(function (i) { i.disabled = true; });
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        var cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.naturalWidth * k));
        cv.height = Math.max(1, Math.round(img.naturalHeight * k));
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        cv.toBlob(function (blob) {
          if (!blob || blob.type !== 'image/webp') {
            cv.toBlob(function (b2) { send(b2); }, 'image/jpeg', 0.85);
          } else send(blob);
        }, 'image/webp', 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); toast('Це не схоже на фото', true); reject(new Error('img')); };
      img.src = url;
      function send(blob) {
        api('POST', '/api/admin/upload', undefined, blob).then(function (r) {
          if (!r.ok) { $$('.adm-file input').forEach(function (i) { i.disabled = false; }); toast(r.status === 413 ? 'Фото завелике' : 'Не вдалося завантажити фото', true); return reject(new Error('upload')); }
          $$('.adm-file input').forEach(function (i) { i.disabled = false; });
          toast('Фото додано');
          resolve(r.data.key);
        }).catch(reject);
      }
    });
  }

  function collect() {
    var f = $('#vform');
    var val = function (n) { var e = f.querySelector('[name="' + n + '"]'); return e ? e.value : ''; };
    var on = function (n) { var e = f.querySelector('[name="' + n + '"]'); return !!(e && e.checked); };
    var lines = function (n) { return val(n).split('\n').map(function (s) { return s.trim(); }).filter(Boolean); };
    var lang = function (L) {
      var o = {};
      ['title', 'city', 'region', 'near', 'living', 'bonus', 'schedule', 'shifts', 'housing_note', 'transport', 'perks_other', 'min_term', 'visa', 'language', 'extra']
        .forEach(function (k) { o[k] = val(L + '.' + k); });
      o.duties = lines(L + '.duties'); o.reqs = lines(L + '.reqs');
      return o;
    };
    var st = f.querySelector('[name="status"]:checked');
    return {
      status: st ? st.value : 'active',
      partner: val('partner') === '__new' ? '' : val('partner'), valid_until: val('valid_until'),
      photo: state.vacancy.photo, gallery: state.vacancy.gallery.slice(),
      common: {
        rates: $$('[data-rate]', f).map(function (row) {
          return { amount: row.querySelector('[name="rate.amount"]').value, who: $$('[name="rate.who"]:checked', row).map(function (c) { return c.value; }), uk: row.querySelector('[name="rate.uk"]').value, ru: row.querySelector('[name="rate.ru"]').value };
        }),
        men: on('common.men'), women: on('common.women'), couples: on('common.couples'),
        age_from: val('common.age_from'), age_to: val('common.age_to'),
        housing_free: on('common.housing_free'), housing_price: val('common.housing_price'), housing_people: val('common.housing_people'),
        starts: $$('[data-start]', f).map(function (row) { return { date: row.querySelector('[name="start.date"]').value, places: row.querySelector('[name="start.places"]').value }; }),
        perks: PERKS.map(function (p) { return p[0]; }).filter(function (k) { return on('perk.' + k); }),
        contract: val('common.contract'),
        sphere: val('common.sphere'),
      },
      uk: lang('uk'), ru: lang('ru'),
    };
  }

  var ERR_FIELD = { title: 'uk.title', city: 'uk.city', schedule: 'uk.schedule', rates: 'rate.amount', housing: 'common.housing_price' };
  var ERR_NAME = { title: 'назва', city: 'місто', rates: 'ставка', schedule: 'графік', housing: 'житло' };
  function showErrors(errors) {
    $$('.err[data-for]').forEach(function (e) { e.hidden = true; e.textContent = ''; });
    $$('#vform [aria-invalid]').forEach(function (e) { e.removeAttribute('aria-invalid'); });
    var first = null, names = [];
    ['title', 'city', 'rates', 'schedule', 'housing'].forEach(function (k) {
      if (!errors || !errors[k]) return;
      var e = $('.err[data-for="' + k + '"]');
      if (e) { e.textContent = errors[k]; e.hidden = false; e.id = 'err-' + k; }
      var fld = $('#vform [name="' + ERR_FIELD[k] + '"]');
      if (k === 'housing' && fld && fld.disabled) fld = $('#vform [name="common.housing_free"]');
      if (fld) { fld.setAttribute('aria-invalid', 'true'); fld.setAttribute('aria-describedby', 'err-' + k); fld.setAttribute('data-err', k); first = first || fld; }
      names.push(ERR_NAME[k]);
    });
    if (first) {
      $('#vform').setAttribute('data-lang', 'uk');
      $$('[data-tab]').forEach(function (x) { x.setAttribute('aria-selected', String(x.getAttribute('data-tab') === 'uk')); });
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    return names;
  }

  // ---------- Чернетка: зберігаємо на телефоні, щоб не втратити заповнене ----------
  var draftTimer;
  function draftKey() { return 'adm-draft:' + (state.vacancy && state.vacancy.id ? state.vacancy.id : 'new'); }
  function saveDraftSoon() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(function () {
      try { localStorage.setItem(draftKey(), JSON.stringify({ at: Date.now(), data: collect() })); } catch (e) {}
    }, 400);
  }
  function clearDraft() { clearTimeout(draftTimer); try { localStorage.removeItem(draftKey()); } catch (e) {} }
  function showDraftOffer() {
    var raw; try { raw = localStorage.getItem(draftKey()); } catch (e) {}
    if (!raw) return;
    var d; try { d = JSON.parse(raw); } catch (e) { return; }
    var box = $('#draft-box');
    var when = new Date(d.at).toLocaleString('uk-UA', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    box.innerHTML = '<div class="adm-draft" role="status"><p>Є незбережена чернетка від ' + esc(when) + '.</p>' +
      '<div class="adm-row"><button class="btn btn--navy btn--sm" type="button" id="draft-restore">Відновити</button><button class="btn btn--sm" type="button" id="draft-drop">Видалити чернетку</button></div></div>';
    $('#draft-restore').onclick = function () {
      var v = state.vacancy, merged = Object.assign({}, v, d.data, { id: v.id, slug_uk: v.slug_uk, slug_ru: v.slug_ru, stored_status: d.data.status });
      renderForm(merged);
      $('#draft-box').innerHTML = '';
      state.dirty = true;
      toast('Чернетку відновлено. Не забудьте зберегти.');
    };
    $('#draft-drop').onclick = function () { clearDraft(); box.innerHTML = ''; };
  }

  function save() {
    var body = collect(), id = state.vacancy.id;
    var btn = $('#save'); btn.disabled = true;
    api(id ? 'PUT' : 'POST', id ? '/api/admin/vacancies/' + id : '/api/admin/vacancies', body).then(function (r) {
      btn.disabled = false;
      if (r.status === 400 && r.data.errors) { var names = showErrors(r.data.errors); return toast('Не заповнено: ' + names.join(', '), true); }
      if (!r.ok) return toast('Не вдалося зберегти', true);
      state.dirty = false;
      clearDraft();
      toast('Збережено');
      var nid = id || r.data.id;
      if (!id) { location.hash = '#/edit/' + nid; return; }
      renderForm(r.data);
      toast('Збережено');
    }).catch(function () { btn.disabled = false; });
  }

  function translate() {
    var body = collect();
    var filled = Object.keys(body.ru).some(function (k) { var v = body.ru[k]; return Array.isArray(v) ? v.length : v; });
    if (filled && !translate.ok) {
      return confirmBox('Російські поля вже заповнені. Замінити їх перекладом?', 'Замінити').then(function (y) { if (y) { translate.ok = true; translate(); translate.ok = false; } });
    }
    var b = $('#translate'); b.disabled = true; b.textContent = 'Перекладаю…';
    api('POST', '/api/admin/translate', { uk: body.uk, rates: body.common.rates }).then(function (r) {
      b.disabled = false; b.textContent = 'Перекласти UA → RU';
      if (!r.ok) return toast((r.data && r.data.message) || 'Не вдалося перекласти', true);
      var f = $('#vform');
      Object.keys(r.data.ru).forEach(function (k) {
        var e = f.querySelector('[name="ru.' + k + '"]');
        if (e) e.value = Array.isArray(r.data.ru[k]) ? r.data.ru[k].join('\n') : r.data.ru[k];
      });
      $$('[data-rate]', f).forEach(function (row, i) { if (r.data.rates[i]) row.querySelector('[name="rate.ru"]').value = r.data.rates[i]; });
      state.dirty = true;
      f.setAttribute('data-lang', 'ru');
      $$('[data-tab]').forEach(function (x) { x.setAttribute('aria-selected', String(x.getAttribute('data-tab') === 'ru')); });
      toast('Перекладено. Перевірте й збережіть.');
    }).catch(function () { b.disabled = false; b.textContent = 'Перекласти UA → RU'; });
  }

  function copy() {
    var go = function () {
      api('POST', '/api/admin/vacancy-action', { id: state.vacancy.id, action: 'copy' }).then(function (r) {
        if (!r.ok) return toast('Не вдалося скопіювати', true);
        state.dirty = false;
        location.hash = '#/edit/' + r.data.id;
        toast('Скопійовано. Копія прихована, поки ви її не активуєте.');
      }).catch(function () {});
    };
    if (!state.dirty) return go();
    confirmBox('Є незбережені зміни. Копіювати останню збережену версію?', 'Копіювати').then(function (y) { if (y) go(); });
  }

  function del() {
    confirmBox('Видалити вакансію «' + state.vacancy.uk.title + '»? Її не можна буде відновити.').then(function (y) {
      if (!y) return;
      api('DELETE', '/api/admin/vacancies/' + state.vacancy.id).then(function (r) {
        if (!r.ok) return toast('Не вдалося видалити', true);
        state.dirty = false;
        clearDraft();
        location.hash = '#/';
        toast('Видалено');
      }).catch(function () {});
    });
  }

  // ---------- Заявки з сайту (SPEC 2026-12-10) ----------
  var L_STATUS = [['new', 'Нова'], ['work', 'В роботі'], ['done', 'Оформлено'], ['rejected', 'Відмова']];
  var L_CONTACT = { call: 'Дзвінок', telegram: 'Telegram', viber: 'Viber' };
  var L_INTEREST = { work: 'Робота', work_visa: 'Робота й віза', visa: 'Лише віза', other: 'Інше' };
  var L_DOCS = { biometric: 'Біометрія', visa: 'Віза' };
  var L_FORM = { header: 'кнопка в шапці', hero: 'головний екран', inline: 'форма на сторінці', vacancy: 'сторінка вакансії', dock: 'нижня панель', menu: 'меню', cta: 'блок «Готові поїхати?»', 'jobs-empty': 'порожній список' };
  state.leads = []; state.lfilter = 'all'; state.lq = '';
  function kyivTime(iso) {
    return new Date(iso).toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
  function renderLeads() {
    shell('leads', 'Заявки',
      '<main class="adm-wrap adm-list adm-leads">' +
      '<div class="adm-tools">' +
      '<div class="adm-chips" role="group" aria-label="Фільтр заявок">' +
      [['all', 'Усі'], ['new', 'Нові'], ['work', 'В роботі'], ['done', 'Оформлено'], ['rejected', 'Відмова']].map(function (f) {
        return '<button type="button" data-lfilter="' + f[0] + '" aria-pressed="' + (state.lfilter === f[0]) + '">' + f[1] + ' <span data-lcount="' + f[0] + '"></span></button>';
      }).join('') + '</div>' +
      '<div class="adm-leads__bar"><input id="lq" type="search" placeholder="Пошук: ім’я, телефон, вакансія" aria-label="Пошук заявок" value="' + esc(state.lq) + '">' +
      '<a class="btn btn--sm" id="csv" href="/api/admin/leads/export" download>Вивантажити CSV</a></div>' +
      '</div><div id="litems"><p class="adm-loading">Завантаження…</p></div></main>');
    $$('[data-lfilter]').forEach(function (b) {
      b.onclick = function () { state.lfilter = b.getAttribute('data-lfilter'); $$('[data-lfilter]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); drawLeads(); };
    });
    $('#lq').oninput = function () { state.lq = this.value; drawLeads(); };
    api('GET', '/api/admin/leads').then(function (r) { state.leads = (r.data && r.data.items) || []; drawLeads(); }).catch(function () {});
  }
  function leadMatch(x) {
    if (state.lfilter !== 'all' && x.status !== state.lfilter) return false;
    var q = state.lq.trim().toLowerCase(), qd = q.replace(/\D/g, '');
    if (!q) return true;
    if ([x.name, x.vacancy, x.note, x.page, x.source].join(' ').toLowerCase().indexOf(q) > -1) return true;
    return qd.length >= 3 && x.phone.replace(/\D/g, '').indexOf(qd) > -1;
  }
  function leadHtml(x) {
    var digits = x.phone.replace(/\D/g, '');
    var write = x.contact === 'telegram' ? '<a class="btn btn--sm btn--tg" href="https://t.me/+' + digits + '" target="_blank" rel="noopener">Написати</a>'
      : x.contact === 'viber' ? '<a class="btn btn--sm btn--viber" href="viber://chat?number=%2B' + digits + '">Написати</a>' : '';
    var meta = [L_INTEREST[x.interest] || x.interest];
    if (x.docs) meta.push('Документи: ' + (L_DOCS[x.docs] || x.docs));
    if (x.vacancy) meta.push('Вакансія: ' + x.vacancy);
    var from = ['Звідки: ' + (x.source || 'не визначено'), L_FORM[x.form] || x.form, x.page, (x.lang || '').toUpperCase()].filter(Boolean).join(' · ');
    return '<article class="adm-lead" data-id="' + x.id + '">' +
      '<div class="adm-lead__head"><b>' + esc(x.name || 'Без імені') + '</b><time>' + esc(kyivTime(x.created_at)) + '</time></div>' +
      '<div class="adm-lead__row"><a class="btn btn--sm" href="tel:' + esc(x.phone) + '">' + esc(x.phone) + '</a>' + write +
      '<span class="adm-lead__how">Зручно: ' + esc(L_CONTACT[x.contact] || x.contact) + '</span></div>' +
      '<p class="adm-lead__meta">' + esc(meta.join(' · ')) + '</p><p class="adm-lead__from">' + esc(from) + '</p>' +
      '<div class="adm-lead__edit"><label>Статус<select name="status">' + L_STATUS.map(function (st) {
        return '<option value="' + st[0] + '"' + (x.status === st[0] ? ' selected' : '') + '>' + st[1] + '</option>';
      }).join('') + '</select></label>' +
      '<label>Нотатка<textarea name="note" rows="2" maxlength="2000" placeholder="Напр.: передзвонити в понеділок">' + esc(x.note) + '</textarea></label></div>' +
      '<button class="adm-lead__del" type="button" data-ldel>Видалити заявку</button></article>';
  }
  function drawLeads() {
    var box = $('#litems');
    if (!box) return;
    var counts = { all: state.leads.length, new: 0, work: 0, done: 0, rejected: 0 };
    state.leads.forEach(function (x) { counts[x.status]++; });
    Object.keys(counts).forEach(function (k) { var e = $('[data-lcount="' + k + '"]'); if (e) e.textContent = counts[k]; });
    var qs = [];
    if (state.lfilter !== 'all') qs.push('status=' + state.lfilter);
    if (state.lq.trim()) qs.push('q=' + encodeURIComponent(state.lq.trim()));
    $('#csv').href = '/api/admin/leads/export' + (qs.length ? '?' + qs.join('&') : '');
    var list = state.leads.filter(leadMatch);
    if (!state.leads.length) { box.innerHTML = '<p class="adm-empty">Заявок ще немає. Нові заявки з сайту з’являтимуться тут і, як і раніше, у Telegram.</p>'; return; }
    if (!list.length) { box.innerHTML = '<p class="adm-empty">Нічого не знайдено.</p>'; return; }
    box.innerHTML = list.map(leadHtml).join('');
    $$('.adm-lead', box).forEach(function (el) {
      var id = Number(el.getAttribute('data-id'));
      var lead = state.leads.filter(function (z) { return z.id === id; })[0];
      var save = function (patch) {
        return api('PATCH', '/api/admin/leads/' + id, patch).then(function (r) {
          if (!r.ok) return toast('Не вдалося зберегти', true);
          Object.keys(patch).forEach(function (k) { lead[k] = patch[k]; });
          toast('Збережено');
          if (patch.status) drawLeads();
        }).catch(function () {});
      };
      $('select[name="status"]', el).onchange = function () { save({ status: this.value }); };
      $('textarea[name="note"]', el).onchange = function () { save({ note: this.value }); };
      $('[data-ldel]', el).onclick = function () {
        confirmBox('Видалити заявку «' + (lead.name || lead.phone) + '»? Її не можна буде відновити.').then(function (y) {
          if (!y) return;
          api('DELETE', '/api/admin/leads/' + id).then(function () {
            state.leads = state.leads.filter(function (z) { return z.id !== id; });
            toast('Заявку видалено'); drawLeads();
          }).catch(function () {});
        });
      };
    });
  }

  // ---------- Адміни ----------
  function renderAdmins() {
    shell('admins', 'Адміни',
      '<main class="adm-wrap adm-list adm-admins">' +
      '<div class="adm-tools"><button class="btn btn--navy" type="button" id="invite">+ Запросити адміна</button></div>' +
      '<div class="adm-invite" id="invite-box" hidden><label for="invite-url">Посилання-запрошення</label>' +
      '<div class="adm-invite__row"><input id="invite-url" readonly><button class="btn btn--sm" type="button" id="invite-copy">Копіювати</button></div>' +
      '<p>Надішліть це посилання людині. Вона відкриє бота, натисне «Старт» — і стане адміном. Посилання одноразове й діє 24 години.</p></div>' +
      '<div id="aitems"><p class="adm-loading">Завантаження…</p></div>' +
      (state.tg ? '<button class="btn" type="button" id="open-browser">Відкрити адмінку в браузері</button>' : '') +
      '</main>');
    $('#invite').onclick = function () {
      api('POST', '/api/admin/admins', {}).then(function (r) {
        if (!r.ok) return toast('Не вдалося створити запрошення', true);
        $('#invite-box').hidden = false;
        $('#invite-url').value = r.data.url;
        $('#invite-url').select();
      }).catch(function () {});
    };
    $('#invite-copy').onclick = function () {
      var v = $('#invite-url').value;
      (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { toast('Скопійовано'); }, function () { $('#invite-url').select(); toast('Виділіть і скопіюйте посилання'); });
    };
    if ($('#open-browser')) $('#open-browser').onclick = function () {
      api('POST', '/api/admin/login-link', {}).then(function (r) {
        if (!r.ok) return toast('Не вдалося створити посилання', true);
        state.tg.openLink(r.data.url);
      }).catch(function () {});
    };
    drawAdmins();
  }
  function drawAdmins() {
    api('GET', '/api/admin/admins').then(function (r) {
      var box = $('#aitems');
      if (!box) return;
      box.innerHTML = ((r.data && r.data.items) || []).map(function (a) {
        var sub = a.owner ? 'Власник' : 'Додав(ла): ' + (a.added_by || '—') + (a.created_at ? ', ' + kyivTime(a.created_at) : '');
        return '<div class="adm-admin"><span class="adm-thumb adm-thumb--p" aria-hidden="true">' + esc((a.name || '?').charAt(0).toUpperCase()) + '</span>' +
          '<div class="adm-txt"><b>' + esc(a.name || 'Без імені') + (a.me ? ' <small>(це ви)</small>' : '') + '</b><span class="adm-meta">' + esc(sub) + ' · ID ' + esc(a.tg_id) + '</span></div>' +
          (a.owner || a.me ? '' : '<button class="btn btn--sm" type="button" data-del="' + esc(a.tg_id) + '">Видалити</button>') + '</div>';
      }).join('');
      $$('[data-del]', box).forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-del');
          confirmBox('Прибрати цього адміна? Він одразу втратить доступ до адмінки.', 'Прибрати').then(function (y) {
            if (!y) return;
            api('DELETE', '/api/admin/admins/' + encodeURIComponent(id)).then(function (x) {
              if (!x.ok) return toast('Не вдалося прибрати адміна', true);
              toast('Адміна прибрано'); drawAdmins();
            }).catch(function () {});
          });
        };
      });
    }).catch(function () {});
  }

  // ---------- Маршрути ----------
  function route() {
    if (!state.me) return;
    var h = location.hash || '#/';
    var m = h.match(/^#\/edit\/(\d+)$/);
    window.scrollTo(0, 0);
    if (h === '#/new') return renderForm(null);
    if (h === '#/partners') return renderPartners();
    if (h === '#/leads') return renderLeads();
    if (h === '#/admins') return renderAdmins();
    if (h === '#/partner/new') return renderPartnerForm(null);
    var pm = h.match(/^#\/partner\/(\d+)$/);
    if (pm) {
      app.innerHTML = '<p class="adm-loading">Завантаження…</p>';
      return api('GET', '/api/admin/partners/' + pm[1]).then(function (r) {
        if (!r.ok) { toast('Партнера не знайдено', true); location.hash = '#/partners'; return; }
        renderPartnerForm(r.data);
      }).catch(function () {});
    }
    if (m) {
      app.innerHTML = '<p class="adm-loading">Завантаження…</p>';
      return api('GET', '/api/admin/vacancies/' + m[1]).then(function (r) {
        if (!r.ok) { toast('Вакансію не знайдено', true); location.hash = '#/'; return; }
        renderForm(r.data);
      }).catch(function () {});
    }
    renderList();
  }

  // Міні-застосунок Telegram (кнопка «Адмін панель» у боті): вхід за підписаними даними Telegram, без кнопок.
  var inTg = /[?&]app=/.test(location.search) || /tgWebApp/.test(location.hash);
  function tgReady(cb) {
    if (window.Telegram && window.Telegram.WebApp) return cb(window.Telegram.WebApp);
    if (!inTg) return cb(null);
    var sc = document.createElement('script');
    sc.src = 'https://telegram.org/js/telegram-web-app.js';
    sc.onload = function () { cb(window.Telegram && window.Telegram.WebApp || null); };
    sc.onerror = function () { cb(null); };
    document.head.appendChild(sc);
  }
  function loadMe() {
    return fetch('/api/admin/me', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }, function () { return null; });
  }
  function boot() {
    tgReady(function (wa) {
      state.tg = wa && wa.initData ? wa : null;
      if (/^#tgWebApp/.test(location.hash)) { history.replaceState(null, '', location.pathname + location.search + '#/'); curHash = '#/'; }
      if (state.tg) { try { wa.ready(); if (wa.expand) wa.expand(); } catch (e) { /* старий Telegram */ } }
      loadMe().then(function (me) {
        if (me || !state.tg || state.tgTried) return me;
        state.tgTried = true;
        return fetch('/api/admin/login/tg', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ initData: state.tg.initData }) })
          .then(function (r) { return r.ok ? loadMe() : null; }, function () { return null; });
      }).then(function (me) {
        if (!me) return renderLogin();
        state.me = me;
        route();
      });
    });
  }

  // «Назад» браузера чи свайп: якщо у формі є незбережені зміни — питаємо (чернетка й так зберігається на телефоні).
  var curHash = location.hash || '#/';
  // Екранна клавіатура: видима висота помітно менша за звичну → ховаємо нижню панель, щоб не забирала місце.
  var fullH = window.innerHeight;
  function kbCheck() {
    var h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    var a = document.activeElement;
    var typing = a && a.closest && a.closest('.adm-form') && a.matches('input, textarea');
    if (!typing) fullH = Math.max(fullH, h);
    document.body.classList.toggle('kb-open', !!typing && h < fullH * 0.75);
  }
  (window.visualViewport || window).addEventListener('resize', kbCheck);
  document.addEventListener('focusin', kbCheck);
  document.addEventListener('focusout', function () { setTimeout(kbCheck, 50); });

  window.addEventListener('hashchange', function () {
    var next = location.hash || '#/';
    if (state.dirty && /^#\/(new|edit\/\d+)$/.test(curHash) && next !== curHash) {
      history.replaceState(null, '', curHash);
      confirmBox('Є незбережені зміни. Вийти без збереження? Чернетка лишиться на цьому телефоні.', 'Вийти').then(function (y) {
        if (y) { state.dirty = false; curHash = next; location.hash = next; }
      });
      return;
    }
    curHash = next;
    route();
  });
  boot();
})();
