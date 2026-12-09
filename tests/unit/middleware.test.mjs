// Критерій 8: службові файли не віддаються, сторінки відкриваються.
import { test, expect } from 'vitest';
import { onRequest } from '../../functions/_middleware.js';

const run = (path) => onRequest({ request: new Request('https://site.test' + path), next: async () => new Response('page', { status: 200 }) });

for (const p of ['/tools/build.py', '/tools/content/pages.py', '/tests/seo.spec.js', '/tests/unit/lead.test.mjs', '/package.json', '/package-lock.json', '/playwright.config.js', '/vitest.config.mjs', '/functions/api/lead.js', '/SPEC.md', '/README.md']) {
  test(`${p} → 404`, async () => expect((await run(p)).status).toBe(404));
}
for (const p of ['/', '/vakansii/', '/ru/blog/', '/css/site.css', '/llms.txt', '/sitemap.xml', '/556ff6ef1a1c064fccd2bdbe19551798.txt', '/api/lead']) {
  test(`${p} відкривається`, async () => expect((await run(p)).status).toBe(200));
}
