/* Адмінка вакансій Andriy Vizoviy. Без бібліотек: вхід через Telegram-бота, список, форма вакансії. */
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

  // ---------- Список ----------
  function topBar(title, back) {
    return '<header class="adm-top"><div class="adm-wrap">' +
      (back ? '<a class="back" href="#/" id="back">← Вакансії</a>' : '') +
      '<h1>' + esc(title) + '</h1>' +
      (back ? '' : '<div class="adm-user"><button class="btn btn--sm" type="button" id="logout">Вийти</button></div>') +
      '</div></header>';
  }

  function renderList() {
    app.innerHTML = topBar('Вакансії', false) +
      '<main class="adm-wrap adm-list">' +
      '<a class="btn btn--navy" href="#/new" id="new">+ Нова вакансія</a>' +
      '<div class="adm-tools">' +
      '<div class="adm-chips" role="group" aria-label="Фільтр за статусом">' +
      [['all', 'Усі'], ['active', 'Активні'], ['hidden', 'Приховані'], ['inactive', 'Неактивні']].map(function (f) {
        return '<button type="button" data-filter="' + f[0] + '" aria-pressed="' + (state.filter === f[0]) + '">' + f[1] + ' <span data-count="' + f[0] + '"></span></button>';
      }).join('') + '</div>' +
      '<input id="q" type="search" placeholder="Пошук: назва, місто, партнер" aria-label="Пошук" value="' + esc(state.q) + '">' +
      '</div><div id="items"><p class="adm-loading">Завантаження…</p></div>' +
      '<button class="btn btn--sm" type="button" id="logout-all" style="justify-self:start">Вийти на всіх пристроях</button>' +
      '</main>';
    $('#logout').onclick = function () { logout(false); };
    $('#logout-all').onclick = function () { logout(true); };
    $$('[data-filter]').forEach(function (b) {
      b.onclick = function () { state.filter = b.getAttribute('data-filter'); $$('[data-filter]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); drawItems(); };
    });
    $('#q').oninput = function () { state.q = this.value; drawItems(); };
    api('GET', '/api/admin/vacancies').then(function (r) { state.items = r.data.items || []; drawItems(); }).catch(function () {});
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
    if (!list.length) { box.innerHTML = '<p class="adm-empty">' + (state.items.length ? 'Нічого не знайдено.' : 'Вакансій ще немає. Натисніть «Нова вакансія».') + '</p>'; return; }
    box.innerHTML = '<div class="adm-list" style="padding:0">' + list.map(function (v) {
      var thumb = v.photo ? '<img class="adm-thumb" src="/img/' + esc(v.photo) + '" alt="" width="64" height="64" loading="lazy">' : '<span class="adm-thumb" aria-hidden="true">💼</span>';
      var meta = [v.uk.city, payText(v), nextStart(v)].filter(Boolean).join(' · ');
      var exp = '';
      return '<div class="adm-item"><a class="adm-link" href="#/edit/' + v.id + '">' + thumb + '<div><b>' + esc(v.uk.title) +
        '<span class="adm-badge adm-badge--' + v.status + '">' + STATUS[v.status] + '</span></b><span>' + esc(meta + exp) + '</span>' +
        (v.partner ? '<span>Партнер: ' + esc(v.partner) + '</span>' : '') + '</div></a>' +
        '<select class="adm-status" data-id="' + v.id + '" aria-label="Статус вакансії ' + esc(v.uk.title) + '">' +
        Object.keys(STATUS).map(function (s) { return '<option value="' + s + '"' + (s === v.stored_status ? ' selected' : '') + '>' + STATUS[s] + '</option>'; }).join('') +
        '</select>' + (v.expired ? '<p class="adm-expired">Минула дата «Актуальна до». Змініть її у вакансії, щоб вона знову з’явилася на сайті.</p>' : '') + '</div>';
    }).join('') + '</div>';
    $$('select.adm-status', box).forEach(function (sel) {
      sel.onchange = function () {
        api('POST', '/api/admin/vacancy-action', { id: Number(sel.getAttribute('data-id')), action: 'status', status: sel.value }).then(function (r) {
          if (!r.ok) return toast('Не вдалося змінити статус', true);
          toast('Статус: ' + STATUS[sel.value]);
          state.items.forEach(function (v) { if (v.id === Number(sel.getAttribute('data-id'))) { v.stored_status = sel.value; v.status = v.expired ? 'inactive' : sel.value; } });
          drawItems();
        }).catch(function () {});
      };
    });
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
      '<label class="f only-uk">Кому ця ставка<input type="text" name="rate.uk" value="' + esc(r.uk) + '" placeholder="Напр.: студенти до 26 років"></label>' +
      '<label class="f only-ru">Кому ця ставка <small>RU</small><input type="text" name="rate.ru" value="' + esc(r.ru) + '"></label>' +
      '<button class="adm-x" type="button" data-del aria-label="Прибрати ставку">×</button></div>';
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
    app.innerHTML = topBar(isNew ? 'Нова вакансія' : x.uk.title, true) +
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
      '<label class="f">Договір<input type="text" name="common.contract" list="contracts" value="' + esc(c.contract) + '"></label>' +
      '<datalist id="contracts"><option value="Umowa zlecenie"><option value="Umowa o pracę"><option value="Umowa tymczasowa"></datalist>' +
      txt('min_term', 'Мінімальний строк', { ph: 'Напр.: від 1 місяця' }) + txt('visa', 'Віза / документи', { ph: 'Напр.: робоча віза D або біометрія' }) + txt('language', 'Мова', { ph: 'Напр.: не потрібна' }) +
      txt('extra', 'Додатково', { area: true, rows: 5, hint: 'виплата зарплати, їдальня тощо' }) +
      '<label class="f">Партнер (роботодавець) <small>бачите лише ви, на сайті не показується</small>' +
      '<input type="text" name="partner" value="' + esc(x.partner) + '"></label>' +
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
    $('#add-rate').onclick = function () { $('#rates').insertAdjacentHTML('beforeend', rateRow({ amount: '', uk: '', ru: '' })); };
    $('#add-start').onclick = function () { $('#starts').insertAdjacentHTML('beforeend', startRow({ date: '', places: '' })); };
    f.addEventListener('click', function (e) {
      var d = e.target.closest('[data-del]');
      if (d) { d.parentNode.remove(); state.dirty = true; }
    });
    bindPhotos();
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
      partner: val('partner'), valid_until: val('valid_until'),
      photo: state.vacancy.photo, gallery: state.vacancy.gallery.slice(),
      common: {
        rates: $$('[data-rate]', f).map(function (row) {
          return { amount: row.querySelector('[name="rate.amount"]').value, uk: row.querySelector('[name="rate.uk"]').value, ru: row.querySelector('[name="rate.ru"]').value };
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

  // ---------- Маршрути ----------
  function route() {
    if (!state.me) return;
    var h = location.hash || '#/';
    var m = h.match(/^#\/edit\/(\d+)$/);
    window.scrollTo(0, 0);
    if (h === '#/new') return renderForm(null);
    if (m) {
      app.innerHTML = '<p class="adm-loading">Завантаження…</p>';
      return api('GET', '/api/admin/vacancies/' + m[1]).then(function (r) {
        if (!r.ok) { toast('Вакансію не знайдено', true); location.hash = '#/'; return; }
        renderForm(r.data);
      }).catch(function () {});
    }
    renderList();
  }

  function boot() {
    api('GET', '/api/admin/me').then(function (r) {
      if (!r.ok) return renderLogin();
      state.me = r.data;
      route();
    }).catch(function () {});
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
