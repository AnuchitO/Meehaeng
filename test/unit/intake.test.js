import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { CORE, I, setOwn, setPlan, setUsed } from '../../js/catalog.js';
import { foodNu, proOf, proteinDay, replanDay, settleDay, shiftDay, slotOf, xFood } from '../../js/intake.js';

const T = '2027-01-02',
  OWN = {
    xtuna: { n: 'ทูน่า', u: 1, unit: 'กระป๋อง', w: [], f: 1, pro: 20, nu: { kc: 200 } },
    xplain: { n: 'ข้าวเกรียบ', u: 1, unit: 'ซอง', w: [], f: 1 },
  },
  MEALS = { m: 20, n: 29, x: 14, e: 16 };
const plan = (p) => setPlan(p, T);
beforeEach(() => {
  setOwn(OWN);
  setUsed(['p', 'dx', 'c', 'k', 'xtuna', 'xplain']);
  plan({});
});
const day = (o = {}) => ({ t: {}, c: ['mp', 'mdx', 'mc', 'ndx', 'ep'], ...o });
const of = (d, o = {}) => proteinDay({ d, core: d.c, meals: MEALS, hour: 13, kg: 60, rate: 1.4, ...o });
const has = (k) => Object.fromEntries(k.map((x) => [x, 100]));

test('เป้าโปรตีนมาจากน้ำหนัก', () => {
  assert.deepEqual([of(day()).low, of(day()).high], [84, 120]);
  assert.equal(of(day(), { rate: 1.6 }).low, 96);
  assert.equal(of(day(), { kg: 72.5 }).low, 102);
});
test('โปรตีนของรายการที่จดเพิ่ม: ไม่มีตัวเลขนับเป็น 0 ไม่ใช่ NaN', () => {
  for (const [x, g] of [
    [{ o: 'กาแฟดำ', p: 0 }, 0],
    [{ o: 'ไม่มีช่อง p' }, 0],
    [{ o: 'ไข่', p: 13 }, 13],
    [{ i: 'p', n: 1 }, 17.5],
    [{ i: 'p', n: 1.5 }, 26.25],
    [{ i: 'k', n: 1 }, 17],
    [{ i: 'dx', n: 3 }, 0],
    [{ i: 'xtuna', n: 2 }, 40],
    [{ i: 'xplain', n: 1 }, 0],
  ])
    assert.equal(proOf(x), g, JSON.stringify(x));
});
test('รวมทุกแหล่ง: ในแผน มื้ออาหาร และจดเพิ่ม', () => {
  const q = of(
    day({
      t: has(['mp', 'mdx']),
      f: { m: [2, 1], n: [1, 1] },
      x: {
        e1: { i: 'xtuna', n: 1, s: 'n', t: 1 },
        e2: { o: 'ชา', p: 0, s: 'n', t: 2 },
        e3: { i: 'p', n: 1, s: 'n', t: 3 },
      },
    }),
  );
  assert.equal(q.got, 17.5 + 20 + 29 * 0.6 + 20 + 0 + 17.5);
  assert.equal(q.lack, 0);
  assert.ok(q.parts.every((x) => Number.isFinite(x.g)));
});
test('จุกนับมากกว่าปกติ ไม่ค่อยอิ่มนับน้อยกว่า', () => {
  const g = (z) => of(day({ f: { m: [z, 1] } })).got;
  assert.deepEqual([g(1), g(2), g(3)], [12, 20, 28]);
});
test('ที่เหลือตามแผน: มื้อที่เลยเวลานานแล้วไม่นับว่ายังจะได้', () => {
  const q = of(day({ t: has(['mp']) }), { hour: 13 });
  assert.deepEqual([q.late, q.next, q.dose], [['m'], ['n', 'x', 'e'], ['ep']]);
  assert.equal(q.soon, 29 + 14 + 16 + 17.5);
  assert.deepEqual(of(day(), { hour: 23 }).next, []);
});
test('วันพักไม่รอโปรตีนในแผน', () => assert.deepEqual(of(day({ off: true })).dose, []));
test('แก้อาหารแล้วแต่ยังไม่ได้กดว่ากิน ต้องบอกได้', () => {
  assert.deepEqual(of(day({ fm: { m: [], n: [] }, f: { n: [2, 1] } })).edited, ['m']);
});
test('ขาดเท่าไรไม่ติดลบ', () => {
  const q = of(day({ x: { e1: { o: 'สเต๊ก', p: 200 } } }));
  assert.deepEqual([q.lack, q.short], [0, 0]);
});
test('พลังงานรวมจากของที่จดเพิ่ม ของที่ไม่มีข้อมูลไม่ทำให้พัง', () => {
  const d = {
    x: {
      a: { i: 'xtuna', n: 2 },
      b: { i: 'xplain', n: 1 },
      c: { o: 'ชา', p: 0 },
      d: { o: 'ขนม', p: 3, nu: { kc: 90 } },
    },
  };
  assert.equal(foodNu(d).kc, 490);
  assert.equal(xFood(d), 43);
  assert.equal(xFood({}), 0);
});

test('กินช้อนเย็นตอนบ่าย: แผนย้ายตาม ไม่ค้างช่วงเย็น', () => {
  const d = day({ t: has(['mp']) });
  assert.equal(shiftDay(d, 'ep', 'n'), 'np');
  assert.deepEqual(d.c, ['mp', 'mdx', 'mc', 'np', 'ndx']);
});
test('ช่วงใหม่มีตัวนี้อยู่แล้ว ให้นับเป็นของช่วงเดิม แผนไม่ซ้ำ', () => {
  const d = day({ t: has(['mp']) });
  assert.equal(shiftDay(d, 'ep', 'm'), 'ep');
  assert.deepEqual(d.c, day().c);
});
test('ตัวที่ไม่กำหนดเวลาหรือไม่อยู่ในแผน ไม่แก้แผน', () => {
  const d = day({ c: ['ak'] });
  assert.equal(shiftDay(d, 'ak', 'n'), 'ak');
  assert.equal(shiftDay(d, 'ek', 'n'), 'ek');
  assert.deepEqual(d.c, ['ak']);
});
test('เอาออกจากแผนหลังจดแล้ว: ที่จดไว้กลายเป็นกินเพิ่ม ไม่หาย', () => {
  const d = day({ t: has(['mp', 'mc']), c: ['mp'] });
  settleDay(d);
  assert.deepEqual(Object.keys(d.t), ['mp']);
  assert.deepEqual(Object.values(d.x), [{ i: 'c', n: 1, s: 'm', t: 100 }]);
  assert.match(Object.keys(d.x)[0], /^e[a-z0-9]{1,14}$/, 'id ต้องผ่านการตรวจของ state.js');
});
test('ใส่กลับเข้าแผนช่วงอื่น: รายการเดิมกลับเข้าแผน ไม่นับสองครั้ง', () => {
  const d = day({ t: has(['mc']), c: [] });
  settleDay(d);
  d.c = ['ec'];
  settleDay(d);
  assert.deepEqual(d.t, { ec: 100 });
  assert.equal(d.x, undefined);
});
test('ที่ผู้ใช้จดเพิ่มเอง เข้าแผนเฉพาะช่วงและจำนวนเดียวกัน', () => {
  const x = (o) => ({ e1: { i: 'c', n: 1, s: 'n', t: 5, ...o } });
  const go = (o) => {
    const d = day({ c: ['mc'], x: x(o) });
    settleDay(d);
    return Object.keys(d.t).length;
  };
  assert.deepEqual([go({}), go({ s: 'm' }), go({ s: 'm', n: 2 })], [0, 1, 0]);
});
test('ย้ายช่วงในแผนหลังจดแล้ว เวลาที่จดตามไปด้วย', () => {
  const d = day({ t: { ep: 777 }, c: ['mp', 'np'] });
  settleDay(d);
  assert.deepEqual(d.t, { mp: 777 });
});
test('แผนเปลี่ยน: ตัวที่ผู้ใช้ปรับเฉพาะวันนี้ไม่ถูกทับ', () => {
  setUsed(['p', 'dx', 'c', 'k']);
  const was = CORE(),
    mine = was.filter((k) => k !== 'mc'); // วันนี้ไม่กิน Bio C
  plan({ k: { w: ['a'], q: 2, s: T } });
  const d = { t: has(['mp']), c: mine };
  replanDay(d, mine, was, CORE());
  assert.ok(d.c.includes('ak') && !d.c.includes('mc'));
  assert.deepEqual(d.t, { mp: 100 });
});
test('ไม่ว่าย้ายยังไง จำนวนที่กินรวมเท่าเดิม', () => {
  const count = (d) => Object.keys(d.t).length + Object.keys(d.x || {}).length;
  const all = ['mp', 'np', 'ep', 'ap', 'mc', 'lc', 'ec', 'ndx', 'mdx'];
  for (let n = 0; n < 400; n++) {
    const pick = () => all.filter((_, i) => (n * 7919 + i * 104729) % 97 < 40 + (n % 3) * 10),
      d = { t: has(pick().filter((_, i) => i % 2 === n % 2)), c: pick() };
    const was = count(d);
    settleDay(d);
    assert.equal(count(d), was);
    assert.ok(Object.keys(d.t).every((k) => d.c.includes(k)));
    const again = structuredClone(d);
    settleDay(d);
    assert.deepEqual(d, again, 'ทำซ้ำต้องได้ผลเดิม');
  }
});
test('ช่วงของตัวที่ไม่กำหนดเวลา ดูจากเวลาที่กดจด', () => {
  const at = (h) => new Date(2027, 0, 2, h).getTime();
  assert.deepEqual(
    [slotOf('ak', at(8)), slotOf('ak', at(13)), slotOf('ak', at(19)), slotOf('ak', 1), slotOf('np', at(8))],
    ['m', 'n', 'e', 'a', 'n'],
  );
  assert.ok(I.k);
});
