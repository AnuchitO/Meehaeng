import test from 'node:test';
import assert from 'node:assert/strict';
import { newCode, openKeys, pretty, readCode, seal, unseal } from '../../js/crypto.js';
import { clean, same } from '../../js/state.js';
import { createSync } from '../../js/sync.js';

const D = '2026-12-31';
const base = () => clean({ start: D, days: {}, stock: {}, log: [] });

test('รหัส sync อ่านกลับได้ และจับการพิมพ์ผิด', async () => {
  for (let i = 0; i < 50; i++) {
    const c = await newCode();
    assert.equal(await readCode(pretty(c).toLowerCase()), c);
    assert.equal(await readCode(`https://x.app/#sync=${c}`), c);
    assert.equal(await readCode(c.slice(1)), null);
  }
  assert.equal(await readCode(''), null);
});

test('เข้ารหัสแล้วอ่านไม่ออก รหัสอื่นเปิดไม่ได้ และแก้ไขแล้วรู้', async () => {
  const [a, b] = [await openKeys(await newCode()), await openKeys(await newCode())];
  const text = await seal(a.key, { name: 'secret-name', x: 'ก'.repeat(5000) });
  assert.ok(!text.includes('secret') && !atob(text.slice(3)).includes('secret'));
  assert.equal((await unseal(a.key, text)).name, 'secret-name');
  await assert.rejects(unseal(b.key, text));
  await assert.rejects(unseal(a.key, `${text.slice(0, 60)}${text[60] === 'A' ? 'B' : 'A'}${text.slice(61)}`));
  assert.notEqual(a.token, b.token);
});

// เซิร์ฟเวอร์จำลองที่ทำตามกติกาเดียวกับตารางจริง
function server() {
  const rows = new Map();
  const srv = { rows, down: false, dropReply: false, seen: [] };
  const reply = (status, body) => ({ status, ok: status < 400, json: async () => body });
  srv.http = async (url, o) => {
    if (srv.down) throw new TypeError('network');
    srv.seen.push(o.body || '');
    const id = o.headers['x-vault-token'];
    const now = rows.get(id)?.version || 0;
    if (o.method === 'GET') return reply(200, rows.get(id) || { version: 0 });
    if (o.method === 'DELETE') {
      rows.delete(id);
      return reply(200, { version: 0 });
    }
    const body = JSON.parse(o.body);
    if (body.version !== now + 1) return reply(409, {});
    rows.set(id, body);
    if (srv.dropReply) {
      srv.dropReply = false;
      throw new TypeError('lost');
    }
    return reply(200, { version: body.version });
  };
  return srv;
}
function device(srv, state = base()) {
  const d = { state, status: '', mem: null };
  d.sync = createSync(
    { url: '/api/vault' },
    { load: () => d.mem, store: (v) => (d.mem = structuredClone(v)) },
    {
      get: () => clean(d.state),
      set: (v) => (d.state = v),
    },
    (x) => (d.status = x),
    srv.http,
  );
  d.take = (k, t = 1) => ((d.state.days[D] ??= { t: {}, lift: false, cof: 0 }).t[k] = t);
  return d;
}

test('สองเครื่องจดตอนออฟไลน์แล้วตรงกัน', async () => {
  const srv = server();
  const a = device(srv);
  a.take('mp');
  await a.sync.create();
  const b = device(srv);
  assert.equal(await b.sync.join(a.sync.code), true);
  assert.equal(b.state.days[D].t.mp, 1);
  srv.down = true;
  a.take('mc');
  b.take('mb');
  await Promise.all([a.sync.now(), b.sync.now()]);
  assert.equal(a.status, 'error');
  srv.down = false;
  await Promise.all([a.sync.now(), b.sync.now()]);
  await a.sync.now();
  await b.sync.now();
  assert.deepEqual(a.state.days[D].t, { mp: 1, mc: 1, mb: 1 });
  assert.ok(same(a.state, b.state));
  assert.ok(srv.seen.every((x) => !x.includes('days')));
});

test('คำตอบหายกลางทาง ของที่เติมไม่ถูกนับซ้ำ', async () => {
  const srv = server();
  const a = device(srv);
  a.state.stock.c = { n: 60, at: 0, d: D, e: false };
  await a.sync.create();
  a.state.stock.c.n = 120;
  srv.dropReply = true;
  await a.sync.now();
  assert.equal(a.status, 'error');
  a.state.stock.c.n = 180;
  await a.sync.now();
  assert.equal(a.state.stock.c.n, 180);
  const b = device(srv);
  await b.sync.join(a.sync.code);
  assert.equal(b.state.stock.c.n, 180);
});

test('ลบบนเซิร์ฟเวอร์แล้วอีกเครื่องหยุดเอง ข้อมูลในเครื่องยังอยู่', async () => {
  const srv = server();
  const a = device(srv);
  a.take('mp');
  await a.sync.create();
  const b = device(srv);
  await b.sync.join(a.sync.code);
  await a.sync.erase();
  await b.sync.now();
  assert.equal(srv.rows.size, 0);
  assert.equal(b.status, 'gone');
  assert.equal(b.sync.on, false);
  assert.equal(b.state.days[D].t.mp, 1);
});

test('รหัสที่ไม่มีข้อมูล เชื่อมไม่ได้และไม่แตะของเดิม', async () => {
  const b = device(server());
  b.take('mp');
  assert.equal(await b.sync.join(await newCode()), false);
  assert.equal(b.sync.on, false);
});

test('เปิดให้เองครั้งเดียว และไม่เปิดซ้ำหลังผู้ใช้หยุด', async () => {
  const srv = server();
  const a = device(srv);
  a.take('mp');
  assert.equal(await a.sync.auto(), true);
  assert.equal(srv.rows.size, 1);
  assert.equal(await a.sync.auto(), false);
  a.sync.forget();
  assert.equal(await a.sync.auto(), false);
  assert.equal(a.sync.on, false);
});

test('เปิดเองตอนออฟไลน์ แล้วเก็บให้เมื่อเน็ตกลับมา', async () => {
  const srv = server();
  srv.down = true;
  const a = device(srv);
  a.take('mp');
  await a.sync.auto();
  assert.equal(a.status, 'error');
  srv.down = false;
  await a.sync.now();
  assert.equal(a.status, 'ok');
  assert.equal(srv.rows.size, 1);
});

test('สองเครื่องที่เปิดเองแยกกัน เชื่อมแล้วเหลือกล่องเดียวและข้อมูลครบ', async () => {
  const srv = server();
  const [a, b] = [device(srv), device(srv)];
  a.take('mp');
  b.take('mc');
  await a.sync.auto();
  await b.sync.auto();
  a.sync.markSeen();
  assert.equal(await b.sync.join(a.sync.code), true);
  await a.sync.now();
  assert.equal(srv.rows.size, 1);
  assert.deepEqual(a.state.days[D].t, { mp: 1, mc: 1 });
  assert.ok(same(a.state, b.state));
  assert.ok(a.sync.seen);
});

test('ไม่ลบกล่องเดิมที่เครื่องอื่นอาจใช้อยู่', async () => {
  const srv = server();
  const [a, b] = [device(srv), device(srv)];
  await a.sync.auto();
  await b.sync.auto();
  b.sync.markSeen();
  await b.sync.join(a.sync.code);
  assert.equal(srv.rows.size, 2);
});

test('เปลี่ยนรหัส: ข้อมูลย้ายครบ รหัสเก่าเปิดไม่ได้ เครื่องอื่นหยุดโดยข้อมูลไม่หาย', async () => {
  const srv = server();
  const a = device(srv, clean({ ...base(), name: 'ก' }));
  await a.sync.create();
  const old = a.sync.code;
  const b = device(srv);
  await b.sync.join(old);
  await a.sync.rotate();
  assert.notEqual(a.sync.code, old);
  assert.equal(srv.rows.size, 1);
  await b.sync.now();
  assert.equal(b.status, 'gone');
  assert.equal(b.state.name, 'ก');
  assert.equal(await b.sync.join(old), false);
  assert.equal(await b.sync.join(a.sync.code), true);
  // เน็ตหลุดระหว่างเปลี่ยน ต้องยังใช้รหัสเดิมได้
  const now = a.sync.code;
  srv.down = true;
  await assert.rejects(a.sync.rotate());
  srv.down = false;
  assert.equal(a.sync.code, now);
  await a.sync.now();
  assert.equal(a.status, 'ok');
  // สำเนาใน Drive เปิดได้ด้วยรหัสคู่กัน
  assert.equal((await b.sync.open(now, await a.sync.copy())).name, 'ก');
});
