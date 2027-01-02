// เก็บรหัส sync ในตัวจัดการรหัสผ่าน และสถานะว่าเก็บไว้ที่ไหนแล้ว
import * as vault from '../api/vault.js';
import { supabase } from '../test/integration/supabase.js';
import { expect, state, test } from './app.js';
import { serve } from './server.js';

const ready = async (app, store) => {
  await app.page.addInitScript((how) => {
    window.PasswordCredential = class {
      constructor(o) {
        Object.assign(this, o);
      }
    };
    const store = {
      hang: () => new Promise(() => {}),
      ok: async () => {},
      fail: async () => {
        throw new Error('no');
      },
    }[how];
    Object.defineProperty(navigator, 'credentials', {
      value: { store, get: async () => null, create: async () => null },
    });
  }, store);
  await app.page.route('**/api/vault', serve(vault, supabase()));
  await app.open(state(), { sync: true });
  await app.go('me');
  if (await app.$('#sy-create').count()) await app.tap('#sy-create');
  await expect(app.$('#sy-pass')).toBeVisible();
};

for (const how of ['hang', 'ok', 'fail'])
  test(`กดบันทึกแล้วต้องไปต่อเสมอ แม้เบราว์เซอร์ตอบแบบ ${how}`, async ({ app }) => {
    await ready(app, how);
    expect(await app.text('#syk')).toContain('ยังไม่ได้เก็บ');
    await app.tap('#sy-pass', '#pwb');
    await app.page.clock.runFor(5000);
    await expect(app.$('#sy-passok')).toBeVisible();
    await expect(app.$('#pwf')).toBeHidden();
    await app.tap('#sy-passok');
    expect(await app.text('#syk')).toMatch(/เก็บแล้ว 2\s*ม\.ค\./);
  });
test('บันทึกจากหน้าต่างของ 1Password เองแล้ว กดไปต่อได้โดยไม่ต้องบันทึกซ้ำ', async ({ app }) => {
  await ready(app, 'ok');
  await app.tap('#sy-pass', '#sy-passok');
  await expect(app.$('#pwf')).toBeHidden();
  expect(await app.text('#syk')).toContain('เก็บแล้ว');
});
test('ตัวจัดการรหัสผ่านเปลี่ยนค่าในช่อง ใส่รหัสจริงกลับให้', async ({ app }) => {
  await ready(app, 'ok');
  await app.tap('#sy-pass');
  const code = await app.$('#pwc').inputValue();
  await app.$('#pwc').fill('generated-by-manager');
  await app.tap('#pwb');
  await expect(app.$('#pwc')).toHaveValue(code);
  await app.tap('#pwb');
  await app.page.clock.runFor(5000);
  await expect(app.$('#sy-passok')).toBeVisible();
});
test('เปลี่ยนรหัสแล้ว สถานะบอกว่าต้องเก็บใหม่', async ({ app }) => {
  await ready(app, 'ok');
  await app.tap('#sy-pass', '#sy-passok');
  await expect(app.$('#sy-rotate')).toBeVisible();
  await app.tap('#sy-rotate', '#sy-rotate2');
  await expect(app.$('#syk')).toContainText('ต้องเก็บใหม่');
});
