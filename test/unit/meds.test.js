import test from 'node:test';
import assert from 'node:assert/strict';
import { dosesOn, esc, hhmm, planDay, waitUntil } from '../../js/meds.js';

const D = '2026-12-31';
const med = (o = {}) => ({ n: 'A', d: '1 เม็ด', w: ['m'], r: 'a', g: 0, s: D, o: 0, ...o });
const show = (meds, sup = ['m', 'n', 'e']) => planDay(meds, D, sup).map((x) => `${hhmm(x.t)} ${x.key}`);

test('เรียงตามเวลา ก่อนอาหาร พร้อมอาหาร หลังอาหาร ก่อนนอน', () => {
  assert.deepEqual(show({ ra: med({ r: 'a' }), rb: med({ r: 'b' }), rz: med({ w: ['z'] }) }), [
    '09:00 rb:m',
    '09:30 m',
    '10:00 ra:m',
    '13:30 n',
    '19:00 e',
    '22:00 rz:z',
  ]);
});

test('เวลาเดียวกัน ยามาก่อนอาหารเสริม และตามลำดับที่ผู้ใช้จัด', () => {
  assert.deepEqual(show({ ra: med({ r: 'w', o: 2 }), rb: med({ r: 'w', o: 1 }) }, ['m']), [
    '09:30 rb:m',
    '09:30 ra:m',
    '09:30 m',
  ]);
});

test('เว้น 4 ชม. เลื่อนอาหารเสริมให้เอง', () => {
  const p = planDay({ ra: med({ r: 'b', g: 4 }) }, D, ['m', 'n', 'e']);
  assert.deepEqual(
    p.map((x) => `${hhmm(x.t)} ${x.key}`),
    ['09:00 ra:m', '13:00 m', '13:30 n', '19:00 e'],
  );
  assert.ok(p[1].moved && !p[1].clash);
});

test('ทุกแผนที่จัดได้ เว้นพอจริง และถ้าจัดไม่ได้ต้องบอก', () => {
  for (const g of [2, 4, 6])
    for (const r of ['b', 'w', 'a'])
      for (const w of [['m'], ['n'], ['e'], ['m', 'e'], ['m', 'n', 'e'], ['m', 'n', 'e', 'z']]) {
        const p = planDay({ ra: med({ r, g, w }) }, D, ['m', 'n', 'e']);
        for (const x of p.filter((q) => q.kind === 'sup' && !q.clash))
          for (const y of p.filter((q) => q.kind === 'med')) assert.ok(Math.abs(x.t - y.t) >= g, `${g} ${r} ${w}`);
      }
  assert.ok(planDay({ ra: med({ g: 6, w: ['m', 'e'] }) }, D, ['n']).find((x) => x.kind === 'sup').clash);
});

test('หมดคอร์สแล้วไม่แสดง และยังไม่ถึงวันเริ่มไม่แสดง', () => {
  assert.deepEqual(dosesOn({ ra: med({ e: '2026-12-30' }), rb: med({ s: '2027-01-01' }), rc: med({ e: D }) }, D), [
    'rc:m',
  ]);
});

test('นับเวลาเว้นจากเวลาที่กินยาจริง', () => {
  const meds = { ra: med({ g: 4 }), rb: med({ g: 0 }) };
  const t = 1e12;
  assert.equal(waitUntil(meds, { 'ra:m': t, 'rb:m': t }, t + 36e5).until, t + 4 * 36e5);
  assert.equal(waitUntil(meds, { 'ra:m': t }, t + 4 * 36e5), null);
  assert.equal(waitUntil(meds, { 'gone:m': t }, t), null);
});

test('ชื่อยาแปลก ๆ แสดงเป็นข้อความเท่านั้น', () => assert.ok(!/[<>"']/.test(esc('<img src=x onerror="a">\''))));
