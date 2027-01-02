import test from 'node:test';
import assert from 'node:assert/strict';
import { baseDish, cleanDish, cleanMenu, picOf, stepDish, sumDish } from '../../js/dish.js';
import { clean, merge } from '../../js/state.js';

const T = '2027-01-02',
  near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ${b}`);

test('รายการตั้งต้นรวมได้เท่าการ์ดแนะนำ', () => {
  for (const rice of [1, 3, 6]) {
    near(sumDish(baseDish('m', { rice, wd: 0 }), 'p'), 15 + rice * 1.7);
    near(sumDish(baseDish('m', { rice, wd: 0 }), 'c'), 360 + rice * 80);
    near(sumDish(baseDish('e', { rice, wd: 0 }), 'p'), 11 + rice * 1.7);
    near(sumDish(baseDish('e', { rice, wd: 0 }), 'c'), 275 + rice * 80);
  }
  [32, 28, 18, 31, 14, 26, 26].forEach((p, wd) => {
    near(sumDish(baseDish('n', { rice: 3, wd }), 'p'), p + 3);
    near(sumDish(baseDish('n', { rice: 3, wd }), 'c'), 600);
  });
  for (const more of [false, true]) {
    near(sumDish(baseDish('x', { wd: 0, more }), 'p'), more ? 17 : 14);
    near(sumDish(baseDish('x', { wd: 0, more }), 'c'), more ? 410 : 310);
  }
});
test('เพิ่มลดจำนวน', () => {
  const x = (q, u = 'ฟอง') => ({ q, u });
  assert.equal(stepDish(x(1), true), 2);
  assert.equal(stepDish(x(1)), 0.5);
  assert.equal(stepDish(x(0.5)), 0.5);
  assert.equal(stepDish(x(0.5), true), 1);
  assert.equal(stepDish(x(100, 'กรัม'), true), 150);
  assert.equal(stepDish(x(50, 'กรัม')), 10);
});
test('ข้อมูลผิดรูปถูกทิ้ง และไม่มีแท็กในชื่อ', () => {
  const l = cleanDish([
    { n: '<b>ข้าว', q: 1, u: 'ทัพพี', p: 2, c: 80, z: 1 },
    { n: 'ก', q: -1, u: 'ก' },
    null,
    { n: 'ข', q: 1, u: 'ที่', p: 'x' },
  ]);
  assert.deepEqual(l, [
    { n: 'b ข้าว', q: 1, u: 'ทัพพี', p: 2, c: 80 },
    { n: 'ข', q: 1, u: 'ที่' },
  ]);
  assert.equal(cleanMenu({ zz: [] }), null);
  assert.deepEqual(cleanMenu({ m: [] }), { m: [] });
  assert.equal(cleanMenu('x'), null);
});
test('รูปตรงกับอาหาร', () => {
  assert.equal(picOf('ข้าวปั้น'), 'oni');
  assert.equal(picOf('ขนมปังโฮลวีต'), 'bag');
  assert.equal(picOf('ไข่ต้ม'), 'egg');
  assert.equal(picOf('ไก่ย่าง'), 'hen');
});
test('sync เก็บอาหารที่แก้ และรวมคนละมื้อจากสองเครื่องได้', () => {
  const l = (n) => [{ n, q: 1, u: 'ที่' }],
    day = (fm) => ({ [T]: { t: {}, lift: false, cof: 0, ...(fm && { fm }) } }),
    base = { start: T, days: day(), stock: {}, log: [] };
  const o = clean({ ...base, menu: { m: l('a') }, days: day({ e: l('b') }) });
  assert.deepEqual(o.menu, { m: l('a') });
  assert.deepEqual(o.days[T].fm, { e: l('b') });
  const r = merge(
    base,
    { ...base, days: day({ m: l('a') }), menu: { m: l('a') } },
    { ...base, days: day({ e: l('b') }), menu: { e: l('b') } },
  );
  assert.deepEqual(r.days[T].fm, { m: l('a'), e: l('b') });
  assert.deepEqual(r.menu, { m: l('a'), e: l('b') });
});
