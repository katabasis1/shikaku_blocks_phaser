// Статический сервер собранной игры для промо-съёмки: bun tools/promo/serve.mjs <папка dist> [порт]
import path from 'node:path';
const DIR = path.resolve(process.argv[2] || 'dist_promo');
const PORT = Number(process.argv[3] || 8765);
Bun.serve({ port: PORT, hostname: '127.0.0.1', async fetch(req) {
  let p = decodeURIComponent(new URL(req.url).pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = Bun.file(path.join(DIR, path.normalize(p)));
  return (await f.exists()) ? new Response(f) : new Response('not found', { status: 404 });
} });
console.log('serve', DIR, PORT);
