import test from 'node:test';
import assert from 'node:assert/strict';
import { CORE, I, S, cleanPlan, dueOn, setOwn, setPlan, setUsed } from '../../js/catalog.js';
import { clean, merge } from '../../js/state.js';

const T = '2027-01-02';
const set = (plan, used = ['c', 'k'], today = T) => {
  setOwn({});
  setUsed(used);
  setPlan(plan, today);
};

test('ไม่ตั้งแผน ได้เหมือนเดิม', () => {
  set(undefined, null);
  assert.deepEqual(CORE(), ['mp', 'mdx', 'mc', 'mb', 'mo', 'ndx', 'ep']);
  assert.deepEqual(S.e.opt, ['k']);
  assert.equal(I.p.per, 2);
  assert.equal(I.dx.per, 6);
  assert.ok(!I.k.per);
});
test('วันเว้นวัน ไม่กำหนดเวลา นับครั้งเดียวในวันที่ถึงรอบ', () => {
  set({ k: { w: ['a'], q: 2, s: '2027-01-03' } });
  assert.deepEqual(CORE('2027-01-02'), ['mc']);
  assert.deepEqual(CORE('2027-01-03'), ['mc', 'ak']);
  assert.deepEqual(CORE('2027-01-04'), ['mc']);
  assert.deepEqual(CORE('2027-03-02'), ['mc', 'ak'], 'ข้ามเดือนยังสลับถูก');
  assert.deepEqual(CORE('2027-03-03'), ['mc']);
  assert.ok(!dueOn('k', '2027-01-01'), 'ก่อนเริ่มไม่นับ');
  assert.equal(I.k.per, 0.5);
  assert.deepEqual(Object.keys(S), ['m', 'l', 'n', 'e'], 'ไม่เป็นแท็บ');
});
test('เลือกวันในสัปดาห์และหลายช่วง รวมช่วงสาย', () => {
  set({ c: { w: ['l', 'e'], q: 'd', d: [1, 6] } });
  assert.deepEqual(CORE('2027-01-02'), ['lc', 'ec'], 'วันเสาร์');
  assert.deepEqual(CORE('2027-01-03'), []);
  assert.deepEqual(CORE('2027-01-04'), ['lc', 'ec']);
});
test('เอาออกจากทุกช่วง ไม่อยู่ในแผนและไม่คิดว่าใช้ต่อวัน', () => {
  set({ c: { w: [], q: 1 } });
  assert.deepEqual(CORE(), []);
  assert.equal(I.c.per, 0);
});
test('แผนที่ผิดรูปถูกทิ้ง', () => {
  assert.deepEqual(
    cleanPlan({
      a1: { w: ['zz', 'e', 'm'], q: 1, x: 1 },
      a2: { w: ['m', 'a'], q: 'l' },
      a3: { w: ['m'], q: 2, s: '<b>' },
      a4: { w: ['m'], q: 'd', d: [9] },
      a5: { w: 'm', q: 1 },
      a6: null,
    }),
    { a1: { w: ['m', 'e'], q: 1 }, a2: { w: ['a'], q: 'l' } },
  );
  assert.deepEqual(cleanPlan('x'), {});
});
test('แผนผ่านการตรวจและรวมจากสองเครื่องได้', () => {
  const base = { start: T, days: {}, stock: {}, log: [] },
    k = { w: ['a'], q: 2, s: T },
    c = { w: ['n'], q: 1 };
  const o = clean({ ...base, plan: { k, nope: c }, days: { [T]: { t: { ak: 5, lc: 6 }, c: ['lc', 'ak'] } } });
  assert.deepEqual(o.plan, { k });
  assert.deepEqual(o.days[T].t, { ak: 5, lc: 6 });
  assert.deepEqual(merge(base, { ...base, plan: { k } }, { ...base, plan: { c } }).plan, { k, c });
  assert.deepEqual(merge({ ...base, plan: { k } }, { ...base, plan: { k: c } }, { ...base, plan: { k } }).plan, {
    k: c,
  });
});
