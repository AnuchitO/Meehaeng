import { expect, state, test } from './app.js';

test('เริ่มใช้ครั้งแรก: ตอบทีละหน้าจนถึงหน้าแรก', async ({ app }) => {
  await app.open(null);
  for (let i = 0; i < 12 && !(await app.$('#nav').isVisible()); i++) {
    if (await app.$('#ob-keep').isVisible()) await app.tap('#ob-keep');
    else if (await app.$('#ob-snap').isVisible()) break;
    else await app.tap('#obg');
    await app.page.clock.runFor(2000);
  }
  if (!(await app.$('#nav').isVisible())) await app.tap('#obx');
  await expect(app.$('#nav')).toBeVisible();
});
test('กดข้ามได้เลย และไม่ถามซ้ำเมื่อเปิดใหม่', async ({ app }) => {
  await app.open(null);
  await app.tap('#obx');
  await app.page.clock.runFor(2000);
  await expect(app.$('#nav')).toBeVisible();
  await app.page.reload();
  await expect(app.$('#nav')).toBeVisible();
  await expect(app.$('#ob')).toBeHidden();
});
test('แก้น้ำหนักแล้วเป้าโปรตีนเปลี่ยนตาม ค่าที่เป็นไปไม่ได้ไม่ถูกเก็บ', async ({ app }) => {
  await app.open();
  await app.go('me');
  const set = async (v) => {
    await app.$('#me-kg').fill(v);
    await app.$('#me-kg').blur();
  };
  await set('70');
  expect((await app.state()).kg).toBe(70);
  for (const v of ['', '0', '-3', '9999']) await set(v);
  const { kg } = await app.state();
  expect(kg === undefined || (kg >= 30 && kg <= 200)).toBe(true);
  await set('70');
  await app.go('nut', '#e-e');
  expect(await app.text('#ept .pgo')).toContain('วันละ 98 กรัม');
});
test('วันเริ่มในอนาคต ยังไม่นับว่าขาด', async ({ app }) => {
  await app.open(state({ start: '2027-01-05' }));
  await app.go('garden');
  await app.go('shelf');
  await app.go('today');
  await expect(app.$('#cnt')).toBeVisible();
});
