import test from 'node:test';
import assert from 'node:assert/strict';
import { clean, merge, same } from '../../js/state.js';

const mk = (o = {}) => clean({ start: '2026-12-31', days: {}, stock: {}, log: [], ...o });
const day = (t, more = {}) => ({ t, lift: false, cof: 0, ...more });
const D = '2026-12-31';

test('สองเครื่องจดคนละอย่าง ได้ครบทั้งคู่', () => {
  const b = mk({ days: { [D]: day({ mp: 1 }) } });
  const l = mk({ days: { [D]: day({ mp: 1, mc: 2 }) } });
  const r = mk({ days: { [D]: day({ mp: 1, mb: 3 }), '2026-12-30': day({ mo: 1 }) } });
  const m = merge(b, l, r);
  assert.deepEqual(m.days[D].t, { mp: 1, mc: 2, mb: 3 });
  assert.ok(m.days['2026-12-30']);
});

test('ลบที่เครื่องหนึ่ง ไม่โผล่กลับมา', () => {
  const b = mk({ days: { [D]: day({ mp: 1, mc: 1 }) } });
  const l = mk({ days: { [D]: day({ mp: 1 }) } });
  assert.deepEqual(merge(b, l, b).days[D].t, { mp: 1 });
  assert.deepEqual(merge(b, b, l).days[D].t, { mp: 1 });
});

test('เติมของพร้อมกันสองเครื่อง นับทั้งคู่', () => {
  const q = (n) => mk({ stock: { c: { n, at: 0, d: D, e: false } } });
  assert.equal(merge(q(60), q(120), q(180)).stock.c.n, 240);
});

test('ประวัติของเข้าไม่ซ้ำและไม่หาย', () => {
  const x = { d: '2026-12-01', q: { c: 1 } };
  const y = { d: '2026-12-02', q: { b: 1 } };
  const z = { d: '2026-12-03', q: { o: 1 } };
  assert.deepEqual(merge(mk({ log: [x] }), mk({ log: [x, z] }), mk({ log: [x, y] })).log, [x, y, z]);
  assert.deepEqual(merge(null, mk({ log: [x] }), mk({ log: [x, y] })).log, [x, y]);
});

test('เชื่อมเครื่องใหม่ ใช้ข้อมูลส่วนตัวเดิมและวันเริ่มเดิม', () => {
  const m = merge(null, mk({ kg: 60, name: 'ใหม่' }), mk({ start: '2026-12-01', kg: 63, name: 'เดิม', use: ['c'] }));
  assert.deepEqual([m.start, m.kg, m.name, m.use], ['2026-12-01', 63, 'เดิม', ['c']]);
});

test('รวมแล้วรวมซ้ำได้ผลเดิม', () => {
  const b = mk({ days: { [D]: day({ mp: 1 }) }, use: ['p', 'c'] });
  const l = mk({ days: { [D]: day({ mc: 2 }, { feel: 3 }) }, use: ['p', 'c', 'q'] });
  const r = mk({ days: { [D]: day({ mp: 1, mb: 2 }) }, use: ['c'] });
  const m = merge(b, l, r);
  assert.deepEqual(m.use, ['c', 'q']);
  assert.ok(same(merge(r, m, r), m));
  assert.ok(same(merge(m, m, m), m));
});

test('ไม่รับข้อมูลที่แปลกปลอม', () => {
  assert.equal(clean({ start: 'x', days: {} }), null);
  assert.equal(clean(null), null);
  const c = mk({
    days: { [D]: day({ '<img>': 1, mp: 5 }, { c: ['m<b>'], feel: 99 }) },
    stock: { '<i>': { n: 1 } },
    use: ['c', 'zz'],
    kg: 9999,
  });
  assert.deepEqual(c.days[D], { t: { mp: 5 }, lift: false, cof: 0 });
  assert.deepEqual([c.stock, c.use, c.kg], [{}, ['c'], undefined]);
});

test('ย้ายวันเริ่มให้ช้าลงได้ และเชื่อมเครื่องใหม่ใช้วันที่เก่ากว่า', () => {
  const b = mk({ start: '2026-12-20' });
  assert.equal(merge(b, mk({ start: '2027-01-01' }), b).start, '2027-01-01');
  assert.equal(merge(null, mk({ start: '2027-01-01' }), b).start, '2026-12-20');
});

test('ยา: รวมจากสองเครื่อง ตรวจค่า และการลบไม่โผล่กลับ', () => {
  const m = (n, o = {}) => ({ n, d: '1 เม็ด', w: ['m'], r: 'b', g: 4, s: D, o: 0, ...o });
  const b = mk({ meds: { ra: m('A') } });
  const out = merge(b, mk({ meds: { ra: m('A'), rb: m('B') } }), mk({ meds: {} }));
  assert.deepEqual(Object.keys(out.meds), ['rb']);
  const c = mk({ meds: { ra: m('A', { g: 3, r: 'zz', w: ['m', 'q'] }), 'x<': m('X'), rc: m('  ') } }).meds;
  assert.deepEqual(c, { ra: { n: 'A', d: '1 เม็ด', w: ['m'], r: 'a', s: D, o: 0 } });
  const day2 = (r) => mk({ days: { [D]: { t: {}, r, mc: ['ra:m', 'ra:e'] } } });
  assert.deepEqual(merge(day2({}), day2({ 'ra:m': 5 }), day2({ 'ra:e': 9 })).days[D].r, { 'ra:m': 5, 'ra:e': 9 });
});

test('ยกเลิกรายการแรกของวัน ขณะที่อีกเครื่องจดเพิ่ม ต้องหายเฉพาะที่ยกเลิก', () => {
  const b = mk({ days: { [D]: day({ mc: 1 }) } });
  const other = mk({ days: { [D]: day({ mc: 1, mb: 2 }) } });
  assert.deepEqual(merge(b, mk(), other).days[D].t, { mb: 2 });
  assert.deepEqual(merge(b, other, mk()).days[D].t, { mb: 2 });
  assert.equal(merge(b, mk(), b).days[D], undefined);
});

test('รายการกินเพิ่ม: ตรวจก่อนเก็บ และสองเครื่องรวมกันได้ครบ', () => {
  const x = (o) => mk({ days: { [D]: { ...day({}), x: o } } });
  const k = { i: 'k', n: 2, s: 'm', t: 5 };
  const o = x({
    e1: k,
    e2: { o: '<b>ทูน่า</b>', p: 25.4, s: 'n', t: 6 },
    e3: { i: 'nope', n: 1, s: 'm', t: 1 },
    e4: { i: 'k', n: 0, s: 'm', t: 1 },
    e5: { i: 'k', n: 1, s: 'z', t: 1 },
    bad: k,
  });
  assert.deepEqual(Object.keys(o.days[D].x), ['e1', 'e2']);
  assert.equal(o.days[D].x.e2.p, 25);
  assert.equal(x({ e1: { i: 'p', n: 1.5, s: 'm', t: 1 } }).days[D].x.e1.n, 1.5);
  assert.equal(x({ e1: { i: 'p', n: 0.25, s: 'm', t: 1 } }).days[D].x.e1.n, 0.25);
  for (const n of [-1, 6000, 'x']) assert.equal(x({ e1: { i: 'p', n, s: 'm', t: 1 } }).days[D].x, undefined);
  assert.doesNotMatch(o.days[D].x.e2.o, /[<>]/);
  const a = x({ e1: k, ea: { ...k, t: 7 } }),
    b = x({ e1: k, eb: { ...k, t: 8 } });
  assert.deepEqual(Object.keys(merge(x({ e1: k }), a, b).days[D].x).sort(), ['e1', 'ea', 'eb']);
  assert.deepEqual(Object.keys(merge(a, x({ e1: k }), a).days[D].x), ['e1']);
  assert.equal(merge(x({ e1: k }), mk({ days: { [D]: day({}) } }), x({ e1: k })).days[D].x, undefined);
});
