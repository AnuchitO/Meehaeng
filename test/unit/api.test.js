import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { DELETE, GET, PUT } from '../../api/vault.js';

const real = globalThis.fetch;
afterEach(() => (globalThis.fetch = real));
const T = 'a'.repeat(64);
const req = (method, { token = T, body, origin } = {}) =>
  new Request('https://app.test/api/vault', {
    method,
    headers: { host: 'app.test', 'x-vault-token': token, ...(origin ? { origin } : {}) },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
const db = (status, rows) => {
  const calls = [];
  globalThis.fetch = async (url, o) => {
    calls.push([o.method, url, o.body]);
    return new Response(JSON.stringify(rows), { status });
  };
  return calls;
};

test('ปฏิเสธคำขอที่ผิดก่อนถึงฐานข้อมูล', async () => {
  const calls = db(200, []);
  assert.equal((await GET(req('GET', { token: 'x' }))).status, 401);
  assert.equal((await GET(req('GET', { origin: 'https://evil.test' }))).status, 403);
  for (const body of [
    '{',
    {},
    { version: 0, data: 'v1.aa' },
    { version: 1, data: '{"kg":60}' },
    { version: 1.5, data: 'v1.aa' },
  ])
    assert.equal((await PUT(req('PUT', { body }))).status, 400);
  assert.equal((await PUT(req('PUT', { body: { version: 1, data: `v1.${'a'.repeat(1500000)}` } }))).status, 413);
  assert.equal(calls.length, 0);
});

test('อ่าน เขียน และลบ', async () => {
  let calls = db(200, []);
  assert.deepEqual(await (await GET(req('GET', { origin: 'https://app.test' }))).json(), { version: 0 });
  calls = db(201, [{ version: 1 }]);
  assert.equal((await PUT(req('PUT', { body: { version: 1, data: 'v1.aa' } }))).status, 200);
  assert.equal(calls[0][0], 'POST');
  calls = db(200, [{ version: 3 }]);
  await PUT(req('PUT', { body: { version: 3, data: 'v1.aa' } }));
  assert.ok(calls[0][0] === 'PATCH' && calls[0][1].includes('version=eq.2'));
  assert.equal((await DELETE(req('DELETE'))).status, 200);
});

test('ชนกันได้ 409 ฐานข้อมูลล่มได้ 502 ไม่ใช่กล่องว่าง', async () => {
  db(200, []);
  assert.equal((await PUT(req('PUT', { body: { version: 3, data: 'v1.aa' } }))).status, 409);
  db(500, {});
  const log = console.error;
  console.error = () => {};
  assert.equal((await GET(req('GET'))).status, 502);
  console.error = log;
});
