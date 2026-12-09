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
  },
};

export const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ico = (n) => `<svg class="ico" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const fmt = (n) => String(n).replace('.', ',');

// Текст поля мовою сторінки; порожнє RU-поле береться з UA.
const tx = (v, L, f) => (L === 'ru' && v.ru && (Array.isArray(v.ru[f]) ? v.ru[f].length : v.ru[f]) ? v.ru[f] : v.uk[f]);
const rateLabel = (r, L) => (L === 'ru' && r.ru ? r.ru : r.uk);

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

function tags(v, L) {
  const l = L10N[L], c = v.common, out = [];
  if (c.men) out.push(l.men);
  if (c.women) out.push(l.women);
  if (c.couples) out.push(l.couples);
  if (c.perks.includes('no_experience')) out.push(l.perk.no_experience);
  return out.map((t) => `<span class="tag">${esc(t)}</span>`).join('');
}

export function cardHtml(v, L) {
  const l = L10N[L];
  const img = v.photo ? `<img class="vac__img" src="${imgUrl(v.photo)}" alt="" width="640" height="400" loading="lazy" decoding="async">` : '';
  return `<article class="card vac">${img}<div class="tags">${tags(v, L)}</div><h3>${esc(tx(v, L, 'title'))}</h3>
  <div class="vac__pay">${payRange(v).text} ${l.zl} <small>${l.per}</small></div>
  <div class="vac__meta"><span>${ico('pin')} ${esc(tx(v, L, 'city'))}</span><span>${ico('clock')} ${esc(tx(v, L, 'schedule'))}</span><span>${ico('home')} ${esc(housingShort(v, L))}</span></div>
  <a class="more vac__more" href="${vacPath(v, L)}">${l.more} ${ico('arrow')}</a></article>`;
}

const ul = (items) => `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
const card = (h, inner) => `<div class="card"><h2>${esc(h)}</h2>${inner}</div>`;

export function detail(v, L, others, origin, today) {
  const l = L10N[L], S = SITE.labels[L], T = SITE.t[L], c = v.common;
  const title = tx(v, L, 'title'), city = tx(v, L, 'city'), region = tx(v, L, 'region');
  const pay = payRange(v);
  const ns = nextStart(v, today);
  const housing = (c.housing_free ? l.housingFree : l.housing(fmt(c.housing_price))) + (c.housing_people ? `, ${l.people(c.housing_people)}` : '');
  const or = (f) => esc(tx(v, L, f)) || l.dash;
  const facts = [
    [S.schedule, esc(tx(v, L, 'schedule')) + (tx(v, L, 'shifts') ? `<br><small>${esc(tx(v, L, 'shifts'))}</small>` : '')],
    [S.contract, esc(c.contract) || l.dash],
    [S.housing, esc(housing) + (tx(v, L, 'housing_note') ? `<br><small>${esc(tx(v, L, 'housing_note'))}</small>` : '')],
    [S.transport, or('transport')],
    [S.start, ns ? l.startFrom(dateText(ns.date, L)) : l.startAny],
    [S.term, or('min_term')],
    [S.visa, or('visa')],
    [S.language, or('language')],
  ];
  const dl = facts.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${b}</dd></div>`).join('');
  const age = c.age_from || c.age_to ? `<span class="tag">${esc(l.age(c.age_from, c.age_to))}</span>` : '';
  const rates = c.rates.length > 1 || c.rates[0].uk
    ? `<ul class="vrates">${c.rates.map((r) => `<li><span>${esc(rateLabel(r, L))}</span><b>${fmt(r.amount)} ${l.zl}</b></li>`).join('')}</ul>` : '';
  const sub = [
    tx(v, L, 'near') ? `<p class="vnear">${esc(tx(v, L, 'near'))}</p>` : '',
    tx(v, L, 'living') ? `<p class="vnear">${ico('home')} ${l.living}: ${esc(tx(v, L, 'living'))}</p>` : '',
  ].join('');
  const perkItems = c.perks.filter((p) => p !== 'no_experience').map((p) => l.perk[p]);
  if (tx(v, L, 'perks_other')) perkItems.push(tx(v, L, 'perks_other'));
  const futureStarts = (c.starts || []).filter((s) => !today || s.date >= today);
  const blocks = [
    tx(v, L, 'duties').length ? card(S.duties, ul(tx(v, L, 'duties'))) : '',
    tx(v, L, 'reqs').length ? card(S.reqs, ul(tx(v, L, 'reqs'))) : '',
    perkItems.length ? card(l.perks, ul(perkItems)) : '',
    futureStarts.length > 1 ? card(l.starts, ul(futureStarts.map((s) => dateText(s.date, L) + (s.places ? ` · ${l.places(s.places)}` : '')))) : '',
    tx(v, L, 'extra') ? card(l.extra, `<p class="vextra">${esc(tx(v, L, 'extra')).replace(/\n/g, '<br>')}</p>`) : '',
    v.gallery.length ? card(l.photos, `<div class="vgal">${v.gallery.map((k) => `<button type="button" data-full="${imgUrl(k)}"><img src="${imgUrl(k)}" alt="" width="320" height="240" loading="lazy" decoding="async"></button>`).join('')}</div>`) : '',
    card(S.help, ul(S.help_items)),
  ].join('');
  const photo = v.photo ? `<img class="vphoto" src="${imgUrl(v.photo)}" alt="${esc(title)}" width="1200" height="750" decoding="async">` : '';
  const bonus = tx(v, L, 'bonus') ? `<p class="vstud">${l.bonus}: ${esc(tx(v, L, 'bonus'))}</p>` : '';
  const crumbs = `<nav class="crumbs" aria-label="${esc(T.crumbs)}"><a href="${T.home}">${esc(T.home_label)}</a> / <a href="${SITE.jobs[L]}">${esc(S.jobs_label)}</a> / ${esc(title)}</nav>`;
  const others_ = others.filter((x) => x.id !== v.id).slice(0, 3);
  const similar = others_.length
    ? `<section class="sec vacs" style="padding-top:24px"><div class="wrap"><div class="head"><div><span class="label">${esc(S.similar_label)}</span><h2>${esc(S.similar)}</h2></div></div><div class="grid">${others_.map((x) => cardHtml(x, L)).join('')}</div></div></section>` : '';
  const body = `<section class="phead vacpage"><div class="wrap">${crumbs}
<div class="vgrid"><div>${photo}
  <div class="vhead"><div class="tags">${tags(v, L)}${age}</div><h1>${esc(title)}</h1><p class="vcity">${ico('pin')} ${esc(city)}${region ? ', ' + esc(region) : ''}</p>${sub}
    <div class="vpay">${pay.text} ${l.zl} <small>${l.per}</small></div>${rates}${bonus}
    <dl class="facts">${dl}</dl></div>
  <div class="vbody">${blocks}</div>
</div>
<aside class="side"><div class="card apply"><b>${esc(S.apply_h)}</b><p>${esc(S.apply_p)}</p>
  <button class="btn btn--navy" type="button" data-lead="vacancy" data-vacancy="${esc(title)}">${esc(T.lead_btn)}</button>
  <a class="btn" href="tel:${SITE.phone}">${ico('phone')} ${esc(S.call)}</a>
  <div class="msg"><a class="btn btn--tg" href="${SITE.tg_chat}" target="_blank" rel="noopener">${ico('tg')} Telegram</a><a class="btn btn--viber" href="${SITE.viber}">${ico('viber')} Viber</a></div>
</div></aside>
</div></div></section>
${similar}${SITE.cta[L]}`;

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
    const descHtml = [
      `<p>${esc(title)}, ${esc(city)}. ${pay.text} PLN/год нетто. ${esc(tx(v, L, 'schedule'))}.</p>`,
      tx(v, L, 'duties').length ? `<p>${esc(S.duties)}:</p>${ul(tx(v, L, 'duties'))}` : '',
      tx(v, L, 'reqs').length ? `<p>${esc(S.reqs)}:</p>${ul(tx(v, L, 'reqs'))}` : '',
      `<p>${esc(S.housing)}: ${esc(housing)}.</p>`,
    ].join('');
    const jp = {
      '@type': 'JobPosting', title, description: descHtml, datePosted: (v.created_at || '').slice(0, 10),
      employmentType: ['FULL_TIME', 'TEMPORARY'],
      hiringOrganization: { '@type': 'Organization', name: 'Andriy Vizoviy', sameAs: origin + '/', logo: origin + '/img/logo.png' },
      jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: v.uk.city, addressRegion: region, addressCountry: 'PL' } },
      baseSalary: { '@type': 'MonetaryAmount', currency: 'PLN', value: { '@type': 'QuantitativeValue', minValue: pay.min, maxValue: pay.max, unitText: 'HOUR' } },
      url,
    };
    if (v.valid_until) jp.validThrough = v.valid_until;
    graph.push(jp);
  }
  return {
    path, pair, body, robots: v.status === 'active' ? '' : 'noindex, follow',
    title: l.title(title, city),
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
