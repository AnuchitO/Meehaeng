import test from 'node:test';
import assert from 'node:assert/strict';
import { swipeOf } from '../../js/swipe.js';

const go = (x, y, dx, dy, ms = 200) => swipeOf({ x, y, t: 0 }, { x: x + dx, y: y + dy, t: ms }, 375);
test('ปัดซ้ายไปแท็บถัดไป ปัดขวาย้อนกลับ', () => {
  assert.equal(go(200, 300, -90, 10), 1);
  assert.equal(go(200, 300, 90, -10), -1);
});
test('เลื่อนหน้าขึ้นลง ขยับนิดเดียว ลากช้า หรือเริ่มจากขอบจอ ไม่นับ', () => {
  assert.equal(go(200, 300, -60, 200), 0);
  assert.equal(go(200, 300, -70, 60), 0);
  assert.equal(go(200, 300, -30, 0), 0);
  assert.equal(go(200, 300, -90, 0, 1500), 0);
  assert.equal(go(8, 300, 120, 0), 0);
  assert.equal(go(370, 300, -120, 0), 0);
});
