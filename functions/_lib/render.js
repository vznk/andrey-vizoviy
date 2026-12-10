// Публічна розмітка вакансій: картка, сторінка, JSON-LD JobPosting, рядки sitemap.
// Класи ті самі, що в погодженому макеті. Партнер сюди не потрапляє ніколи.
import SITE from './site.json';

const L10N = {
  uk: {
    per: '/ год нетто', zl: 'зл', more: 'Детальніше', jobs: 'Вакансії', page: 'Вакансія',
    men: 'Чоловіки', women: 'Жінки', couples: 'Пари', age: (a, b) => (a && b ? `${a}–${b} років` : a ? `від ${a} років` : `до ${b} років`),
    free: 'Житло безкоштовно', housingShort: (p) => `Житло ${p} зл/міс`, housingFree: 'Безкоштовно', housing: (p) => `${p} зл/міс`, people: (n) => `${n} особи в кімнаті`,
    startFrom: (d) => `з ${d}`, startAny: 'За домовленістю', places: (n) => `${n} місць`, living: 'Проживання', bonus: 'Премії',
    rates: 'Ставки нетто', perks: 'Що ми надаємо', extra: 'Додатково', photos: 'Фото житла та умов', starts: 'Виходи на роботу',
    perk: { no_experience: 'Без досвіду', training: 'Навчання на місці', own_language: 'Навчання вашою мовою', lunch: 'Безкоштовний обід', clothes: 'Робочий одяг безкоштовно', drinks: 'Безкоштовні напої', ticket: 'Повернення коштів за квиток', bonus_pay: 'Премії' },
    months: ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'],
    title: (t, c) => `${t}, ${c} | Вакансія`,
    desc: (t, c, pay, sch, h) => `${t} у місті ${c}: ${pay} зл/год нетто, ${sch}. ${h}. Допоможемо з візою та доїздом.`,
    dash: 'Уточнюйте',
    startTag: (d) => `Вихід ${d}`, perHour: 'зл/год',
    filters: { all: 'Усі', free: 'Житло безкоштовно', couples: 'Для пар', no_experience: 'Без досвіду', students: 'Студентам' },
    vf: { title: 'Фільтри', sphere: 'Сфера', allSpheres: 'Усі сфери', city: 'Місто', allCities: 'Усі міста', reset: 'Скинути', show: 'Показати', close: 'Закрити' },
    spheres: { warehouse: 'Склад / логістика', production: 'Виробництво', food: 'Харчове виробництво', auto: 'Автомобільні заводи', hotel: 'Готелі, ресторани, клінінг', other: 'Інше' },
    count: (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'актуальна вакансія' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'актуальні вакансії' : 'актуальних вакансій'} в Польщі`,
    listTail: 'Склади, житло, допомога з візою та доїздом.',
    jd: { rates: 'Ставки нетто', schedule: 'Графік', housing: 'Житло', transport: 'Доїзд', perks: 'Переваги' },
    apply: 'Залишити заявку', call: 'Подзвонити',
    shifts: 'Зміни', aboutHousing: 'Про житло', terms: 'Умови роботи', short: 'Коротко про головне',
  },
  ru: {
    per: '/ час нетто', zl: 'зл', more: 'Подробнее', jobs: 'Вакансии', page: 'Вакансия',
    men: 'Мужчины', women: 'Женщины', couples: 'Пары', age: (a, b) => (a && b ? `${a}–${b} лет` : a ? `от ${a} лет` : `до ${b} лет`),
    free: 'Жильё бесплатно', housingShort: (p) => `Жильё ${p} зл/мес`, housingFree: 'Бесплатно', housing: (p) => `${p} зл/мес`, people: (n) => `${n} человека в комнате`,
    startFrom: (d) => `с ${d}`, startAny: 'По договорённости', places: (n) => `${n} мест`, living: 'Проживание', bonus: 'Премии',
    rates: 'Ставки нетто', perks: 'Что мы предоставляем', extra: 'Дополнительно', photos: 'Фото жилья и условий', starts: 'Выходы на работу',
    perk: { no_experience: 'Без опыта', training: 'Обучение на месте', own_language: 'Обучение на вашем языке', lunch: 'Бесплатный обед', clothes: 'Рабочая одежда бесплатно', drinks: 'Бесплатные напитки', ticket: 'Возврат денег за билет', bonus_pay: 'Премии' },
    months: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
    title: (t, c) => `${t}, ${c} | Вакансия`,
    desc: (t, c, pay, sch, h) => `${t} в городе ${c}: ${pay} зл/час нетто, ${sch}. ${h}. Поможем с визой и доставкой.`,
    dash: 'Уточняйте',
    startTag: (d) => `Выход ${d}`, perHour: 'зл/час',
    filters: { all: 'Все', free: 'Жильё бесплатно', couples: 'Для пар', no_experience: 'Без опыта', students: 'Студентам' },
    vf: { title: 'Фильтры', sphere: 'Сфера', allSpheres: 'Все сферы', city: 'Город', allCities: 'Все города', reset: 'Сбросить', show: 'Показать', close: 'Закрыть' },
    spheres: { warehouse: 'Склад / логистика', production: 'Производство', food: 'Пищевое производство', auto: 'Автомобильные заводы', hotel: 'Отели, рестораны, клининг', other: 'Другое' },
    count: (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'актуальная вакансия' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'актуальные вакансии' : 'актуальных вакансий'} в Польше`,
    listTail: 'Склады, жильё, помощь с визой и доставкой.',
    jd: { rates: 'Ставки нетто', schedule: 'График', housing: 'Жильё', transport: 'Доставка', perks: 'Преимущества' },
    apply: 'Оставить заявку', call: 'Позвонить',
    shifts: 'Смены', aboutHousing: 'О жилье', terms: 'Условия работы', short: 'Коротко о главном',
  },
};

export const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ico = (n) => `<svg class="ico" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const fmt = (n) => String(n).replace('.', ',');

// Текст поля мовою сторінки; порожнє RU-поле береться з UA.
const tx = (v, L, f) => (L === 'ru' && v.ru && (Array.isArray(v.ru[f]) ? v.ru[f].length : v.ru[f]) ? v.ru[f] : v.uk[f]);
// Підпис ставки: «Чоловіки, пари · примітка». Усі три або жодної галочки — «кому» не пишемо.
const WHO_T = { uk: { men: 'чоловіки', women: 'жінки', couples: 'пари' }, ru: { men: 'мужчины', women: 'женщины', couples: 'пары' } };
const rateLabel = (r, L) => {
  const who = Array.isArray(r.who) && r.who.length && r.who.length < 3 ? r.who.map((w) => WHO_T[L][w]).join(', ') : '';
  const note = L === 'ru' && r.ru ? r.ru : r.uk;
  const t = [who, note].filter(Boolean).join(' · ');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
};

export const vacPath = (v, L) => (L === 'ru' ? `/ru/vakansii/${v.slug_ru}/` : `/vakansii/${v.slug_uk}/`);
export const imgUrl = (key) => `/img/${key}`;

export function payRange(v) {
  const a = v.common.rates.map((r) => r.amount);
  const min = Math.min(...a), max = Math.max(...a);
  return { min, max, text: min === max ? fmt(min) : `${fmt(min)}–${fmt(max)}` };
}

export function dateText(iso, L) {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${L10N[L].months[m - 1]}`;
}

export function nextStart(v, today) {
  return (v.common.starts || []).find((s) => !today || s.date >= today) || null;
}

function housingShort(v, L) {
  const l = L10N[L];
  return v.common.housing_free ? l.free : l.housingShort(fmt(v.common.housing_price));
}

export function filterKeys(v) {
  const c = v.common, out = [];
  if (c.housing_free) out.push('free');
  if (c.couples) out.push('couples');
  if (c.perks.includes('no_experience')) out.push('no_experience');
  if (c.rates.some((r) => /студент/i.test(r.uk || '') || /студент/i.test(r.ru || ''))) out.push('students');
  return out;
}

function headTags(v, L, today) {
  const l = L10N[L], ns = nextStart(v, today), out = [];
  if (ns) out.push(`<span class="tag tag--start">${esc(l.startTag(dateText(ns.date, L)))}</span>`);
  if (v.common.housing_free) out.push(`<span class="tag tag--ok">${esc(l.free)}</span>`);
  return out.join('');
}

function tags(v, L) {
  const l = L10N[L], c = v.common, out = [];
  if (c.men) out.push(l.men);
  if (c.women) out.push(l.women);
  if (c.couples) out.push(l.couples);
  if (c.perks.includes('no_experience')) out.push(l.perk.no_experience);
  return out.map((t) => `<span class="tag">${esc(t)}</span>`).join('');
}

export function cardHtml(v, L, today) {
  const l = L10N[L];
  // Обкладинка без написів: місто й іконку виводимо кодом поверх фото (або фону, якщо фото немає).
  const chip = `<span class="vac__chip">${ico('pin')} ${esc(tx(v, L, 'city'))}</span>`;
  const img = v.photo
    ? `<div class="vac__media"><img class="vac__img" src="${imgUrl(v.photo)}" alt="" width="640" height="400" loading="lazy" decoding="async">${chip}</div>`
    : `<div class="vac__media vac__media--ph"><span class="vac__phico">${ico('case')}</span>${chip}</div>`;
  return `<article class="card vac" data-filters="${filterKeys(v).join(' ')}" data-sphere="${esc(v.common.sphere || 'other')}" data-city="${esc(v.uk.city)}">${img}<div class="tags">${headTags(v, L, today)}${tags(v, L)}</div><h3><a class="vac__link" href="${vacPath(v, L)}">${esc(tx(v, L, 'title'))}</a></h3>
  <div class="vac__pay">${payRange(v).text} ${l.zl} <small>${l.per}</small></div>
  <div class="vac__meta"><span>${ico('pin')} ${esc(tx(v, L, 'city'))}</span><span>${ico('clock')} ${esc(tx(v, L, 'schedule'))}</span><span>${ico('home')} ${esc(housingShort(v, L))}</span></div>
  <span class="more vac__more" aria-hidden="true">${l.more} ${ico('arrow')}</span></article>`;
}

export function pageTitle(v, L) {
  const l = L10N[L], t = tx(v, L, 'title'), c = tx(v, L, 'city'), pay = `${payRange(v).text} ${l.perHour}`;
  for (const cand of [`${t}, ${c}: ${pay}`, `${t}, ${c}`, t]) if (cand.length <= 60) return cand;
  return t.slice(0, 59).replace(/\s+\S*$/, '') + '…';
}

export function listSeo(list, L) {
  const l = L10N[L];
  const cities = [...new Set(list.map((v) => tx(v, L, 'city')))];
  let desc = `${l.count(list.length)}: ${cities.join(', ')}. ${l.listTail}`;
  while (desc.length > 158 && cities.length > 1) { cities.pop(); desc = `${l.count(list.length)}: ${cities.join(', ')} та ін. ${l.listTail}`; }
  return { desc: desc.slice(0, 160) };
}

export function filtersHtml(list, L) {
  if (list.length < 2) return '';
  const l = L10N[L], f = l.vf, counts = {}, spheres = {}, cities = new Map();
  for (const v of list) {
    for (const k of filterKeys(v)) counts[k] = (counts[k] || 0) + 1;
    const sp = v.common.sphere || 'other';
    spheres[sp] = (spheres[sp] || 0) + 1;
    const c = cities.get(v.uk.city) || { n: 0, label: tx(v, L, 'city') };
    c.n++; cities.set(v.uk.city, c);
  }
  const sphereOpts = Object.keys(l.spheres).filter((k) => spheres[k]).map((k) => `<option value="${k}">${esc(l.spheres[k])} (${spheres[k]})</option>`).join('');
  const cityOpts = [...cities.entries()].sort((a, b) => b[1].n - a[1].n || a[1].label.localeCompare(b[1].label)).map(([k, c]) => `<option value="${esc(k)}">${esc(c.label)} (${c.n})</option>`).join('');
  const checks = ['free', 'couples', 'no_experience', 'students'].filter((k) => counts[k]).map((k) => `<label class="vf__check"><input type="checkbox" name="${k}"> ${esc(l.filters[k])}</label>`).join('');
  return `<div class="vf-bar"><button type="button" class="vf-open" aria-haspopup="dialog" aria-controls="vfilter">${SITE.filter_ico} ${esc(f.title)} <span class="vf-count" hidden></span></button></div>
<div class="vf" id="vfilter" role="dialog" aria-modal="true" aria-labelledby="vf-title" hidden><div class="vf__shade" data-vf-close></div><div class="vf__box">
  <div class="vf__head"><h2 id="vf-title">${esc(f.title)}</h2><button type="button" class="x" data-vf-close aria-label="${esc(f.close)}">${ico('close')}</button></div>
  <label class="vf__f"><span>${esc(f.sphere)}</span><select name="sphere"><option value="">${esc(f.allSpheres)}</option>${sphereOpts}</select></label>
  <label class="vf__f"><span>${esc(f.city)}</span><select name="city"><option value="">${esc(f.allCities)}</option>${cityOpts}</select></label>
  ${checks ? `<div class="vf__checks">${checks}</div>` : ''}
  <div class="vf__btns"><button type="button" class="btn" data-vf-reset>${esc(f.reset)}</button><button type="button" class="btn btn--navy" data-vf-show data-label="${esc(f.show)}">${esc(f.show)} ${list.length}</button></div>
</div></div>`;
}

export function itemListLd(list, L, origin) {
  return { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: list.map((v, i) => ({ '@type': 'ListItem', position: i + 1, url: origin + vacPath(v, L), name: tx(v, L, 'title') })) };
}

const ul = (items) => `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
const card = (h, inner) => `<div class="card"><h2>${esc(h)}</h2>${inner}</div>`;

export function detail(v, L, others, origin, today) {
  const l = L10N[L], S = SITE.labels[L], T = SITE.t[L], c = v.common;
  const title = tx(v, L, 'title'), city = tx(v, L, 'city'), region = tx(v, L, 'region');
  const pay = payRange(v);
  const ns = nextStart(v, today);
  const housing = (c.housing_free ? l.housingFree : l.housing(fmt(c.housing_price))) + (c.housing_people ? `, ${l.people(c.housing_people)}` : '');
  const opt = (f) => esc(tx(v, L, f));
  const shifts = tx(v, L, 'shifts');
  const futureStarts = (c.starts || []).filter((s) => !today || s.date >= today);
  // Умови: лише те, чого немає в плитках «Коротко»; порожні не показуємо.
  const facts = [
    ['clock', l.shifts, esc(shifts)],
    ['home', l.aboutHousing, esc(tx(v, L, 'housing_note'))],
    ['bus', S.transport, opt('transport')],
    ['doc', S.contract, esc(c.contract)],
    ['hourglass', S.term, opt('min_term')],
    ['passport', S.visa, opt('visa')],
    ['chat', S.language, opt('language')],
  ].filter((f) => f[2]);
  const dl = facts.map(([i, a, b]) => `<div class="fact"><span class="fact__ico">${ico(i)}</span><div><dt>${esc(a)}</dt><dd>${b}</dd></div></div>`).join('');
  // Коротко про головне: 3–4 плитки.
  const stat = (cls, i, label, value, sub) => `<div class="vstat vstat--${cls}"><span class="vstat__ico">${ico(i)}</span><span class="vstat__label">${esc(label)}</span><b>${esc(value)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
  const stats = [
    stat('home', 'home', S.housing, c.housing_free ? l.housingFree : l.housing(fmt(c.housing_price)), c.housing_people ? l.people(c.housing_people) : ''),
    ns ? stat('start', 'calendar', S.start, dateText(ns.date, L), ns.places ? l.places(ns.places) : '') : '',
    stat('time', 'clock', S.schedule, tx(v, L, 'schedule'), ''),
  ].join('');
  const age = c.age_from || c.age_to ? `<span class="tag">${esc(l.age(c.age_from, c.age_to))}</span>` : '';
  const rates = c.rates.length > 1 || rateLabel(c.rates[0], L)
    ? `<ul class="vrates">${c.rates.map((r) => `<li><span>${esc(rateLabel(r, L))}</span><b>${fmt(r.amount)} ${l.zl}</b></li>`).join('')}</ul>` : '';
  const sub = [
    tx(v, L, 'near') ? `<p class="vnear">${esc(tx(v, L, 'near'))}</p>` : '',
    tx(v, L, 'living') ? `<p class="vnear">${ico('home')} ${l.living}: ${esc(tx(v, L, 'living'))}</p>` : '',
  ].join('');
  const perkItems = c.perks.filter((p) => p !== 'no_experience').map((p) => l.perk[p]);
  if (tx(v, L, 'perks_other')) perkItems.push(tx(v, L, 'perks_other'));
  const vlist = (items, ok) => `<ul class="vlist${ok ? ' vlist--ok' : ''}">${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const duties = tx(v, L, 'duties'), reqs = tx(v, L, 'reqs');
  const dutyCards = [duties.length ? card(S.duties, vlist(duties)) : '', reqs.length ? card(S.reqs, vlist(reqs)) : ''].filter(Boolean);
  const blocks = [
    facts.length ? card(l.terms, `<dl class="facts">${dl}</dl>`) : '',
    dutyCards.length ? `<div class="vpair${dutyCards.length === 1 ? ' vpair--one' : ''}">${dutyCards.join('')}</div>` : '',
    perkItems.length ? card(l.perks, vlist(perkItems, true)) : '',
    futureStarts.length ? card(l.starts, `<div class="vstarts">${futureStarts.map((s) => `<span class="vstart"><b>${dateText(s.date, L)}</b>${s.places ? ' ' + l.places(s.places) : ''}</span>`).join('')}</div>`) : '',
    tx(v, L, 'extra') ? card(l.extra, `<p class="vextra">${esc(tx(v, L, 'extra')).replace(/\n/g, '<br>')}</p>`) : '',
    v.gallery.length ? card(l.photos, `<div class="vgal">${v.gallery.map((k) => `<button type="button" data-full="${imgUrl(k)}"><img src="${imgUrl(k)}" alt="" width="320" height="240" loading="lazy" decoding="async"></button>`).join('')}</div>`) : '',
    card(S.help, vlist(S.help_items, true)),
  ].join('');
  const photo = v.photo ? `<div class="vphoto-wrap"><img class="vphoto" src="${imgUrl(v.photo)}" alt="${esc(title)}" width="1200" height="750" decoding="async"><span class="vac__chip">${ico('pin')} ${esc(city)}</span></div>` : '';
  const bonus = tx(v, L, 'bonus') ? `<p class="vbonus">${ico('star')} ${esc(tx(v, L, 'bonus'))}</p>` : '';
  const crumbs = `<nav class="crumbs" aria-label="${esc(T.crumbs)}"><a href="${T.home}">${esc(T.home_label)}</a> / <a href="${SITE.jobs[L]}">${esc(S.jobs_label)}</a> / ${esc(title)}</nav>`;
  const others_ = others.filter((x) => x.id !== v.id).slice(0, 3);
  const similar = others_.length
    ? `<section class="sec vacs" style="padding-top:24px"><div class="wrap"><div class="head"><div><span class="label">${esc(S.similar_label)}</span><h2>${esc(S.similar)}</h2></div></div><div class="grid">${others_.map((x) => cardHtml(x, L, today)).join('')}</div></div></section>` : '';
  const body = `<div hidden data-page-vacancy="${esc(title)}"></div><section class="phead vacpage"><div class="wrap">${crumbs}
<div class="vgrid"><div>${photo}
  <div class="vhead"><div class="tags">${headTags(v, L, today)}${tags(v, L)}${age}</div><h1>${esc(title)}</h1><p class="vcity">${ico('pin')} ${esc(city)}${region ? ', ' + esc(region) : ''}</p>${sub}
    <div class="vpay">${pay.text} ${l.zl} <small>${l.per}</small></div>${rates}${bonus}</div>
  <h2 class="sr-only">${esc(l.short)}</h2><div class="vstats">${stats}</div>
  <div class="vbody">${blocks}</div>
</div>
<aside class="side"><div class="card apply"><b>${esc(S.apply_h)}</b><p>${esc(S.apply_p)}</p>
  <button class="btn btn--navy" type="button" data-lead="vacancy" data-vacancy="${esc(title)}">${esc(T.lead_btn)}</button>
  <a class="btn" href="tel:${SITE.phone}">${ico('phone')} ${esc(S.call)}</a>
  <div class="msg"><a class="btn btn--tg" href="${SITE.tg_chat}" target="_blank" rel="noopener">${ico('tg')} Telegram</a><a class="btn btn--viber" href="${SITE.viber}">${ico('viber')} Viber</a></div>
</div></aside>
</div></div></section>
${similar}`;

  const path = vacPath(v, L), pair = vacPath(v, L === 'ru' ? 'uk' : 'ru');
  const url = origin + path;
  const graph = [
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: T.home_label, item: origin + T.home },
      { '@type': 'ListItem', position: 2, name: S.jobs_label, item: origin + SITE.jobs[L] },
      { '@type': 'ListItem', position: 3, name: title, item: url },
    ] },
  ];
  if (v.status === 'active') {
    const J = l.jd;
    const descHtml = [
      `<p><b>${esc(title)}</b>, ${esc(city)}${region ? ', ' + esc(region) : ''}. ${pay.text} PLN/год нетто.</p>`,
      `<p>${J.rates}:</p>${ul(c.rates.map((r) => `${rateLabel(r, L) ? rateLabel(r, L) + ': ' : ''}${fmt(r.amount)} зл`))}`,
      `<p>${J.schedule}: ${esc(tx(v, L, 'schedule'))}${shifts ? '. ' + esc(shifts) : ''}.</p>`,
      `<p>${J.housing}: ${esc(housing)}${tx(v, L, 'housing_note') ? '. ' + esc(tx(v, L, 'housing_note')) : ''}.</p>`,
      tx(v, L, 'transport') ? `<p>${J.transport}: ${esc(tx(v, L, 'transport'))}.</p>` : '',
      perkItems.length ? `<p>${J.perks}:</p>${ul(perkItems)}` : '',
      tx(v, L, 'duties').length ? `<p>${esc(S.duties)}:</p>${ul(tx(v, L, 'duties'))}` : '',
      tx(v, L, 'reqs').length ? `<p>${esc(S.reqs)}:</p>${ul(tx(v, L, 'reqs'))}` : '',
    ].join('');
    const upd = new Date((v.updated_at || v.created_at || new Date().toISOString()).slice(0, 10) + 'T00:00:00Z');
    upd.setUTCDate(upd.getUTCDate() + 30);
    const jp = {
      '@type': 'JobPosting', title, description: descHtml, datePosted: (v.created_at || '').slice(0, 10),
      employmentType: ['FULL_TIME', 'TEMPORARY'], directApply: false, validThrough: v.valid_until || upd.toISOString().slice(0, 10),
      hiringOrganization: { '@type': 'Organization', name: 'Andriy Vizoviy', sameAs: origin + '/', logo: origin + '/img/logo.png' },
      jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: v.uk.city, addressRegion: region, addressCountry: 'PL' } },
      baseSalary: { '@type': 'MonetaryAmount', currency: 'PLN', value: { '@type': 'QuantitativeValue', minValue: pay.min, maxValue: pay.max, unitText: 'HOUR' } },
      url,
    };
    graph.push(jp);
  }
  return {
    path, pair, body, robots: v.status === 'active' ? '' : 'noindex, follow',
    title: pageTitle(v, L),
    desc: l.desc(title, city, pay.text, tx(v, L, 'schedule'), housingShort(v, L)).slice(0, 158),
    og: v.photo ? imgUrl(v.photo) : '/img/og.jpg',
    ld: { '@context': 'https://schema.org', '@graph': graph },
  };
}

export function sitemapXml(list, origin) {
  return list.map((v) => {
    const uk = origin + vacPath(v, 'uk'), ru = origin + vacPath(v, 'ru');
    const alt = `<xhtml:link rel="alternate" hreflang="uk" href="${uk}"/><xhtml:link rel="alternate" hreflang="ru" href="${ru}"/><xhtml:link rel="alternate" hreflang="x-default" href="${uk}"/>`;
    const mod = (v.updated_at || '').slice(0, 10);
    return [uk, ru].map((loc) => `<url><loc>${loc}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ''}${alt}</url>`).join('\n');
  }).join('\n');
}
