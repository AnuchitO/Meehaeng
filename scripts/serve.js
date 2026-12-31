// เซิร์ฟเวอร์เล็ก ๆ สำหรับเปิดแอปในเครื่องตอนพัฒนา: npm start
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as google from '../api/google.js';
import * as push from '../api/push.js';
import * as vault from '../api/vault.js';

const API = { '/api/vault': vault, '/api/push': push, '/api/google': google };

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = +process.env.PORT || 4173;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

// ใช้ header ชุดเดียวกับที่ Vercel ส่งจริง
const HEADERS = Object.fromEntries(
  JSON.parse(await readFile(join(ROOT, 'vercel.json'), 'utf8')).headers[0].headers.map((h) => [h.key, h.value]),
);

async function api(handlers, req, res) {
  const run = handlers[req.method];
  if (!run) return res.writeHead(405).end();
  const parts = [];
  for await (const c of req) parts.push(c);
  const out = await run(
    new Request(`http://${req.headers.host}${req.url}`, {
      method: req.method,
      headers: req.headers,
      body: parts.length ? Buffer.concat(parts) : undefined,
    }),
  );
  res.writeHead(out.status, Object.fromEntries(out.headers)).end(await out.text());
}

createServer(async (req, res) => {
  const handlers = API[req.url.split('?')[0]];
  if (handlers) return api(handlers, req, res);
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = normalize(join(ROOT, path.endsWith('/') ? `${path}index.html` : path));
    if (
      !file.startsWith(ROOT) ||
      file
        .slice(ROOT.length)
        .split(sep)
        .some((p) => p.startsWith('.'))
    )
      throw new Error('blocked');
    const body = await readFile(file);
    res.writeHead(200, {
      ...HEADERS,
      'content-type': TYPES[extname(file)] || 'application/octet-stream',
      'content-length': body.length,
      'cache-control': 'no-cache',
    });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));
