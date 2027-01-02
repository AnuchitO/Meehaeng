import test from 'node:test';
import assert from 'node:assert/strict';
import { gather, guess, isFood, readFacts, readLabel } from '../../js/label.js';

const words = (text, h = 40) => text.split(/\s+/).map((t) => ({ text: t, h }));
const ids = (w) =>
  readLabel(w)
    .map((x) => x.id)
    .sort();

test('รู้จักชื่อบนฉลากทุกตัว', () => {
  for (const [text, id] of [
    ['NUTRILITE All Plant Protein Powder', 'p'],
    ['NUTRILITE DOUBLE X', 'dx'],
    ['Nutrilite Bio C Plus', 'c'],
    ['Nutrilite Vitamin B Plus', 'b'],
    ['Nutrilite Triple Omega', 'o'],
    ['NUTRILITE Probiotic', 'q'],
    ['Zinc 15 mg', 'z'],
    ['BodyKey Meal Replacement', 'k'],
  ])
    assert.deepEqual(ids(words(text)), [id], text);
});

test('ทนตัวอักษรที่อ่านเพี้ยน', () => {
  assert.deepEqual(ids(words('NUTR1LITE D0UBLE X')), ['dx']);
  assert.deepEqual(ids(words('Triple 0MEGA')), ['o']);
  assert.deepEqual(ids(words('PROBlOTIC')), ['q']);
});

test('ไม่สับสนส่วนผสมตัวเล็กกับชื่อสินค้า', () => {
  assert.deepEqual(ids([...words('DOUBLE X', 90), ...words('Vitamin C Zinc Vitamin B6 protein', 14)]), ['dx']);
});

test('วิตามิน B6 หรือ B12 ไม่ใช่ Vitamin B Plus', () => assert.deepEqual(ids(words('Vitamin B6 Vitamin B12')), []));
test('หลายขวดในรูปเดียว', () => assert.deepEqual(ids(words('Bio C Plus Triple Omega Double X')), ['c', 'dx', 'o']));
test('ข้อความอื่นไม่จับคู่', () => assert.deepEqual(ids(words('Shampoo for daily use 200 ml')), []));

test('อ่านขนาดแพ็ก และไม่เชื่อเลขแปลก', () => {
  assert.equal(readLabel(words('Bio C Plus 180 Tablets'))[0].size, 180);
  assert.equal(readLabel(words('Double X 62 tablets'))[0].size, 186);
  assert.equal(readLabel(words('All Plant Protein 450 g'))[0].size, 450);
  assert.equal(readLabel(words('Bio C Plus 88 Tablets'))[0].size, undefined);
});

test('อาหารที่เขียนว่ามีโอเมก้าหรือโปรตีน ไม่ใช่อาหารเสริม', () => {
  for (const x of ['SEALECT TUNA STEAK Omega 3 Protein 28 g', 'CHOCO BAR HIGH PROTEIN 15 g', 'Yogurt with Probiotic']) {
    assert.deepEqual(ids(words(x)), [], x);
    assert.ok(isFood(words(x)), x);
  }
  assert.ok(!isFood(words('NUTRILITE Protein Powder Chocolate')));
});

test('ยี่ห้ออื่นไม่ถูกจดเป็นตัวในรายการ แต่ได้ชื่อไปกรอกต่อ', () => {
  for (const x of ['VITAMIN C 1000 mg', 'Fish Oil Omega 3', 'WHEY PROTEIN', 'Vitamin B Complex'])
    assert.deepEqual(ids(words(x)), [], x);
  assert.deepEqual(guess([...words('CALCIUM 600', 90), ...words('Dietary Supplement 60 Tablets', 40)]), {
    n: 'Calcium 600',
    unit: 'เม็ด',
    box: 60,
  });
  assert.equal(guess(words('Magnesium 90 Capsules')).unit, 'แคปซูล');
  assert.equal(guess(words('12 | -- 3')), null);
});

test('ของกิน: ได้ชื่อ หน่วย และโปรตีนจากฉลากไทยที่อ่านเพี้ยน', () => {
  const name = guess([...words('7/ 14', 90), ...words('SEALECT', 70), ...words('TUNE STEAK', 100)]);
  assert.deepEqual(name, { n: 'Sealect Tuna Steak', unit: 'กระป๋อง', box: 1, f: 1 });
  const facts = readFacts([
    '. ไขมันทั้งหมค 3.5 ก.',
    '14 ก.',
    '90 ก็ ใแคล8รี คาร์โบโฮเครตกิ๊งหมด บ๊อะกว่า 1 ก. 05:',
    '- วพทลั 7 2.000 กิโลแคลอรี',
  ]);
  const nu = { kc: 90, fat: 3.5, carb: 0 };
  assert.deepEqual([facts.pro, facts.nu], [14, nu]);
  for (const order of [
    [{ name }, { facts }],
    [{ facts }, { name }],
  ])
    assert.deepEqual(gather(order), [{ ...name, pro: 14, nu }]);
  assert.deepEqual(gather([{ facts }]), [{ n: '', unit: 'ชิ้น', box: 1, f: 1, pro: 14, nu }]);
});

test('เลขที่ไม่ลงตัวกับพลังงาน ไม่เดาเป็นโปรตีน', () => {
  assert.equal(readFacts(['พลังงาน 90 กิโลแคลอรี', 'ไขมันทั้งหมด 3.5 ก.', '56 ก.']).pro, undefined);
  assert.equal(readFacts(['Calories 210', 'Total Fat 9 g', 'Protein 20 g']).pro, 20);
  assert.equal(readFacts(['ของดี ราคาถูก']).panel, false);
});

test('ฉลากไทย: ได้น้ำตาล โซเดียม และวิตามินเป็นปริมาณจริง', () => {
  const f = readFacts(
    'ไขบมันทั้งหมด 3.5 ก. | 5% | 14 ก. | 90 กิไลแคลร็ คาร | คาร์โบโฮเครตทั้งหมด นอยกว่า 1 ก. 0ร | น้าตาลทังหมด 0 ก. | วากคาาวมด้องการตลิงงานวันละ 2.000 กิโลยจลอรี | 7% | 120 บก. | วิตามินบี12 70% โบอฮะซิบ 455 | ซิลิเบียม 90*'.split(
      ' | ',
    ),
  );
  assert.deepEqual(f.nu, { kc: 90, fat: 3.5, carb: 0, sug: 0, na: 140, b12: 1.68, ni: 6.75, se: 54 });
  assert.deepEqual(readFacts(['ข้อมูลโภชนาการ', 'วิตามินซี 20% วิตามินดี 15% แคลเซียม 30%']).nu, {
    vc: 20,
    vd: 2.25,
    ca: 300,
  });
  assert.equal(
    readFacts(['Calories 210', 'Total Fat 9 g', 'Total Carbohydrate 12 g', 'Sugars 3 g', 'Protein 20 g']).nu.sug,
    3,
  );
});
