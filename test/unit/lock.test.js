import assert from 'node:assert/strict';
import { test } from 'node:test';
import { box, codeKey, passKey, unbox } from '../../js/lock.js';

const prf = new Uint8Array(32).fill(7);
const data = new TextEncoder().encode('ข้อมูลยา');

test('ล็อก: เปิดได้ด้วยกุญแจเดิมเท่านั้น และรู้เมื่อถูกแก้', async () => {
  const text = await box(await passKey(prf), data, 'key');
  assert.deepEqual(await unbox(await passKey(prf), text, 'key'), data);
  await assert.rejects(unbox(await passKey(new Uint8Array(32)), text, 'key'));
  await assert.rejects(unbox(await codeKey('7'.repeat(28)), text, 'key'));
  await assert.rejects(unbox(await passKey(prf), text, 'data'));
  const bad = (text[20] === 'A' ? 'B' : 'A') + text.slice(21);
  await assert.rejects(unbox(await passKey(prf), text.slice(0, 20) + bad, 'key'));
  assert.notEqual(text, await box(await passKey(prf), data, 'key'));
});
