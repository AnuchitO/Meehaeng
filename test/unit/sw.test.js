import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const run = async (plan) => {
  const on = {},
    shown = [];
  const self = {
    addEventListener: (k, f) => (on[k] = f),
    registration: { showNotification: async (title, o) => shown.push([title, o.body, o.tag]) },
  };
  const caches = { open: async () => ({ match: async () => plan && Response.json(plan) }) };
  vm.runInNewContext(readFileSync(new URL('../../sw.js', import.meta.url), 'utf8'), { self, caches, URL, Date });
  let wait;
  on.push({ waitUntil: (p) => (wait = p) });
  await wait;
  return shown;
};

test('แจ้งเตือนที่มาถึงใช้ข้อความในเครื่อง และแสดงเสมอแม้ไม่มีแผน', async () => {
  const t = Date.now() - 6e4;
  const plan = [
    { kind: 'sup', t: t - 36e5, title: 'เก่า', body: '' },
    { kind: 'med', t, title: 'ถึงเวลากินยา', body: '1 อย่าง' },
    { kind: 'sup', t: t + 36e5, title: 'ยังไม่ถึง', body: '' },
  ];
  assert.deepEqual(await run(plan), [['ถึงเวลากินยา', '1 อย่าง', `med-${t}`]]);
  assert.equal((await run(null)).length, 1);
  assert.equal((await run([])).length, 1);
});
