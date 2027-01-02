// สองเครื่องจริง (สองเบราว์เซอร์) ผ่าน API จริงของแอป กับฐานข้อมูลจำลองที่มี RLS
import * as vault from '../api/vault.js';
import { supabase } from '../test/integration/supabase.js';
import { App, TODAY, expect, state, test } from './app.js';
import { serve } from './server.js';

const code = (app) => app.page.evaluate(() => JSON.parse(localStorage.getItem('imm1-sync')).code);
const soon = (app) => app.page.clock.runFor(8000);

test.describe.configure({ mode: 'serial' });
test('เชื่อมอีกเครื่องด้วยรหัส แล้วเห็นข้อมูลเดียวกัน แก้ไปกลับได้', async ({ app, browser }) => {
  const db = supabase();
  await app.page.route('**/api/vault', serve(vault, db));
  await app.open(state({ name: 'นัทลับ' }), { sync: true });
  await app.tap('#it-c');
  await expect(async () => {
    await soon(app);
    expect(db.tables.encrypted_user_data.size).toBe(1);
  }).toPass();
  expect(JSON.stringify(db.bodies)).not.toContain('นัทลับ');

  const ctx = await browser.newContext({
      serviceWorkers: 'block',
      timezoneId: 'Asia/Bangkok',
      baseURL: new URL(app.page.url()).origin,
    }),
    two = new App(await ctx.newPage());
  await two.page.route('**/api/vault', serve(vault, db));
  await two.open(state({ use: ['p'] }));
  await two.go('me', '#sy-join');
  await two.$('#syi').fill(await code(app));
  await two.tap('#sy-join2');
  await expect(async () => expect((await two.day()).t.mc).toBeTruthy()).toPass();
  await two.go('today', '#tab-e', '#it-p');
  await expect(async () => {
    await soon(two);
    await soon(app);
    await app.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(Object.keys((await app.day(TODAY)).t).sort()).toEqual(['ep', 'mc']);
  }).toPass({ timeout: 15_000 });
  await two.clean('เครื่องที่สอง');
  await ctx.close();
});
test('รหัสผิดเชื่อมไม่ได้ และข้อมูลเดิมไม่หาย', async ({ app }) => {
  await app.page.route('**/api/vault', serve(vault, supabase()));
  await app.open();
  await app.tap('#it-c');
  await app.go('me', '#sy-join');
  await app.$('#syi').fill('AAAA-BBBB-CCCC');
  await app.tap('#sy-join2');
  await expect(app.$('#sye')).not.toBeEmpty();
  expect(Object.keys((await app.day()).t)).toEqual(['mc']);
});
test('เซิร์ฟเวอร์ล่ม ยังจดได้ตามปกติ', async ({ app }) => {
  await app.page.route('**/api/vault', (r) => r.fulfill({ status: 502, json: { error: 'database' } }));
  await app.open(state(), { sync: true });
  await app.tap('#all');
  await soon(app);
  expect(Object.keys((await app.day()).t)).toHaveLength(5);
});

test('เปลี่ยนรหัส: รหัสเก่าใช้ไม่ได้ ข้อมูลยังอยู่ และลบบนเซิร์ฟเวอร์ได้จริง', async ({ app }) => {
  const db = supabase();
  await app.page.route('**/api/vault', serve(vault, db));
  await app.open(state(), { sync: true });
  await app.tap('#it-c');
  await expect.poll(() => db.tables.encrypted_user_data.size).toBe(1);
  const old = await code(app),
    [id] = db.tables.encrypted_user_data.keys();
  await app.go('me', '#sy-share');
  await expect(app.$('#syqr svg')).toBeVisible();
  await app.tap('#sy-back', '#sy-rotate', '#sy-rotate2');
  await expect.poll(() => code(app)).not.toBe(old);
  await expect.poll(() => [...db.tables.encrypted_user_data.keys()].includes(id)).toBe(false);
  expect(db.tables.encrypted_user_data.size).toBe(1);
  await app.tap('#sy-erase', '#sy-erase2');
  await expect.poll(() => db.tables.encrypted_user_data.size).toBe(0);
  expect(Object.keys((await app.day()).t)).toEqual(['mc']);
});
