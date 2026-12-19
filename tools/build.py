#!/usr/bin/env python3
"""Збирає сторінки сайту з шаблону і текстів у tools/content/.

Запуск із кореня репозиторію:  python3 tools/build.py
Сторінки пишуться в корінь (index.html, ru/…, robota-v-polshchi/… тощо),
плюс sitemap.xml і llms.txt. Готові HTML-файли комітимо: Cloudflare віддає їх як є.
"""
import hashlib
import json
import os
import re
from html import escape, unescape

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

import sys
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from content import pages as C  # noqa: E402

ORIGIN = 'https://andriy-vizoviy.com.ua'
PHONE = '+380962517686'
PHONE_TXT = '+380 96 251 76 86'
VIBER = 'viber://chat?number=%2B380962517686'
# Особистий Telegram Андрія ще не надіслано: поки що посилання за номером телефону
TG_CHAT = 'https://t.me/+380962517686'
TG_CHANNEL = 'https://t.me/andrey_vizoviy'
VIBER_GROUP = 'https://invite.viber.com/?g2=AQAPkcz9Q6jd2Es1CzRIHDwyA0E6iK4Fq8qE3SFfbiqN0%2F3z1o0br3xcP2MvxJc8'
INSTAGRAM = 'https://www.instagram.com/andriy_vizoviy'
INSTAGRAM2 = 'https://www.instagram.com/andriy_vizoviy2'
TIKTOK = 'https://www.tiktok.com/@andriy_vizoviy.pl'
REVIEW = 'https://search.google.com/local/writereview?placeid=ChIJYap2RX0TL0cR-bDl1ooNLOw'
MAP = ('https://maps.google.com/maps?q=Andriy%20Vizoviy%2C%20%D0%BF%D1%80%D0%BE%D1%81%D0%BF%D0%B5%D0%BA%D1%82%20'
       '%D0%9C%D0%B8%D1%80%D1%83%2011%2C%20%D0%A0%D1%96%D0%B2%D0%BD%D0%B5&amp;z=16&amp;hl=uk&amp;output=embed')
DATE = '2026-12-09'

ICONS = {
    'viber': '<path fill="currentColor" d="M11.4 1C7.3 1.1 4.2 1.9 2.6 3.4 1.2 4.9.7 7.1.6 9.8c-.1 2.7-.2 7.8 4.7 9.2v2.1s0 .9.5 1c.7.2 1-.4 1.7-1.1l1.2-1.4c3.3.3 5.9-.4 6.2-.5.7-.2 4.4-.7 5-5.7.6-5.2-.3-8.4-2-9.9C17.3 2.7 15 1 11.4 1Zm.2 1.6c3.1 0 5 1.3 5.4 1.7 1.4 1.2 2.1 4 1.6 8.3-.5 4-3.4 4.3-4 4.5-.2.1-2.4.6-5.1.4 0 0-2 2.4-2.7 3.1-.1.1-.2.1-.3.1-.1 0-.1-.2-.1-.4v-3.4C2.2 15.8 2.3 11.6 2.4 9.4c.1-2.3.5-4.1 1.7-5.3 1.5-1.3 4.4-1.5 7.5-1.5Z"/>',
    'tg': '<path fill="currentColor" d="M21.9 4.4 18.8 19c-.2 1-.8 1.3-1.7.8l-4.7-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.8 8.8-7.9c.4-.3-.1-.5-.6-.2L6.8 12.9 2.2 11.4c-1-.3-1-1 .2-1.5l17.9-6.9c.8-.3 1.6.2 1.6 1.4Z"/>',
    'phone': '<path fill="currentColor" d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2Z"/>',
    'insta': '<g fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/></g><circle cx="17.4" cy="6.6" r="1.2" fill="currentColor"/>',
    'tiktok': '<path fill="currentColor" d="M16.6 2h-3.3v13.2a2.9 2.9 0 1 1-2.9-2.9c.3 0 .6 0 .9.1V9a6.3 6.3 0 1 0 5.3 6.2V8.6a7.6 7.6 0 0 0 4.4 1.4V6.7a4.4 4.4 0 0 1-4.4-4.4Z"/>',
    'arrow': '<path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    'check': '<path d="m5 12 4 4 10-10" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    'star': '<path fill="currentColor" d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9Z"/>',
    'case': '<rect x="3" y="7" width="18" height="13" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 7V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5V7M3 12.5h18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    'menu': '<path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    'close': '<path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    'clock': '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    'home': '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    'calendar': "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M3 10h18M8 3v4M16 3v4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    'bus': "<rect x=\"4\" y=\"3\" width=\"16\" height=\"15\" rx=\"3\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M4 11h16M8 18v3M16 18v3M8 14.5h.01M16 14.5h.01\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    'doc': "<path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M14 3v5h5M9 13h6M9 17h6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    'hourglass': "<path d=\"M6 3h12M6 21h12M7 3c0 5 10 6 10 9s-10 4-10 9M17 3c0 5-10 6-10 9s10 4 10 9\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    'passport': "<rect x=\"5\" y=\"3\" width=\"14\" height=\"18\" rx=\"2\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"12\" cy=\"10\" r=\"3\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M9 17h6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    'chat': "<path d=\"M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    'wallet': "<path d=\"M3 7a2 2 0 0 1 2-2h13v4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><rect x=\"3\" y=\"7\" width=\"18\" height=\"13\" rx=\"2\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M16 13.5h.01\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    'filter': "<path d=\"M4 6h16M7 12h10M10 18h4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"/>",
    'pin': '<path fill="none" stroke="currentColor" stroke-width="2" d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/>',
}


def i(name, cls='ico'):
    return f'<svg class="{cls}" aria-hidden="true"><use href="#i-{name}"/></svg>'


SPRITE = ('<svg width="0" height="0" style="position:absolute" aria-hidden="true">'
          + ''.join(f'<symbol id="i-{k}" viewBox="0 0 24 24">{v}</symbol>' for k, v in ICONS.items()) + '</svg>')

GA = '''  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    // Лише на справжньому домені: тестові адреси й локальні перевірки не потрапляють у статистику
    if (location.hostname === 'andriy-vizoviy.com.ua') {
      gtag('config', 'G-DDK7Q81PWW');
      (function () {
        var loaded = false;
        function loadGA() {
          if (loaded) return; loaded = true;
          var s = document.createElement('script');
          s.async = true;
          s.src = 'https://www.googletagmanager.com/gtag/js?id=G-DDK7Q81PWW';
          document.head.appendChild(s);
        }
        window.addEventListener('load', function () { setTimeout(loadGA, 1500); });
        ['scroll', 'pointerdown', 'keydown', 'touchstart'].forEach(function (e) {
          window.addEventListener(e, loadGA, { once: true, passive: true });
        });
      })();
    }
  </script>
  <script defer src="https://analytics.zavalniuk.dev/script.js" data-website-id="b74641c6-9f8f-43f6-aeaa-5af3e2092b61" data-domains="andriy-vizoviy.com.ua"></script>'''


def clean(html):
    return re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', ' ', html))).strip()


def picture(base, sizes, alt, w, h, cls='', eager=False, widths=(480, 750)):
    srcset = lambda ext: ', '.join(f'/img/{base}-{x}.{ext} {x}w' for x in widths)
    load = 'fetchpriority="high"' if eager else 'loading="lazy"'
    return (f'<picture><source type="image/webp" srcset="{srcset("webp")}" sizes="{sizes}">'
            f'<img src="/img/{base}-{widths[-1]}.jpg" srcset="{srcset("jpg")}" sizes="{sizes}" alt="{alt}" width="{w}" height="{h}" {load}{f" class={chr(34)}{cls}{chr(34)}" if cls else ""}></picture>')


# ---------------------------------------------------------------- частини макета
def header(L, t, page):
    other = page['pair']
    nav = ''.join(f'<a href="{href}"{" aria-current=" + chr(34) + "page" + chr(34) if href in (page["path"], page.get("nav_active")) else ""}>{label}</a>' for label, href in t['nav'])
    lang = (f'<span>UA</span><a href="{other}" hreflang="ru" lang="ru">RU</a>' if L == 'uk'
            else f'<a href="{other}" hreflang="uk" lang="uk">UA</a><span>RU</span>')
    logo = f'<a class="logo" href="{t["home"]}" aria-label="Andriy Vizoviy"><picture><source type="image/webp" srcset="/img/logo.webp"><img src="/img/logo.png" alt="Andriy Vizoviy" width="290" height="112"></picture></a>'
    return f'''<div class="topbar"><header class="wrap top">
    {logo}
    <nav class="nav" aria-label="{t["nav_label"]}">{nav}</nav>
    <div class="hright"><nav class="lang" aria-label="{t["lang_label"]}">{lang}</nav><button class="burger" type="button" aria-label="{t["menu"]}" aria-expanded="false" aria-controls="menu">{i("menu")}</button></div>
  </header></div>
  <div class="menu" id="menu" hidden>
    <div class="menu__top">{logo}<button class="x" type="button" aria-label="{t["close"]}">{i("close")}</button></div>
    <nav aria-label="{t["nav_label"]}">{nav}</nav>
    <nav class="lang" aria-label="{t["lang_label"]}">{lang}</nav>
    <div class="menu__btns"><a class="btn" href="tel:{PHONE}">{i("phone")} {PHONE_TXT}</a><div class="msg"><a class="btn btn--tg" href="{TG_CHAT}" target="_blank" rel="noopener">{i("tg")} Telegram</a><a class="btn btn--viber" href="{VIBER}">{i("viber")} Viber</a></div><button class="btn btn--navy" type="button" data-lead="menu">{t["lead_btn"]}</button></div>
  </div>'''


def footer(L, t):
    links = lambda items: ''.join(f'<a href="{h}">{label}</a>' for label, h in items)
    return f'''<footer class="foot"><div class="wrap">
    <div class="fgrid">
      <div><a class="logo" href="{t["home"]}" aria-label="Andriy Vizoviy"><picture><source type="image/webp" srcset="/img/logo.webp"><img src="/img/logo.png" alt="Andriy Vizoviy" width="290" height="112" loading="lazy"></picture></a><p>{t["foot_about"]}</p></div>
      <div><b>{t["foot_services"]}</b>{links(t["foot_services_links"])}</div>
      <div><b>{t["foot_company"]}</b>{links(t["foot_company_links"])}</div>
      <div><b>{t["foot_contacts"]}</b><a href="tel:{PHONE}">{PHONE_TXT}</a><a href="{TG_CHANNEL}" target="_blank" rel="noopener">{t["tg_channel"]}</a><a href="{VIBER_GROUP}" target="_blank" rel="noopener">{t["viber_group"]}</a><a href="{INSTAGRAM}" target="_blank" rel="noopener">Instagram</a><a href="{TIKTOK}" target="_blank" rel="noopener">TikTok</a></div>
    </div>
    <div class="fnote"><p>© <span id="year">2026</span> Andriy Vizoviy ({t["fop"]}). {t["disclaimer"]}</p><p class="fnote__links"><a href="{t["privacy_href"]}">{t["privacy"]}</a><a class="fdev" href="https://vznk.agency/?utm_source=client-footer&amp;utm_medium=referral&amp;utm_campaign=andriy-vizoviy" target="_blank" rel="noopener"><span>{t["dev"]}</span><svg width="16" height="16" viewBox="0 0 32 32" aria-hidden="true"><path d="M9 9l7 14" stroke="currentColor" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M23 9l-7 14" stroke="var(--teal)" stroke-width="6" stroke-linecap="round" fill="none"/></svg><b>vznk.agency</b></a></p></div>
  </div></footer>'''


def dock(t, shown=False):
    return f'''<div class="dock{' is-visible' if shown else ''}" id="dock">
    <button class="btn btn--navy" type="button" data-lead="dock">{t["lead_btn"]}</button>
    <a class="btn" href="tel:{PHONE}" aria-label="{t["call"]}">{i("phone")}</a>
  </div>'''


def lead_form(t, uid, interest=True):
    """Поля заявки. uid розрізняє форму у вікні та вбудовану (різні id полів)."""
    c, n = t['contact'], t['interest']
    # «Що вас цікавить» — лише у вікні заявки; у формі «Не знаєте, з чого почати?» його немає (рішення 2026-12-10)
    interest_block = f'''<fieldset class="f-interest"><legend>{t["f_interest"]}</legend><div class="seg seg--4">
        <label><input type="radio" name="interest" value="work" checked>{n[0]}</label>
        <label><input type="radio" name="interest" value="work_visa">{n[1]}</label>
        <label><input type="radio" name="interest" value="visa">{n[2]}</label>
        <label><input type="radio" name="interest" value="other">{n[3]}</label>
      </div></fieldset>''' if interest else ''
    return f'''<form class="lform" novalidate>
      <input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
      <div class="row">
        <label class="f" for="{uid}-name">{t["f_name"]}<input id="{uid}-name" type="text" name="name" autocomplete="given-name" placeholder="{t["f_name_ph"]}"></label>
        <div class="f phone-f"><label for="{uid}-phone">{t["f_phone"]}</label>
          <div class="phone-row"><select name="cc" aria-label="{t["cc_label"]}" data-hint="{t["ph_hint"]}">
            <option value="380" data-ph="67 123 45 67" selected>🇺🇦 +380</option><option value="48" data-ph="512 345 678">🇵🇱 +48</option></select>
          <input id="{uid}-phone" type="tel" name="phone" inputmode="tel" autocomplete="tel-national" placeholder="67 123 45 67" required aria-describedby="{uid}-phint {uid}-perr"></div>
          <small class="phint" id="{uid}-phint">{t["ph_hint"]} 67 123 45 67</small>
          <p class="err-msg" id="{uid}-perr" hidden></p></div>
      </div>
      <fieldset><legend>{t["f_contact"]}</legend><div class="seg">
        <label><input type="radio" name="contact" value="call" checked>{i("phone")} {c[0]}</label>
        <label><input type="radio" name="contact" value="telegram">{i("tg")} {c[1]}</label>
        <label><input type="radio" name="contact" value="viber">{i("viber")} {c[2]}</label>
      </div></fieldset>
      <fieldset class="f-docs" hidden><legend>{t["docs_q"]}</legend><div class="seg">
        <label><input type="radio" name="docs" value="biometric">{t["docs"][0]}</label>
        <label><input type="radio" name="docs" value="visa">{t["docs"][1]}</label>
      </div></fieldset>
      {interest_block}
      <input type="hidden" name="vacancy" value="">
      <button class="btn btn--navy" type="submit">{t["send"]} {i("arrow")}</button>
      <p class="legal">{t["agree"]}</p>
      <p class="alt">{t["or_write"]} <a href="{TG_CHAT}" target="_blank" rel="noopener">{t["in_telegram"]}</a></p>
    </form>
    <div class="lead__ok" hidden role="status">
      <div class="okic">{i("check")}</div><h3></h3><p class="lead__msg"></p>
      <p class="tgnote">{t["tg_note"]}</p>
      <a class="btn btn--tg" href="{TG_CHANNEL}" target="_blank" rel="noopener">{i("tg")} {t["tg_sub"]}</a>
    </div>
    <div class="lead__err" hidden role="alert">
      <h3>{t["err_h"]}</h3><p>{t["err_p"]}</p>
      <a class="btn" href="tel:{PHONE}">{i("phone")} {PHONE_TXT}</a>
      <div class="msg" style="width:100%"><a class="btn btn--tg" href="{TG_CHAT}" target="_blank" rel="noopener">{i("tg")} Telegram</a><a class="btn btn--viber" href="{VIBER}">{i("viber")} Viber</a></div>
      <button class="btn" type="button" data-lead-retry>{t["retry"]}</button>
    </div>'''


def modal(t):
    return f'''<div class="modal" id="lead" data-lead-box role="dialog" aria-modal="true" aria-labelledby="lead-title" hidden>
    <div class="modal__shade"></div>
    <div class="modal__box"><div class="modal__grab"></div>
      <div class="modal__head"><div><h2 id="lead-title" data-vac-title="{t["modal_h_vac"]}" data-gen-title="{t["modal_h_gen"]}">{t["modal_h"]}</h2><p data-vac-p="{t["modal_p_vac"]}">{t["modal_p"]}</p><p class="lead__vac" data-label="{t["vacancy_label"]}" hidden></p></div><button class="x" type="button" aria-label="{t["close"]}">{i("close")}</button></div>
      {lead_form(t, "m")}
    </div>
  </div>'''


def lead_section(t, sid='lead-inline'):
    """Вбудована форма заявки (головна, сторінки послуг)."""
    ticks = ''.join(f'<li>{i("check")}<span>{x}</span></li>' for x in t['lead_ticks'])
    return f'''<section class="sec" id="{sid}"><div class="wrap"><div class="lead-card" data-lead-box>
      <div class="lead-card__text"><span class="label">{t["lead_label"]}</span><h2>{t["lead_h"]}</h2><p>{t["lead_p"]}</p><ul class="checks">{ticks}</ul></div>
      <div>{lead_form(t, sid, interest=False)}</div>
    </div></div></section>'''


def cta(t):
    return f'''<section class="sec" id="contacts"><div class="wrap"><div class="cta">
      <div><h2>{t["cta_h"]}</h2><p>{t["cta_p"]}</p></div>
      <div class="cbtns"><a class="btn phone" href="tel:{PHONE}">{i("phone")} {PHONE_TXT}</a>
        <div class="msg"><a class="btn btn--tg" href="{TG_CHAT}" target="_blank" rel="noopener">{i("tg")} Telegram</a><a class="btn btn--viber" href="{VIBER}">{i("viber")} Viber</a></div>
        <button class="btn btn--ghost-dark" type="button" data-lead="cta">{t["lead_btn"]}</button></div>
    </div></div></section>'''


def faq(items, title):
    qs = ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in items)
    return f'<section class="sec" id="faq"><div class="wrap prose faq"><h2>{title}</h2>{qs}</div></section>'


def phead(page, t):
    crumbs = f'<nav class="crumbs" aria-label="{t["crumbs"]}"><a href="{t["home"]}">{t["home_label"]}</a> / {page["crumb"]}</nav>'
    lead = f'<p>{page["lead"]}</p>' if page.get('lead') else ''
    return f'<section class="phead"><div class="wrap">{crumbs}<h1>{page["h1"]}</h1>{lead}</div></section>'


def layout(page, body, ld):
    L = page['lang']
    t = C.T[L]
    url = ORIGIN + page['path']
    ua, ru = (page['path'], page['pair']) if L == 'uk' else (page['pair'], page['path'])
    og = page.get('og', '/img/og.jpg')
    ld_json = json.dumps(ld, ensure_ascii=False, indent=1)
    return f'''<!DOCTYPE html>
<html lang="{L}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>{page["title"]}</title>
  <meta name="description" content="{page["desc"]}">
  <meta name="theme-color" content="#0b1830">{chr(10) + '  <meta name="robots" content="noindex, follow">' if page.get('noindex') else ''}{chr(10) + '  <meta name="robots" content="%%ROBOTS%%">' if page.get('robots_token') else ''}
  <link rel="canonical" href="{url}">
  <link rel="alternate" hreflang="uk" href="{ORIGIN + ua}">
  <link rel="alternate" hreflang="ru" href="{ORIGIN + ru}">
  <link rel="alternate" hreflang="x-default" href="{ORIGIN + ua}">
  <meta property="og:type" content="{page.get("og_type", "website")}">
  <meta property="og:title" content="{page["title"]}">
  <meta property="og:description" content="{page["desc"]}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="{ORIGIN}{og}">
  <meta property="og:locale" content="{"uk_UA" if L == "uk" else "ru_UA"}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/img/favicon-96x96.png" type="image/png" sizes="96x96">
  <link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  {page.get("preload", "")}
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700;800&display=swap" media="print" onload="this.media='all'">
  <noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700;800&display=swap"></noscript>
  <link rel="stylesheet" href="/css/site.css?v={ver("css/site.css")}">
{GA}
  <script type="application/ld+json">
{ld_json}
  </script>
</head>
<body>
  {header(L, t, page)}
  <main>
{body}
  </main>
  {footer(L, t)}
  {'' if page.get('no_dock') else dock(t, 'data-dock-anchor' not in body)}
  {modal(t)}
  <div class="lightbox" id="lightbox" hidden><button class="x" type="button" aria-label="{t["close"]}">{i("close")}</button><img alt=""></div>
  {SPRITE}
  <script src="/js/site.js?v={ver("js/site.js")}" defer></script>
</body>
</html>
'''


# ---------------------------------------------------------------- розмітка Schema.org
def ld_page(page, faq_items=None, kind='WebPage', extra=None):
    url = ORIGIN + page['path']
    t = C.T[page['lang']]
    g = [
        {'@type': kind, '@id': url + '#webpage', 'url': url, 'name': page['title'], 'description': page['desc'],
         'inLanguage': page['lang'], 'isPartOf': {'@id': ORIGIN + '/#website'}, 'about': {'@id': ORIGIN + '/#organization'}},
    ]
    if page['path'] not in ('/', '/ru/'):
        g.append({'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': t['home_label'], 'item': ORIGIN + t['home']},
            {'@type': 'ListItem', 'position': 2, 'name': page['crumb'], 'item': url}]})
    if faq_items:
        g.append({'@type': 'FAQPage', '@id': url + '#faq', 'inLanguage': page['lang'],
                  'mainEntity': [{'@type': 'Question', 'name': clean(q), 'acceptedAnswer': {'@type': 'Answer', 'text': clean(a)}} for q, a in faq_items]})
    if extra:
        g.extend(extra)
    return {'@context': 'https://schema.org', '@graph': g}


def ld_home(page):
    org = json.load(open('tools/content/org.json', encoding='utf-8'))
    graph = []
    for node in org['@graph']:
        node = dict(node)
        if node['@type'] == 'WebPage':
            node.update({'@id': ORIGIN + page['path'] + '#webpage', 'url': ORIGIN + page['path'], 'name': page['title'],
                         'description': page['desc'], 'inLanguage': page['lang']})
        if node['@type'] == 'EmploymentAgency':
            node['description'] = page['desc']
            node.pop('priceRange', None)
        graph.append(node)
    return {'@context': 'https://schema.org', '@graph': graph}


# ---------------------------------------------------------------- запис
def ver(path):
    """Версія файлу за вмістом: браузер бере новий CSS/JS одразу після виходу, а не через 4 години кешу."""
    return hashlib.md5(open(path, 'rb').read()).hexdigest()[:10]


def write(page, html):
    path = page['path'].strip('/')
    out = os.path.join(path, 'index.html') if path else 'index.html'
    os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
    open(out, 'w', encoding='utf-8').write(html)
    return out


def main():
    built = []
    for page, body, ld in C.build_all(sys.modules[__name__]):
        built.append((page, write(page, layout(page, body, ld))))

    # Карта сайту: кожна сторінка з парою іншою мовою
    urls = []
    for page, _ in built:
        if page['lang'] != 'uk' or page.get('noindex'):
            continue
        ua, ru = ORIGIN + page['path'], ORIGIN + page['pair']
        for loc in (ua, ru):
            urls.append(f'''  <url>
    <loc>{loc}</loc>
    <lastmod>{page.get("lastmod", DATE)}</lastmod>
    <xhtml:link rel="alternate" hreflang="uk" href="{ua}"/>
    <xhtml:link rel="alternate" hreflang="ru" href="{ru}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="{ua}"/>
  </url>''')
    open('sitemap.xml', 'w', encoding='utf-8').write(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
        'xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + '\n'.join(urls) + '\n<!--VACANCIES-->\n</urlset>\n')

    open('llms.txt', 'w', encoding='utf-8').write(C.llms(ORIGIN, [p for p, _ in built if p['lang'] == 'uk' and not p.get('noindex')]))
    for page, out in built:
        print(f'{out:48} {len(page["title"]):3} {len(page["desc"]):4}  {page["title"]}')

    # Шаблони сторінки вакансії для Pages Function (публічно віддаються як 404)
    for L in ('uk', 'ru'):
        base = '/vakansii/' if L == 'uk' else '/ru/vakansii/'
        other = '/ru/vakansii/' if L == 'uk' else '/vakansii/'
        tpl = dict(key='vac', lang=L, path=base + '%%SLUG%%/', pair=other + '%%PAIR%%/', title='%%TITLE%%', desc='%%DESC%%',
                   og='%%OG%%', og_type='article', robots_token=True)
        os.makedirs(base.strip('/') + '/_tpl', exist_ok=True)
        open(base.strip('/') + '/_tpl/index.html', 'w', encoding='utf-8').write(layout(tpl, '%%BODY%%', '%%LD%%'))

    # Спільні дані для Pages Functions (сторінки вакансій із бази): один джерел для статики й функцій.
    site = dict(
        origin=ORIGIN, phone=PHONE, tg_chat=TG_CHAT, viber=VIBER,
        jobs={L: C.P('jobs', L) for L in ('uk', 'ru')},
        labels={L: {k: v for k, v in C.VL[L].items() if k != 'demo_note'} for L in ('uk', 'ru')},
        t={L: {k: C.T[L][k] for k in ('home', 'home_label', 'crumbs', 'lead_btn')} for L in ('uk', 'ru')},
        cta={L: cta(C.T[L]) for L in ('uk', 'ru')},
        filter_ico=i('filter'),
    )
    with open('functions/_lib/site.json', 'w', encoding='utf-8') as f:
        json.dump(site, f, ensure_ascii=False, indent=1)
        f.write('\n')

    # Адмінка — статичний файл: оновлюємо версії її CSS/JS.
    adm = open('admin/index.html', encoding='utf-8').read()
    for url, path in (('/css/site.css', 'css/site.css'), ('/admin/admin.css', 'admin/admin.css'), ('/admin/admin.js', 'admin/admin.js')):
        adm = re.sub(re.escape(url) + r'(\?v=[0-9a-f]+)?"', f'{url}?v={ver(path)}"', adm)
    open('admin/index.html', 'w', encoding='utf-8').write(adm)


if __name__ == '__main__':
    main()
