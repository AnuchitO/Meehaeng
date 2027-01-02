import { PLAN, YESTERDAY, day, expect, state, taken, test } from './app.js';

test('แก้วันเก่าจากสวน: ติ๊กทีละอย่าง ครบทั้งวัน และวันพัก', async ({ app }) => {
  await app.open(state({ days: { [YESTERDAY]: day({ t: taken(['mp']) }) } }));
  await app.go('garden', '#d-1', '#g-mc');
  expect(Object.keys((await app.day(YESTERDAY)).t).sort()).toEqual(['mc', 'mp']);
  await app.tap('#g-all');
  expect(Object.keys((await app.day(YESTERDAY)).t)).toHaveLength(PLAN.length);
  expect(await app.text('#d-1')).toContain('7/7');
  await app.tap('#g-off');
  expect((await app.day(YESTERDAY)).off).toBe(true);
  expect(await app.text('#d-1')).toContain('พัก');
  expect((await app.day()).t).toEqual({});
});
test('ดูตัวอย่าง 8 สัปดาห์แล้วกลับมาของเดิม ข้อมูลจริงไม่เปลี่ยน', async ({ app }) => {
  await app.open(state({ days: { [YESTERDAY]: day({ t: taken(['mp']) }) } }));
  await app.go('garden');
  const was = JSON.stringify((await app.state()).days);
  await app.tap('#s-ex', '#r-w');
  await expect(app.$('#weeks')).toBeVisible();
  await app.tap('#s-me');
  expect(JSON.stringify((await app.state()).days)).toBe(was);
});
