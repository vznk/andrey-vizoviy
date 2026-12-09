// Автотести сайту. Запуск: npm test. Сайт піднімається локально через wrangler (статика + функції + база D1 + KV),
// перед тестами в базу додаються вакансії (tests/e2e-setup.js).
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests',
  testIgnore: ['unit/**'],
  globalSetup: require.resolve('./tests/e2e-setup.js'),
  timeout: 60_000,
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:8790',
    channel: 'chrome',
    locale: 'uk-UA',
  },
  webServer: {
    command: 'rm -rf .wrangler/e2e && npx wrangler pages dev . --port 8790 --ip 127.0.0.1 --d1 DB --kv PHOTOS --persist-to .wrangler/e2e --binding ADMIN_TG_IDS=111 --binding TG_BOT_TOKEN=test --binding E2E_LOGIN_TOKEN=e2e --compatibility-date=2026-12-01 --show-interactive-dev-session=false',
    url: 'http://localhost:8790/',
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
