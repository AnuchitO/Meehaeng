// แลกรหัสจากหน้าเข้าสู่ระบบ Google เป็นสิทธิ์ชั่วคราว ให้เบราว์เซอร์คุยกับ Drive ของผู้ใช้เอง
// ต้องผ่านตรงนี้เพราะ Google บังคับใช้ client secret ไม่เก็บและไม่ log สิทธิ์ของใคร
//   GET   { id }  client id หรือ null ถ้ายังไม่ได้ตั้งค่า
//   POST  { code, verifier } -> { token }
import { reply } from './_db.js';

const env = () => [process.env.GOOGLE_CLIENT_ID || '', process.env.GOOGLE_CLIENT_SECRET || ''];
export const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

export function GET() {
  const [id, secret] = env();
  return reply(200, { id: id && secret ? id : null });
}

export async function POST(req) {
  const [id, secret] = env();
  if (!id || !secret) return reply(404, { error: 'off' });
  const origin = req.headers.get('origin') || '';
  if (!/^https?:\/\/[^/]+$/.test(origin) || new URL(origin).host !== req.headers.get('host'))
    return reply(403, { error: 'origin' });
  let body;
  try {
    const text = await req.text();
    body = text.length < 3000 ? JSON.parse(text) : null;
  } catch {}
  const { code, verifier } = body || {};
  if (typeof code !== 'string' || !code || typeof verifier !== 'string' || !/^[\w.~-]{43,128}$/.test(verifier))
    return reply(400, { error: 'body' });
  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        code_verifier: verifier,
        client_id: id,
        client_secret: secret,
        redirect_uri: `${origin}/`,
      }),
      signal: AbortSignal.timeout(9000),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || typeof out.access_token !== 'string') {
      console.error('google', res.status, String(out.error || '').slice(0, 40));
      return reply(502, { error: 'google' });
    }
    // ผู้ใช้เลือกไม่ติ๊กสิทธิ์ได้
    if (
      !String(out.scope || '')
        .split(' ')
        .includes(SCOPE)
    )
      return reply(403, { error: 'scope' });
    return reply(200, { token: out.access_token });
  } catch (e) {
    console.error('google', e.name);
    return reply(502, { error: 'google' });
  }
}
