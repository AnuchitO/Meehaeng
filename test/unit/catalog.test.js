import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { CORE, coreOf, goalOf, isFull, setDoses, setUsed, slotAt, stage, total } from '../../js/catalog.js';

afterEach(() => setUsed(null));
const at = (h, m = 0) => slotAt(new Date(2026, 11, 31, h, m));
const taken = (...k) => Object.fromEntries(k.map((x) => [x, 1]));

test('แท็บเลือกตามเวลา', () => {
  assert.deepEqual([at(0), at(9), at(11, 59), at(12), at(16, 59), at(17), at(23)], ['m', 'm', 'm', 'n', 'n', 'e', 'e']);
});

test('ชุดตั้งต้นมี 7 อย่าง', () => assert.equal(CORE().length, 7));

test('เป้าต่อวันตามของที่มีจริง', () => {
  setUsed(['c', 'q']);
  assert.deepEqual(CORE(), ['mc', 'mq']);
  assert.ok(isFull({ t: taken('mc', 'mq') }) === false, 'บันทึกเก่าที่ไม่มีรายการ นับด้วยชุดเดิม');
  assert.ok(isFull({ t: taken('mc', 'mq'), c: ['mc', 'mq'] }));
});

test('เปลี่ยนรายการแล้วประวัติเก่าไม่เปลี่ยน', () => {
  const old = { t: taken('mp', 'mdx', 'mc', 'mb', 'mo', 'ndx', 'ep') };
  setUsed(['c']);
  assert.equal(total(old), 7);
  assert.ok(isFull(old));
  assert.equal(goalOf({ t: {} }), 1);
  assert.deepEqual(coreOf({ t: {} }), ['mc']);
});

test('ไม่มีของเลยไม่ถือว่ากินครบ', () => {
  setUsed([]);
  assert.equal(isFull({ t: {}, c: [] }), false);
});

test('ต้นไม้ออกดอกเมื่อครบ และโตไม่ถอยหลัง', () => {
  for (let N = 1; N <= 8; N++) {
    let last = 0;
    for (let n = 0; n <= N; n++) {
      const x = stage(n, N);
      assert.ok(x >= last);
      assert.equal(x === 8, n === N);
      last = x;
    }
  }
});

test('ยานับรวมในเป้าของวัน และวันเก่าไม่เปลี่ยน', () => {
  setUsed(['c']);
  setDoses(['ra:m']);
  assert.equal(goalOf({ t: {} }), 2);
  assert.ok(!isFull({ t: taken('mc'), c: ['mc'], mc: ['ra:m'] }));
  assert.ok(isFull({ t: taken('mc'), c: ['mc'], mc: ['ra:m'], r: { 'ra:m': 1 } }));
  assert.equal(goalOf({ t: taken('mc'), c: ['mc'] }), 1);
  setDoses([]);
});
