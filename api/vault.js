// Backend บน Vercel: หน้าเว็บคุยกับ /api/vault แล้วไฟล์นี้คุยกับ Supabase
// ข้อมูลที่ผ่านตรงนี้ถูกเข้ารหัสมาจากเครื่องผู้ใช้แล้ว เซิร์ฟเวอร์อ่านไม่ได้และไม่ควร log
//   GET     อ่าน         -> { version, data } หรือ { version: 0 } ถ้ายังไม่มี
//   PUT     { version, data } version ต้องเป็นของเดิม + 1 ไม่ตรงได้ 409
//   DELETE  ลบ
import { check, db, reply } from './_db.js';

const MAX = 1_500_000;

async function handle(req) {
  const { bad, token, id } = check(req);
  if (bad) return bad;
  try {
    if (req.method === 'GET') {
      const [row] = await db(token, 'GET', `encrypted_user_data?id=eq.${id}&select=version,data`);
      return reply(200, row || { version: 0 });
    }
    if (req.method === 'DELETE') {
      await db(token, 'DELETE', `encrypted_user_data?id=eq.${id}&select=version`);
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
        ? await db(token, 'POST', 'encrypted_user_data?select=version', { id, version, data })
        : await db(token, 'PATCH', `encrypted_user_data?id=eq.${id}&version=eq.${version - 1}&select=version`, { version, data });
    return rows.length ? reply(200, { version }) : reply(409, { error: 'conflict' });
  } catch (e) {
    console.error('vault', req.method, e.message);
    return reply(502, { error: 'database' });
  }
}

export { handle as GET, handle as PUT, handle as DELETE };
