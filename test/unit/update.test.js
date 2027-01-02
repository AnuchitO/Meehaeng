import test from 'node:test';
import assert from 'node:assert/strict';
import { isNewer, readVersion } from '../../js/update.js';

const old = { version: '0.7.0', deployed: '2026-12-31T14:00:00.000Z', commit: 'aaaaaaa' };
const web = (o) => ({ version: '0.8.0', deployed: '2026-12-31T15:00:00.000Z', commit: 'bbbbbbb', ...o });

test('บอกเฉพาะเมื่อมีของใหม่จริง', () => {
  assert.equal(isNewer(old, web()), true);
  assert.equal(isNewer(old, web({ version: '0.7.0', commit: 'aaaaaaa' })), false, 'deploy ซ้ำ');
  assert.equal(isNewer(old, web({ deployed: '2026-12-31T13:00:00.000Z' })), false, 'เซิร์ฟเวอร์ยังตอบของเก่า');
  assert.equal(isNewer({ ...old, deployed: null }, web()), false, 'เครื่องพัฒนา');
  assert.equal(isNewer(old, null), false);
});

test('อ่านไฟล์เวอร์ชัน และไม่พังถ้าได้อย่างอื่นมา', () => {
  assert.deepEqual(readVersion(`export const APP = ${JSON.stringify(web())};\n`), web());
  for (const t of ['', '<html>404</html>', 'export const APP = {bad};', 'export const APP = {"version":1};'])
    assert.equal(readVersion(t), null);
});
