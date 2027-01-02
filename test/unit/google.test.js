import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { GET, POST, SCOPE } from '../../api/google.js';

const real = globalThis.fetch;
beforeEach(() => Object.assign(process.env, { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'top-secret' }));
afterEach(() => {
  globalThis.fetch = real;
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
});
const good = { code: 'abc', verifier: 'v'.repeat(43) };
const req = (body, origin = 'https://app.test') =>
  new Request('https://app.test/api/google', {
    method: 'POST',
    headers: { host: 'app.test', ...(origin ? { origin } : {}) },
    body: JSON.stringify(body),
  });

test('ไม่บอก secret และปิดตัวเองเมื่อยังไม่ได้ตั้งค่า', async () => {
  assert.equal(await (await GET()).text(), '{"id":"cid"}');
  delete process.env.GOOGLE_CLIENT_SECRET;
  assert.deepEqual(await (await GET()).json(), { id: null });
  assert.equal((await POST(req(good))).status, 404);
});

test('รับเฉพาะคำขอจากหน้าเว็บเราเอง และตรวจสิทธิ์ที่ได้', async () => {
  let sent;
  const answer = (body, status = 200) =>
    (globalThis.fetch = async (url, o) => ((sent = [url, o.body]), new Response(JSON.stringify(body), { status })));
  answer({ access_token: 'tok', scope: SCOPE, refresh_token: 'r' });
  for (const o of ['https://evil.test', '', 'null']) assert.equal((await POST(req(good, o))).status, 403, o);
  for (const b of [{}, { code: 'a' }, { ...good, verifier: 'short' }]) assert.equal((await POST(req(b))).status, 400);
  assert.equal(sent, undefined);
  assert.equal(await (await POST(req(good))).text(), '{"token":"tok"}');
  assert.equal(sent[0], 'https://oauth2.googleapis.com/token');
  assert.equal(sent[1].get('redirect_uri'), 'https://app.test/');
  answer({ access_token: 'tok', scope: 'openid' });
  assert.equal((await POST(req(good))).status, 403);
  answer({ error: 'invalid_grant' }, 400);
  assert.equal((await POST(req(good))).status, 502);
});
