// Backend บน Vercel: หน้าเว็บคุยกับ /api/vault แล้วไฟล์นี้คุยกับ Supabase
// ข้อมูลที่ผ่านตรงนี้ถูกเข้ารหัสมาจากเครื่องผู้ใช้แล้ว เซิร์ฟเวอร์อ่านไม่ได้และไม่ควร log
//   GET     อ่าน         -> { version, data } หรือ { version: 0 } ถ้ายังไม่มี
//   PUT     { version, data } version ต้องเป็นของเดิม + 1 ไม่ตรงได้ 409
//   DELETE  ลบ
import { createHash } from 'node:crypto';

// สองค่านี้เปิดเผยได้ สิทธิ์จริงคุมด้วย RLS ในฐานข้อมูล ตั้ง env ทับได้ถ้าใช้โปรเจกต์อื่น
const DB = process.env.SUPABASE_URL || 'https://tqhrffudkzgsekutvfpe.supabase.co';
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_-_4ehWDlDLWPrtSkFkEJvA_ZHzMocQw';
const MAX = 1_500_000;

const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

const hostOf = (url) => {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
};

async function db(token, method, query, body) {
  const res = await fetch(`${DB}/rest/v1/vaults${query}`, {
    method,
    headers: {
      apikey: KEY,
      'x-vault-token': token,
      'content-type': 'application/json',
      prefer: 'return=representation',
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(9000),
  });
  if (res.status === 409) return [];
  if (!res.ok) throw new Error(`database ${res.status}`);
  return res.json();
}

async function handle(req) {
  const origin = req.headers.get('origin');
  if (origin && hostOf(origin) !== req.headers.get('host')) return reply(403, { error: 'origin' });
  const token = req.headers.get('x-vault-token') || '';
  if (!/^[0-9a-f]{64}$/.test(token)) return reply(401, { error: 'token' });
  const id = createHash('sha256').update(token).digest('hex');
  try {
    if (req.method === 'GET') {
      const [row] = await db(token, 'GET', `?id=eq.${id}&select=version,data`);
      return reply(200, row || { version: 0 });
    }
    if (req.method === 'DELETE') {
      await db(token, 'DELETE', `?id=eq.${id}&select=version`);
      return reply(200, { version: 0 });
    }
    const text = await req.text();
    if (text.length > MAX + 100) return reply(413, { error: 'size' });
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return reply(400, { error: 'json' });
    }
    const { version, data } = body || {};
    if (!Number.isInteger(version) || version < 1 || typeof data !== 'string' || !/^v1\.[A-Za-z0-9+/=]+$/.test(data))
      return reply(400, { error: 'body' });
    if (data.length > MAX) return reply(413, { error: 'size' });
    const rows =
      version === 1
        ? await db(token, 'POST', '?select=version', { id, version, data })
        : await db(token, 'PATCH', `?id=eq.${id}&version=eq.${version - 1}&select=version`, { version, data });
    return rows.length ? reply(200, { version }) : reply(409, { error: 'conflict' });
  } catch (e) {
    console.error('vault', req.method, e.message);
    return reply(502, { error: 'database' });
  }
}

export { handle as GET, handle as PUT, handle as DELETE };
