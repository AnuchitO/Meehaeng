import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { DELETE, GET, PUT } from '../../api/push.js';

const real = globalThis.fetch;
afterEach(() => (globalThis.fetch = real));
const req = (method, body, token = 'a'.repeat(64)) =>
  new Request('https://app.test/api/push', {
    method,
    headers: { host: 'app.test', 'x-vault-token': token },
    body: body && JSON.stringify(body),
  });
const db = (status, out) => {
  const calls = [];
  globalThis.fetch = async (url, o) => {
    calls.push([o.method, url, o.body && JSON.parse(o.body)]);
    return new Response(JSON.stringify(out), { status });
  };
  return calls;
};
const ok = 'https://web.push.apple.com/abc';
const soon = Date.now() + 36e5;

test('รับเฉพาะปลายทางของบริการแจ้งเตือน และเวลาที่สมเหตุผล', async () => {
  const calls = db(201, [{ id: 'x' }]);
  for (const endpoint of [
    'https://evil.test/x',
    'http://web.push.apple.com/x',
    'https://web.push.apple.com.evil.test/x',
    'https://web.push.apple.com@evil.test/x',
    'https://fcm.googleapis.com:8443/x',
    'https://169.254.169.254/latest',
  ])
    assert.equal((await PUT(req('PUT', { endpoint, times: [soon] }))).status, 400, endpoint);
  for (const times of [null, [1], ['x'], [soon + 30 * 864e5], Array(61).fill(soon)])
    assert.equal((await PUT(req('PUT', { endpoint: ok, times }))).status, 400);
  assert.equal((await PUT(req('PUT', { endpoint: ok, times: [soon] }, 'x'))).status, 401);
  assert.equal(calls.length, 0);
  assert.equal((await PUT(req('PUT', { endpoint: ok, times: [soon + 1000, soon] }))).status, 200);
  assert.deepEqual(Object.keys(calls[0][2]), ['id', 'endpoint', 'times']);
  assert.deepEqual(
    calls[0][2].times,
    [soon, soon + 1000].map((t) => new Date(t).toISOString()),
  );
  assert.equal((await DELETE(req('DELETE'))).status, 200);
});

test('ยังไม่ได้ตั้งค่าฐานข้อมูล แอปต้องไม่พัง', async () => {
  db(404, {});
  assert.deepEqual(await (await GET()).json(), { key: null });
  db(200, 'BKey');
  assert.deepEqual(await (await GET()).json(), { key: 'BKey' });
});
