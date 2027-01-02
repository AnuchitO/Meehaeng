import test from 'node:test';
import assert from 'node:assert/strict';
import { remind } from '../../js/remind.js';

const at = (d, t) => new Date(`${d}T${t}`).getTime();
const D = ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'];
const sup = (t, n = 2) => ({ kind: 'sup', t, n });
const med = (t, n = 1) => ({ kind: 'med', t, n });
const now = at(D[0], '08:00');
const clock = (x) => new Date(x.t).toTimeString().slice(0, 5);

test('แบบน้อย ๆ เตือนอาหารเสริมวันละครั้ง และเงียบเองหลัง 3 วัน', () => {
  const out = remind(
    D.map((date) => ({ date, items: [sup(9.5), sup(13.5), sup(19)] })),
    'few',
    now,
  );
  assert.deepEqual(out.map(clock), ['20:00', '20:00', '20:00']);
  assert.equal(out[0].body, 'ยังไม่ได้จด 6 อย่าง');
});

test('จดครบแล้ว วันพัก หรือเลยเวลา ไม่เตือน', () => {
  const day = (o) => remind([{ date: D[0], items: [sup(9.5, 0), sup(19, 0)], ...o }], 'few', now);
  assert.equal(day().length, 0);
  assert.equal(day({ items: [sup(9.5)], off: true }).length, 0);
  assert.equal(remind([{ date: D[0], items: [sup(9.5)] }], 'few', at(D[0], '20:00')).length, 0);
});

test('ยาเตือนตามเวลา ใกล้กันรวมเป็นครั้งเดียว และไม่บอกชื่อยา', () => {
  const out = remind([{ date: D[0], items: [med(9), med(9.5), med(10), med(22), sup(9.5)] }], 'med', now);
  assert.deepEqual(out.map(clock), ['09:00', '10:00', '22:00']);
  assert.equal(out[0].body, '2 อย่าง แตะเพื่อดูและจด');
});

test('ทุกมื้อ เตือนหลังเวลาครึ่งชั่วโมง ไม่ดึกเกิน 22:00', () => {
  const out = remind([{ date: D[0], items: [sup(9.5), sup(13.5, 0), sup(22.25)] }], 'each', now);
  assert.deepEqual(out.map(clock), ['10:00', '22:00']);
});
