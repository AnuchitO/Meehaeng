import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../js/parse.js';

test('กินครบ', () => assert.equal(parse('กินชุดเช้าครบแล้ว').all, true));
test('กินครบแต่ข้ามบางตัว', () => {
  const r = parse('กินครบแล้ว ข้ามโปรตีน');
  assert.equal(r.all, true);
  assert.deepEqual(r.no, ['p']);
});
test('ระบุช่วงเวลาและชื่อ', () => {
  const r = parse('บ่ายกิน Double X แล้ว');
  assert.equal(r.slot, 'n');
  assert.deepEqual(r.yes, ['dx']);
});
test('โพรไบโอติกไม่ใช่โปรตีน', () => assert.deepEqual(parse('กินโพรไบโอติกแล้ว').yes, ['q']));
test('ยังไม่ได้กิน', () => assert.deepEqual(parse('ยังไม่ได้กินโอเมก้า').no, ['o']));
test('กาแฟ', () => assert.equal(parse('เพิ่งดื่มกาแฟ').cof, true));

const MEDS = [
  { id: 'ra', n: 'ยาความดัน' },
  { id: 'rb', n: 'วิตามินซีโรงพยาบาล' },
];
test('ยา: ชื่อ ปฏิเสธ และไม่ชนชื่ออาหารเสริม', () => {
  assert.deepEqual(parse('กินยาความดันแล้ว', MEDS).med, ['ra']);
  assert.deepEqual(parse('ความดันกินแล้ว', MEDS).med, ['ra']);
  assert.deepEqual(parse('ยังไม่ได้กินยาความดัน', MEDS).medNo, ['ra']);
  const r = parse('กินวิตามินซีโรงพยาบาลแล้ว', MEDS);
  assert.deepEqual([r.med, r.yes], [['rb'], []]);
  assert.equal(parse('กินยาแล้ว', MEDS).medAny, true);
  assert.equal(parse('ยังไม่ได้กินยา', MEDS).medAny, false);
});
test('กินยาครบ ไม่ใช่กินอาหารเสริมครบ', () => {
  const r = parse('กินยาครบแล้ว', MEDS);
  assert.deepEqual([r.medAll, r.all], [true, false]);
  assert.equal(parse('กินครบแล้ว', MEDS).medAny, false);
});
test('มื้ออาหาร', () => {
  for (const [t, k, size] of [
    ['มื้อเย็นจุก', 'e', 3],
    ['กินข้าวเที่ยงพอดี', 'n', 2],
    ['มื้อเช้าไม่ค่อยอิ่ม', 'm', 1],
    ['กินข้าวแล้ว', null, 2],
    ['มื้อนี้พอดี', null, 2],
  ]) {
    const { meal } = parse(t);
    assert.deepEqual([meal?.k, meal?.size], [k, size], t);
  }
  for (const t of ['ยังไม่ได้กินข้าว', 'กินอาหารเสริมครบแล้ว', 'กินครบแล้ว', 'กินโปรตีนแล้ว']) assert.equal(parse(t).meal, null, t);
});
test('ความรู้สึก เมื่อวาน และย้อนกลับ', () => {
  for (const [t, f] of [
    ['วันนี้เหนื่อย', 1],
    ['ไม่มีแรงเลย', 1],
    ['ไม่เหนื่อย', 4],
    ['มีแรง', 4],
    ['สดชื่นมาก', 5],
    ['กินครบแล้ว', 0],
  ])
    assert.equal(parse(t).feel, f, t);
  assert.ok(parse('เมื่อวานกินครบ').yesterday && parse('ยกเลิก').undo);
});
test('ไม่จดว่ากินแล้ว เมื่อยังไม่ได้กิน ลืม ถาม หรือของหมด', () => {
  for (const t of [
    'ยังไม่ได้กินยา',
    'ลืมกินยา',
    'ลืมกินยาความดัน',
    'ยาความดันลืมกิน',
    'ยาความดันยังไม่ได้กิน',
    'ไม่ได้กินยาความดัน',
    'ไม่กินยา',
    'งดยาความดัน',
    'ยาหมดแล้ว',
    'ยาความดันหมดแล้ว',
    'ลืมกินโปรตีน',
    'โปรตีนหมดแล้ว',
    'ยังไม่ได้กินโปรตีน',
    'ยังไม่ครบ',
    'กินไม่ครบ',
  ]) {
    const r = parse(t, MEDS);
    assert.ok(!r.med.length && !r.medAny && !r.yes.length && !r.all, `${t} ${JSON.stringify(r)}`);
  }
  for (const t of ['กินยาหรือยัง', 'ต้องกินยาตอนไหน', 'เดี๋ยวกินยาความดัน', 'จะกินโปรตีน', 'กินโปรตีนได้ไหม'])
    assert.ok(parse(t, MEDS).ask, t);
  for (const t of ['กินครบแล้ว', 'กินยาแล้ว', 'กินยาความดันกับโปรตีนแล้ว', 'กินหมดแล้ว']) assert.ok(!parse(t, MEDS).ask, t);
  assert.ok(parse('กินหมดแล้ว').all);
  assert.deepEqual(parse('กินโปรตีนแล้ว แต่ยังไม่ได้กินโอเมก้า').no, ['o']);
});
