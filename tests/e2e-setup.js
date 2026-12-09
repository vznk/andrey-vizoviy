// Перед браузерними тестами: вхід тестового адміна й вакансії в локальній базі.
// Активні: «Склад HERMES» і «Оператор навантажувача»; прихована: «Прихована вакансія».
const { request } = require('@playwright/test');

const BASE = 'http://localhost:8790';
module.exports = async () => {
  const { sampleInput } = await import('./unit/fixtures.mjs');
  const api = await request.newContext({ baseURL: BASE, extraHTTPHeaders: { Origin: BASE } });
  const r = await api.post('/api/admin/login/dev', { data: { token: 'e2e' } });
  if (!r.ok()) throw new Error('e2e login failed: ' + r.status());
  const second = sampleInput();
  second.uk = { ...second.uk, title: 'Оператор навантажувача', city: 'Згожелець' };
  second.ru = { ...second.ru, title: 'Оператор погрузчика', city: 'Згожелец' };
  second.common = { ...second.common, housing_free: false, housing_price: 450, rates: [{ amount: 32, uk: '', ru: '' }] };
  const hidden = sampleInput({ status: 'hidden' });
  hidden.uk = { ...hidden.uk, title: 'Прихована вакансія' };
  for (const v of [sampleInput(), second, hidden]) {
    const res = await api.post('/api/admin/vacancies', { data: v });
    if (res.status() !== 201) throw new Error('seed failed: ' + res.status() + ' ' + (await res.text()));
  }
  await api.dispose();
};
