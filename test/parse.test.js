import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../js/parse.js';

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
