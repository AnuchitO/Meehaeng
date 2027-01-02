import test from 'node:test';
import assert from 'node:assert/strict';
import { CORE, I, S, cleanOwn, setOwn, setUsed } from '../../js/catalog.js';
import { COMMON, cleanNu, sum, times } from '../../js/food.js';
import { parse } from '../../js/parse.js';
import { clean, merge } from '../../js/state.js';

const cal = { n: 'แคลเซียม', u: 2, unit: 'เม็ด', w: ['m', 'e'], box: 60 };
const D = '2026-12-31';
const mk = (o = {}) => clean({ start: D, days: {}, stock: {}, log: [], ...o });
const reset = () => (setOwn({}), setUsed(null));

test('ตัวที่กรอกเองเข้าชุดตามเวลาที่เลือก', () => {
  setOwn({ x1: cal });
  assert.ok(!CORE().includes('mx1'), 'ยังไม่จด ยังไม่นับ');
  setUsed(['c', 'x1']);
  assert.deepEqual(CORE(), ['mc', 'mx1', 'ex1']);
  assert.ok(S.e.core.includes('x1'));
  assert.equal(I.x1.per, 4);
  reset();
  assert.ok(!I.x1);
});

test('ข้อมูลที่กรอกผิดหรือมีโค้ด ไม่หลุดเข้ามา', () => {
  const n = cleanOwn({ x1: { ...cal, n: '<img src=x onerror="a">' } }).x1.n;
  assert.doesNotMatch(n, /[<>"&]/);
  for (const bad of [{ n: ' <> ' }, { u: 0 }, { u: 1.5 }, { w: [] }, { unit: '' }, { unit: '<>' }, { unit: 5 }])
    assert.deepEqual(cleanOwn({ x1: { ...cal, ...bad } }), {});
  assert.deepEqual(cleanOwn({ c: cal, __x: cal }), {});
});

test('เก็บและอ่านกลับได้ครบ แม้เครื่องนี้ยังไม่รู้จัก', () => {
  reset();
  const o = mk({
    own: { x1: cal },
    use: ['c', 'x1', 'xno'],
    stock: { x1: { n: 60, at: 0, d: D } },
    days: { [D]: { t: { mx1: 5, mxno: 5 }, c: ['mc', 'mx1'] } },
    log: [{ d: D, q: { x1: 1 } }],
  });
  assert.deepEqual(
    [o.use, o.days[D].t, o.days[D].c, o.stock.x1.n, o.log[0].q],
    [['c', 'x1'], { mx1: 5 }, ['mc', 'mx1'], 60, { x1: 1 }],
  );
});

test('สองเครื่องกรอกคนละตัว ได้ครบทั้งคู่ และชื่อไม่หาย', () => {
  const b = mk({ use: ['c'] });
  const l = mk({ use: ['c', 'x1'], own: { x1: cal } });
  const r = mk({ use: ['c', 'x2'], own: { x2: { ...cal, n: 'เหล็ก' } } });
  const m = merge(b, l, r);
  assert.deepEqual(
    [m.use, Object.keys(m.own).sort()],
    [
      ['c', 'x1', 'x2'],
      ['x1', 'x2'],
    ],
  );
  assert.ok(merge(l, l, b).own.x1);
});

test('พิมพ์บอกด้วยชื่อที่กรอกเองได้ และไม่ปนกับตัวในรายการ', () => {
  setOwn({ x1: { ...cal, n: 'วิตามินซีผง' }, x2: { ...cal, n: 'B12 (NOW)' } });
  assert.deepEqual(parse('กินวิตามินซีผงแล้ว').yes, ['x1']);
  assert.deepEqual(parse('กิน b12 (now) กับวิตามินซีแล้ว').yes.sort(), ['c', 'x2']);
  assert.deepEqual(parse('ยังไม่ได้กินวิตามินซีผง').no, ['x1']);
  reset();
});

test('อัตราส่วนผสมน้ำ: ใช้กับซองและช้อนเท่านั้น และไม่หายตอน sync', () => {
  assert.deepEqual([I.p.mix.ml, I.k.mix.ml, I.q.mix.ml], [200, 250, 150]);
  const o = { ...cal, unit: 'ซอง', ml: 180 };
  assert.equal(cleanOwn({ x1: o }).x1.ml, 180);
  for (const ml of [0, -1, 1.5, 9999, '<b>']) assert.equal(cleanOwn({ x1: { ...o, ml } }).x1.ml, undefined);
  assert.equal(cleanOwn({ x1: { ...cal, ml: 180 } }).x1.ml, undefined);
  assert.equal(mk({ own: { x1: o } }).own.x1.ml, 180);
  setOwn({ x1: o });
  assert.equal(I.x1.mix.ml, 180);
  reset();
});

test('ของกิน: ไม่อยู่ในแผนประจำวัน ใช้หน่วยอะไรก็ได้ และไม่หายตอน sync', () => {
  const tuna = { n: 'Tuna Steak', u: 1, unit: 'กระป๋อง', f: 1, pro: 14, box: 1 };
  const own = {
    x1: tuna,
    x2: { ...tuna, n: 'นมสด', unit: 'ลิตร', u: 0.25, box: 2 },
    x3: { ...tuna, n: 'ผักบุ้ง', unit: 'กำมือ', pro: 0 },
    x4: { ...tuna, n: 'อะไรก็ได้', unit: 'constructor', box: 6 },
  };
  const o = mk({ own, use: ['c', 'x1'], days: { [D]: { t: {}, x: { e1: { i: 'x2', n: 0.25, s: 'm', t: 5 } } } } });
  assert.deepEqual([o.own.x1.w, o.own.x1.pro, o.own.x2.u, o.own.x3.unit], [[], 14, 0.25, 'กำมือ']);
  assert.equal(o.days[D].x.e1.n, 0.25);
  setOwn(o.own);
  setUsed(o.use);
  assert.deepEqual(CORE(), ['mc']);
  assert.deepEqual([I.x1.pk, I.x1.per, I.x2.pk, I.x4.pk], ['กระป๋อง', 0, 'ขวด', 'แพ็ก']);
  assert.deepEqual(cleanOwn({ x1: { ...tuna, unit: 'เม็ด', u: 1.5 } }), {});
  reset();
});

test('สารอาหารของของกิน: ตรวจก่อนเก็บ ไม่หายตอน sync และคูณตามที่กิน', () => {
  const nu = { kc: 90, fat: 3.5, carb: 0, na: 140, b12: 1.68 };
  const f = { n: 'Tuna', u: 1, unit: 'กระป๋อง', f: 1, pro: 14, box: 1, nu };
  const o = mk({
    own: { x1: f, x2: { ...f, nu: { kc: -1, fat: 'x', na: 1e9, hack: 5, b12: '<b>' } } },
    days: { [D]: { t: {}, x: { e1: { o: 'ไข่ต้ม', p: 6, nu: { kc: 78 }, s: 'm', t: 5 } } } },
  });
  assert.deepEqual([o.own.x1.nu, o.own.x2.nu, o.days[D].x.e1.nu], [nu, undefined, { kc: 78 }]);
  assert.deepEqual(sum([times(nu, 2), { kc: 78 }]), { kc: 258, fat: 7, carb: 0, na: 280, b12: 3.36 });
  for (const c of COMMON) assert.deepEqual(cleanNu(c.nu), c.nu, c.n);
});
