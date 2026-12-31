// ตั้งเวลาแจ้งเตือน เซิร์ฟเวอร์รู้แค่ปลายทางของเบราว์เซอร์กับเวลาที่ต้องส่ง ไม่รู้ชื่อยาหรือข้อความ
//   GET     กุญแจสาธารณะ      -> { key } หรือ { key: null } ถ้ายังไม่ได้ตั้งค่าฐานข้อมูล
//   PUT     { endpoint, times } แทนที่ตารางเวลาเดิมทั้งหมด (times เป็น ms)
//   DELETE  เลิกแจ้งเตือน
import { check, db, reply } from './_db.js';

const ENDPOINT =
  /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)\/\S+$/;
const AHEAD = 15 * 864e5;

async function key() {
  try {
    const k = await db('', 'GET', 'rpc/push_public_key');
    return typeof k === 'string' ? reply(200, { key: k }, 'public, max-age=300') : reply(200, { key: null });
  } catch (e) {
    console.error('push key', e.message);
    return reply(200, { key: null });
  }
}

async function handle(req) {
  const { bad, token, id } = check(req);
  if (bad) return bad;
  try {
    if (req.method === 'DELETE') {
      await db(token, 'DELETE', `reminders?id=eq.${id}&select=id`);
      return reply(200, { ok: true });
    }
    const text = await req.text();
    if (text.length > 4000) return reply(413, { error: 'size' });
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return reply(400, { error: 'json' });
    }
    const { endpoint, times } = body || {},
      now = Date.now();
    if (
      typeof endpoint !== 'string' ||
      endpoint.length > 1000 ||
      !ENDPOINT.test(endpoint) ||
      !Array.isArray(times) ||
      times.length > 60 ||
      !times.every((t) => Number.isInteger(t) && t > now - 6e5 && t < now + AHEAD)
    )
      return reply(400, { error: 'body' });
    const row = { id, endpoint, times: [...times].sort((a, b) => a - b).map((t) => new Date(t).toISOString()) };
    await db(
      token,
      'POST',
      'reminders?on_conflict=id&select=id',
      row,
      'return=representation,resolution=merge-duplicates',
    );
    return reply(200, { ok: true });
  } catch (e) {
    console.error('push', req.method, e.message);
    return reply(502, { error: 'database' });
  }
}

export { key as GET, handle as PUT, handle as DELETE };
