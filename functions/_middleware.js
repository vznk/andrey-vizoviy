// Службові файли репозиторію не віддаємо (на Cloudflare Pages `_redirects` з кодом 404 не працює).
const BLOCK = [/^\/tools\//, /^\/tests\//, /^\/functions\//, /^\/node_modules\//, /^\/package(-lock)?\.json$/, /^\/[\w.-]+\.config\.(js|mjs|cjs)$/, /^\/[\w-]+\.md$/i];

export async function onRequest({ request, next }) {
  const path = new URL(request.url).pathname;
  if (BLOCK.some((re) => re.test(path))) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  return next();
}
