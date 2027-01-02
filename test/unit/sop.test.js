import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMonth,
  costOf,
  lastDay,
  laterOrd,
  progOf,
  roundNeed,
  roundOf,
  sopBells,
  turn,
  unitsOf,
} from '../../js/sop.js';
import { clean, merge } from '../../js/state.js';

const T = '2027-01-02',
  SOP = { dx: '2026-12', c: '2026-12', q: '2026-12', k: '2026-12' };
// ของที่เหลือใกล้เคียงของจริงวันที่ 2 ม.ค. 2570
const have = () => [
  { i: 'p', box: 45, per: 2, left: 41 },
  { i: 'dx', box: 186, per: 6, left: 174 },
  { i: 'c', box: 60, per: 1, left: 58 },
  { i: 'o', box: 30, per: 1, left: 28 },
  { i: 'q', box: 30, per: 1, left: 28 },
  { i: 'k', box: 14, per: 0.5, left: 13 },
];

test('เดือนและครั้งที่ของ SOP', () => {
  assert.equal(addMonth('2026-12', 1), '2027-01');
  assert.equal(addMonth('2027-01', 11), '2027-12');
  assert.equal(lastDay('2027-02'), '2027-02-28');
  assert.equal(lastDay('2028-02'), '2028-02-29');
  assert.equal(lastDay('2026-12'), '2026-12-31');
  assert.deepEqual(
    ['2026-11', '2026-12', '2027-01', '2027-05', '2027-06'].map((m) => turn('2026-12', m)),
    [0, 1, 2, 6, 0],
  );
  assert.equal(turn(undefined, '2027-01'), 0);
});
test('เดือนนี้ยังไม่ได้สั่ง ต้องเป็นรอบเดือนนี้ ไม่ข้ามไปเดือนหน้า', () => {
  assert.deepEqual(roundOf(T, null), { m: '2027-01', sent: false, open: true });
  assert.deepEqual(roundOf(T, { m: '2026-12', q: {}, in: 1 }), { m: '2027-01', sent: false, open: true });
  assert.deepEqual(roundOf(T, { m: '2027-01', q: {} }), { m: '2027-01', sent: true, open: true });
  assert.deepEqual(roundOf(T, { m: '2027-01', q: {}, in: 1 }), { m: '2027-02', sent: false, open: false });
  assert.equal(roundOf('2027-02-02', { m: '2027-01', q: {} }).m, '2027-01', 'ของมาช้าข้ามเดือน ยังรอรอบเดิม');
});
test('รอบ ม.ค. สั่งอย่างละ 1 พอ', () => {
  const { q, need } = roundNeed(have(), { m: '2027-01', today: T, sop: SOP });
  assert.deepEqual(q, { p: 1, dx: 1, c: 1, o: 1, q: 1, k: 1 });
  assert.equal(need.c, 0, 'Bio C ยังพอ สั่งเพราะ SOP');
  assert.equal(roundNeed(have(), { m: '2027-01', today: T }).q.c, 0, 'ไม่มี SOP ก็ไม่ต้องสั่งเผื่อ');
});
test('สั่งตามแอปทุกวันที่ 1 ได้ของวันที่ 5 ไม่มีวันขาด และไม่ขาด SOP ตลอด 6 ครั้ง', () => {
  const it = have(),
    got = { p: 0, dx: 1, c: 1, o: 0, q: 1, k: 1 };
  let m = '2027-01',
    day = 2,
    box = null;
  const many = [];
  for (let d = new Date(T + 'T12:00Z'); ; d.setUTCDate(d.getUTCDate() + 1)) {
    const today = d.toISOString().slice(0, 10);
    if (today === '2027-06-01') break;
    m = today.slice(0, 7);
    day = +today.slice(8);
    if (day === 1 || today === T) {
      box = roundNeed(it, { m, today, sop: SOP }).q;
      many.push(box.p);
      for (const i in box) got[i] += box[i];
    }
    if (day === 5) for (const x of it) x.left += box[x.i] * x.box;
    for (const x of it) {
      x.left -= x.per;
      assert.ok(x.left > -1, `${x.i} ขาดวันที่ ${today}`);
    }
  }
  for (const i of Object.keys(SOP)) assert.equal(got[i], i === 'k' ? got.k : 6, i);
  assert.ok(Math.max(...many) === 2 && many[0] === 1, `โปรตีน ${many}`);
});
test('ไม่เริ่มก็ไม่นับ และของที่ไม่มีแผนกินสั่งเฉพาะที่เป็น SOP', () => {
  const x = [
    { i: 'k', box: 14, per: undefined, left: null },
    { i: 'b', box: 60, per: undefined, left: null },
  ];
  assert.deepEqual(roundNeed(x, { m: '2027-01', today: T, sop: SOP }).q, { k: 1, b: 0 });
  assert.equal(roundNeed([have()[0]], { m: '2027-01', today: T, wait: 90 }).q.p, 0);
});
test('ครั้งที่ 6 ลด 40% เฉพาะชิ้นที่เป็น SOP', () => {
  const v = '2026-12';
  assert.equal(costOf(2364, 1, v, '2027-01'), 2364);
  assert.equal(costOf(1000, 1, v, '2027-05'), 600);
  assert.equal(costOf(1000, 2, v, '2027-05'), 1600);
  assert.equal(costOf(1000, 0, v, '2027-05'), 0);
  assert.equal(costOf(1000, 3, undefined, '2027-05'), 3000);
  assert.equal(
    [2364, 1700, 1650, 990].reduce((a, p) => a + costOf(p, 1, v, '2027-01'), 0),
    6704,
    'ตรงกับบิล 30 ธ.ค.',
  );
});
test('โปรแกรม 11 เดือน: เดือนที่ 11 ซื้อ 1 ฟรี 1', () => {
  const v = '2026-12/11';
  assert.equal(turn(v, '2027-05'), 6);
  assert.equal(costOf(1000, 1, v, '2027-05'), 1000, 'ครั้งที่ 6 ไม่ลด');
  assert.equal(turn(v, '2027-10'), 11);
  assert.equal(unitsOf(v, '2027-10'), 2);
  assert.equal(costOf(1000, 2, v, '2027-10'), 1000);
  assert.ok(progOf(v, '2027-11').over);
});
test('โปรแกรม 60 วัน: สั่งเดือนเว้นเดือน ครั้งละ 2 กล่อง', () => {
  const v = '2026-12/60';
  assert.deepEqual(
    ['2026-12', '2027-01', '2027-02', '2027-10', '2027-12'].map((m) => turn(v, m)),
    [1, 0, 2, 6, 0],
  );
  assert.deepEqual(progOf(v, '2027-01'), {
    start: '2026-12',
    type: '60',
    times: 6,
    over: false,
    done: 1,
    k: 0,
    next: '2027-02',
    last: '2027-10',
  });
  assert.equal(costOf(2364, 2, v, '2027-02'), 4486);
  assert.equal(costOf(2364, 3, v, '2027-02'), 4486 + 2364);
  assert.equal(costOf(2364, 2, v, '2027-10'), 2692);
  assert.ok(progOf(v, '2027-11').over);
});
test('เตือน SOP 2 ครั้งก่อนหมดเดือน ไม่ส่งไกลเกิน 14 วัน และไม่บอกชื่อของ', () => {
  const at = (x) => new Date(x).getTime();
  assert.equal(sopBells('2027-01', at('2027-01-02T09:00')).length, 0);
  const b = sopBells('2027-01', at('2027-01-20T09:00'));
  assert.deepEqual(
    b.map((x) => x.t),
    [at('2027-01-26T19:00'), at('2027-01-30T19:00')],
  );
  assert.match(b[0].body, /31/);
  assert.equal(sopBells('2027-01', at('2027-01-28T09:00')).length, 1);
  assert.equal(sopBells('2027-02', at('2027-02-20T09:00'))[0].t, at('2027-02-23T19:00'));
});
test('แบบโปรแกรมที่ไม่มีจริงถูกทิ้ง', () => {
  const c = clean({
    start: T,
    days: {},
    stock: {},
    log: [],
    sop: { dx: '2026-12/60', c: '2026-12/60', k: '2026-12/11', q: '2026-12/7' },
  });
  assert.deepEqual(c.sop, { dx: '2026-12/60', k: '2026-12/11' });
});
test('ข้อมูลรอบสั่ง: ตรวจค่าแปลก และรวมสองเครื่องถูก', () => {
  const base = { start: T, days: {}, stock: {}, log: [] };
  const c = clean({
    ...base,
    sop: { dx: '2026-12', z: '2026-12', c: 'x', __proto__x: '2026-12' },
    ord: { m: '2027-01', q: { dx: 1, c: 99, p: -1, k: 1.5 }, in: 'yes' },
  });
  assert.deepEqual(c.sop, { dx: '2026-12' });
  assert.deepEqual(c.ord, { m: '2027-01', q: { dx: 1 }, in: 1 });
  assert.ok(!('ord' in clean({ ...base, ord: { m: '2027-13' } })));
  const a = { ...base, sop: { dx: '2026-12', c: '2026-12' }, ord: { m: '2026-12', q: {}, in: 1 } },
    l = { ...a, ord: { m: '2027-01', q: { dx: 1 } } },
    r = { ...a, sop: { dx: '2026-12' } };
  const m = merge(a, l, r);
  assert.deepEqual(m.ord, l.ord);
  assert.deepEqual(m.sop, { dx: '2026-12' }, 'เลิก SOP ที่อีกเครื่องต้องไม่กลับมา');
  assert.deepEqual(merge(null, l, base).sop, l.sop);
  assert.deepEqual(laterOrd({ m: '2027-01', q: {} }, { m: '2027-01', q: {}, in: 1 }).in, 1);
});
test('สถานะที่เก็บรหัส: ตรวจค่า และใช้วันล่าสุดเมื่อสองเครื่องไม่ตรงกัน', () => {
  const b = { start: T, days: {}, stock: {}, log: [] };
  const c = clean({
    ...b,
    kept: { p: { c: 'ab12', d: '2027-01-02', code: 'SECRET' }, g: { c: 'ยาวไป' }, x: { c: 'ab12' } },
  });
  assert.deepEqual(c.kept, { p: { c: 'ab12', d: '2027-01-02' } });
  const at = (c, d) => ({ ...b, kept: { p: { c, d } } });
  assert.equal(merge(b, at('aaaa', '2027-01-02'), at('bbbb', '2027-01-03')).kept.p.c, 'bbbb');
  assert.equal(merge(null, b, at('bbbb', '2027-01-03')).kept.p.c, 'bbbb');
});
