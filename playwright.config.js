// Автотести сайту. Запуск: npm test (сервер піднімається сам).
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests',
  testIgnore: 'unit/**',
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
    command: 'python3 -m http.server 8790',
    url: 'http://localhost:8790/',
    reuseExistingServer: true,
    stdout: 'ignore',
    stderr: 'ignore',
  },
});
