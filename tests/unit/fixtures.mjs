// Вакансія у форматі адмінки, як у реальних постах каналу.
export function sampleInput(over = {}) {
  return {
    status: 'active',
    partner: 'ТОВ Партнер-Секрет',
    valid_until: '',
    photo: '',
    gallery: [],
    common: {
      rates: [{ amount: 26.3, uk: 'Після 26 років', ru: 'После 26 лет' }, { amount: 32.5, uk: 'Студенти до 26 років', ru: 'Студенты до 26 лет' }],
      men: true, women: true, couples: true, age_from: 18, age_to: 55,
      housing_free: true, housing_price: null, housing_people: '3–5',
      starts: [{ date: '2026-12-16', places: 10 }, { date: '2027-01-12', places: 5 }],
      perks: ['no_experience', 'clothes', 'ticket'],
      contract: 'Umowa zlecenie',
    },
    uk: {
      title: 'Склад HERMES', city: 'Konin Żagański', region: 'Любуське воєводство', near: '60 км від Зелена Гура', living: 'Żary та Żagań',
      bonus: 'Премії щомісяця', schedule: '8 год, 5–6 днів', shifts: '6:00–14:00, 10:00–18:00, 22:00–6:00', housing_note: 'Сімейні пари окремо',
      transport: 'Безкоштовний доїзд', perks_other: 'Фрукти щочетверга', min_term: 'від 1 місяця', visa: 'Робоча віза D або біометрія', language: 'Не потрібна',
      duties: ['Робота зі сканером', 'Маркування та пакування'], reqs: ['Вік 18–55 років'], extra: 'Їдальня на території',
    },
    ru: {
      title: 'Склад HERMES', city: 'Конин-Жаганьски', region: 'Любушское воеводство', near: '', living: '', bonus: '', schedule: '8 ч, 5–6 дней', shifts: '',
      housing_note: '', transport: 'Бесплатный доезд', perks_other: '', min_term: '', visa: '', language: '', duties: ['Работа со сканером'], reqs: [], extra: '',
    },
    ...over,
  };
}
