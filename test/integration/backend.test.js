// แอป -> เข้ารหัส -> API จริง -> ฐานข้อมูลจำลองที่มี RLS ครบทั้งเส้น
import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as push from '../../api/push.js';
import * as vault from '../../api/vault.js';
import { I, setOwn, setPlan, setUsed } from '../../js/catalog.js';
import { newCode, openKeys } from '../../js/crypto.js';
import { proteinDay } from '../../js/intake.js';
import { clean, pick } from '../../js/state.js';
import { createSync } from '../../js/sync.js';
import { supabase } from './supabase.js';

const T = '2027-01-02',
  real = globalThis.fetch;
let db;
beforeEach(() => {
  db = supabase();
  globalThis.fetch = db.fetch;
});
afterEach(() => (globalThis.fetch = real));

const http = (handlers) => (url, o) =>
  handlers[o.method](
    new Request(`https://app.test${url}`, {
      method: o.method,
      headers: { ...o.headers, host: 'app.test', origin: 'https://app.test' },
      body: o.body,
    }),
  );
const full = () =>
  clean({
    start: '2026-12-30',
    name: 'ชื่อลับ',
    kg: 60,
    cm: 172,
    stock: { p: { n: 40, at: 5, d: '2027-01-01', e: false } },
    log: [{ d: '2027-01-01', q: { p: 1 } }],
    use: ['p', 'dx', 'k', 'xtuna'],
    own: { xtuna: { n: 'ทูน่าลับ', u: 1, unit: 'กระป๋อง', w: [], box: 4, f: 1, pro: 20, nu: { kc: 200 } } },
    meds: { rabc: { n: 'ยาลับ', d: '1 เม็ด', w: ['m'], r: 'a', g: 2, s: T, o: 1 } },
    plan: { k: { w: ['a'], q: 2, s: T } },
    menu: { m: [{ n: 'ไข่ลับ', q: 2, u: 'ฟอง', p: 6, c: 80 }] },
    days: {
      [T]: {
        t: { mp: 11, ak: 12 },
        c: ['mp', 'mdx', 'ndx', 'ep', 'ak'],
        mc: ['rabc:m'],
        r: { 'rabc:m': 13 },
        f: { m: [2, 14] },
        fm: { m: [{ n: 'โจ๊กลับ', q: 1, u: 'ถ้วย', p: 9 }] },
        x: { e1: { i: 'xtuna', n: 1, s: 'n', t: 15 }, e2: { o: 'กาแฟลับ', p: 0, s: 'm', t: 16 } },
        lift: true,
        cof: 17,
        feel: 4,
      },
    },
  });
const empty = () => clean({ start: T, days: {}, stock: {}, log: [] });
function device(state) {
  const d = { state, status: '', mem: null };
  d.sync = createSync(
    { url: '/api/vault' },
    { load: () => d.mem, store: (v) => (d.mem = structuredClone(v)) },
    { get: () => clean(d.state), set: (v) => (d.state = v) },
    (x) => (d.status = x),
    http(vault),
  );
  return d;
}

test('ข้อมูลทุกชนิดไปถึงอีกเครื่องครบ ไม่มีช่องไหนหล่น', async () => {
  const a = device(full()),
    b = device(empty());
  await a.sync.create();
  assert.equal(a.status, 'ok');
  assert.equal(await b.sync.join(a.sync.code), true);
  const want = full();
  for (const k of ['name', 'kg', 'cm', 'own', 'meds', 'plan', 'menu', 'use']) assert.deepEqual(b.state[k], want[k], k);
  assert.deepEqual(b.state.days[T], want.days[T]);
});
test('ฐานข้อมูลเห็นแต่ข้อมูลที่เข้ารหัส', async () => {
  const a = device(full());
  await a.sync.create();
  const all = db.bodies.join('\n') + JSON.stringify([...db.tables.encrypted_user_data]);
  for (const w of ['ลับ', 'xtuna', '"days"', a.sync.code]) assert.ok(!all.includes(w), w);
});
test('แก้คนละเรื่องพร้อมกันสองเครื่อง ได้ครบทั้งคู่', async () => {
  const a = device(full()),
    b = device(empty());
  await a.sync.create();
  await b.sync.join(a.sync.code);
  a.state.days[T].fm.e = [{ n: 'สเต๊ก', q: 1, u: 'ชิ้น', p: 30 }];
  a.state.days[T].t.mdx = 21;
  b.state.plan = { ...b.state.plan, dx: { w: ['l'], q: 1 } };
  b.state.days[T].x.e9 = { o: 'กล้วย', p: 1, s: 'n', t: 22 };
  for (const d of [a, b, a]) await d.sync.now();
  assert.deepEqual(a.state, b.state);
  const d = a.state.days[T];
  assert.ok(d.fm.e && d.t.mdx && d.x.e9 && a.state.plan.dx && a.state.plan.k);
});
test('ยอดโปรตีนคิดจากข้อมูลที่รับมา ได้เท่ากับเครื่องต้นทาง', async () => {
  const a = device(full()),
    b = device(empty());
  await a.sync.create();
  await b.sync.join(a.sync.code);
  const got = (s) => {
    setOwn(s.own);
    setUsed(s.use);
    setPlan(s.plan, T);
    const d = s.days[T];
    return proteinDay({ d, core: d.c, meals: { m: 9, n: 29, x: 14, e: 16 }, hour: 14, kg: s.kg, rate: 1.4 }).got;
  };
  assert.equal(got(b.state), got(a.state));
  assert.equal(got(a.state), 17.5 + 17 + 9 + 20);
  assert.ok(I.xtuna);
});
test('คนอื่นอ่าน เขียนทับ หรือลบไม่ได้', async () => {
  const a = device(full());
  await a.sync.create();
  const row = JSON.stringify([...db.tables.encrypted_user_data]),
    { token } = await openKeys(await newCode()),
    call = (method, body) =>
      http(vault)('/api/vault', { method, headers: { 'x-vault-token': token }, body: body && JSON.stringify(body) });
  assert.deepEqual(await (await call('GET')).json(), { version: 0 });
  assert.equal((await call('PUT', { version: 2, data: 'v1.aaaa' })).status, 409);
  await call('DELETE');
  assert.equal(JSON.stringify([...db.tables.encrypted_user_data]), row);
});
test('ฐานข้อมูลล่ม: ข้อมูลในเครื่องไม่หาย แล้วส่งใหม่ได้', async () => {
  const a = device(full()),
    log = console.error;
  console.error = () => {};
  db.down = true;
  await a.sync.create();
  console.error = log;
  assert.equal(a.status, 'error');
  assert.deepEqual(a.state, full());
  db.down = false;
  await a.sync.now();
  assert.equal(a.status, 'ok');
  assert.equal(db.tables.encrypted_user_data.size, 1);
});
test('ข้อมูลที่เครื่องนี้เปิดไม่ได้ (เช่น มาจากแอปที่ใหม่กว่า) ต้องไม่ถูกเขียนทับ', async () => {
  const a = device(full());
  await a.sync.create();
  const [id, row] = [...db.tables.encrypted_user_data][0];
  db.tables.encrypted_user_data.set(id, { ...row, version: row.version + 1, data: 'v1.' + 'A'.repeat(80) });
  const was = JSON.stringify(db.tables.encrypted_user_data.get(id));
  a.state.days[T].t.ndx = 30;
  await a.sync.now();
  assert.equal(a.status, 'unreadable');
  assert.equal(JSON.stringify(db.tables.encrypted_user_data.get(id)), was);
  assert.equal(a.state.days[T].t.ndx, 30);
});
test('ลบข้อมูลบนเซิร์ฟเวอร์ ลบจริง', async () => {
  const a = device(full());
  await a.sync.create();
  await a.sync.erase();
  assert.equal(db.tables.encrypted_user_data.size, 0);
});
test('ตั้งเวลาเตือน: ส่งไปแค่ปลายทางกับเวลา แทนของเดิม และลบได้', async () => {
  const { token } = await openKeys(await newCode()),
    call = (method, body) =>
      http(push)('/api/push', { method, headers: { 'x-vault-token': token }, body: body && JSON.stringify(body) }),
    endpoint = 'https://web.push.apple.com/x',
    t = Date.now() + 36e5;
  assert.equal((await call('PUT', { endpoint, times: [t + 5, t] })).status, 200);
  assert.equal((await call('PUT', { endpoint, times: [t] })).status, 200);
  const [row] = [...db.tables.reminders.values()];
  assert.deepEqual(Object.keys(row).sort(), ['endpoint', 'id', 'times']);
  assert.deepEqual(row.times, [new Date(t).toISOString()]);
  await call('DELETE');
  assert.equal(db.tables.reminders.size, 0);
});
test('ช่องที่ส่งขึ้น sync ครบทุกช่องที่แอปเก็บ', () => {
  assert.deepEqual(
    pick({ ...full(), goal: 'grow', okf: 1, oky: T }),
    clean({ ...full(), goal: 'grow', okf: 1, oky: T }),
  );
});
