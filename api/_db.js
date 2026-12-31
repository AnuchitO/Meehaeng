// ส่วนที่ทุก API ใช้ร่วมกัน: ตรวจคำขอ และคุยกับ Supabase (ชื่อขึ้นต้นด้วย _ จึงไม่เป็น URL ของ API)
import { createHash } from 'node:crypto';

// สองค่านี้เปิดเผยได้ สิทธิ์จริงคุมด้วย RLS ในฐานข้อมูล ตั้ง env ทับได้ถ้าใช้โปรเจกต์อื่น
const DB = process.env.SUPABASE_URL || 'https://tqhrffudkzgsekutvfpe.supabase.co';
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_-_4ehWDlDLWPrtSkFkEJvA_ZHzMocQw';

export const reply = (status, body, cache = 'no-store') =>
  Response.json(body, { status, headers: { 'cache-control': cache } });

const hostOf = (url) => {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
};

// คืน { bad } ถ้าคำขอไม่ถูกต้อง ไม่อย่างนั้นคืน token กับ id ของแถวที่ token นี้เปิดได้
export function check(req) {
  const origin = req.headers.get('origin');
  if (origin && hostOf(origin) !== req.headers.get('host')) return { bad: reply(403, { error: 'origin' }) };
  const token = req.headers.get('x-vault-token') || '';
  if (!/^[0-9a-f]{64}$/.test(token)) return { bad: reply(401, { error: 'token' }) };
  return { token, id: createHash('sha256').update(token).digest('hex') };
}

export async function db(token, method, path, body, prefer = 'return=representation') {
  const res = await fetch(`${DB}/rest/v1/${path}`, {
    method,
    headers: { apikey: KEY, 'x-vault-token': token, 'content-type': 'application/json', prefer },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(9000),
  });
  if (res.status === 409) return [];
  if (!res.ok) throw new Error(`database ${res.status}`);
  return res.json();
}
