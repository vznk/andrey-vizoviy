// Перелік сторінок етапу 1. Однаковий індекс = пара UA ↔ RU.
const ORIGIN = 'https://andriy-vizoviy.com.ua';

const UA = [
  '/',
  '/robota-v-polshchi/',
  '/robocha-viza/',
  '/vakansii/',
  '/vidhuky/',
  '/pro-nas/',
  '/kontakty/',
  '/polityka-konfidentsiinosti/',
  '/blog/',
  '/videoveryfikatsiya-na-vizu/',
  '/dokumenty-na-robochu-vizu/',
  '/vidkryty-vizu-perebuvaiuchy-za-kordonom/',
  '/vyizd-z-polshchi-pislia-podachi-na-kartu-pobytu/',
];

const RU = [
  '/ru/',
  '/ru/rabota-v-polshe/',
  '/ru/rabochaya-viza/',
  '/ru/vakansii/',
  '/ru/otzyvy/',
  '/ru/o-nas/',
  '/ru/kontakty/',
  '/ru/politika-konfidentsialnosti/',
  '/ru/blog/',
  '/ru/videoverifikatsiya-na-vizu/',
  '/ru/dokumenty-na-rabochuyu-vizu/',
  '/ru/otkryt-vizu-nakhodyas-za-granitsei/',
  '/ru/vyezd-iz-polshi-posle-podachi-na-kartu-pobyta/',
];

const ALL = [...UA, ...RU];
const pairOf = (path) => (UA.includes(path) ? RU[UA.indexOf(path)] : UA[RU.indexOf(path)]);

// Статті, які вже в Google: адреса й заголовок не змінюються
const KEEP = {
  '/videoveryfikatsiya-na-vizu/': 'Відеоверифікація на візу в Польщу: інструкція TLScontact',
  '/ru/videoverifikatsiya-na-vizu/': 'Верификация на визу в Польшу для украинцев: инструкция',
  '/dokumenty-na-robochu-vizu/': 'Документи на робочу візу в Польщу поштою: список 2026',
  '/ru/dokumenty-na-rabochuyu-vizu/': 'Документы на рабочую визу в Польшу по почте: список 2026',
};

module.exports = { ORIGIN, UA, RU, ALL, pairOf, KEEP };
