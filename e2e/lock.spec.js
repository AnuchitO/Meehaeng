// ล็อกแอปด้วย passkey (ลายนิ้วมือหรือใบหน้า) ใช้เครื่องยืนยันจำลองของ Chrome
import * as vault from '../api/vault.js';
import { supabase } from '../test/integration/supabase.js';
import { TODAY, day, expect, state, taken, test } from './app.js';
import { serve } from './server.js';

const start = async (app, prf = true) => {
  await app.page.route('**/api/vault', serve(vault, supabase()));
  const c = await app.page.context().newCDPSession(app.page);
  await c.send('WebAuthn.enable');
  await c.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      ctap2Version: 'ctap2_1',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
      hasPrf: prf,
    },
  });
  await app.open(state({ name: 'นัทลับ', days: { [TODAY]: day({ t: taken(['mp']) }) } }), { sync: true });
  await expect.poll(() => app.page.evaluate(() => !!localStorage.getItem('imm1-sync'))).toBe(true);
  await app.go('me');
};
// ปุ่มในกล่องนี้กันแตะเบิ้ล คนจริงก็ต้องอ่านก่อนกด
const step = async (app, ...ids) => {
  for (const id of ids) {
    await app.page.waitForTimeout(700);
    await app.tap(id);
  }
};
const code = (app) => app.page.evaluate(() => JSON.parse(localStorage.getItem('imm1-sync')).code);

test('เปิดล็อก: ข้อมูลในเครื่องอ่านไม่ออก เปิดใหม่ต้องยืนยันก่อน แล้วใช้ต่อได้', async ({ app }) => {
  test.setTimeout(60_000);
  await start(app);
  const key = await code(app);
  await step(app, '#lk-start', '#lk-same', '#lk-saved', '#lk-key', '#lk-check');
  await expect.poll(() => app.page.evaluate(() => localStorage.getItem('imm1'))).toBeNull();
  const raw = await app.page.evaluate(() => JSON.stringify(localStorage));
  for (const w of ['นัทลับ', key, '"days"']) expect(raw).not.toContain(w);
  await app.page.reload();
  await expect(app.$('#lk')).toBeVisible();
  await expect(app.$('#nav')).toBeHidden();
  await step(app, '#lko');
  await expect(app.$('#nav')).toBeVisible();
  await app.go('today');
  await expect(app.$('#cnt')).toContainText('1');
  expect(await app.text('#cnt')).toContain('1/7');
  await app.tap('#tab-m', '#it-c');
  await app.page.reload();
  await step(app, '#lko');
  await expect(app.$('#nav')).toBeVisible();
  await app.go('today');
  await expect(app.$('#cnt')).toContainText('2');
  expect(await app.text('#cnt')).toContain('2/7');
});
test('ลืมหรือใช้ passkey ไม่ได้ เปิดด้วยรหัส sync ได้ รหัสผิดไม่ได้', async ({ app }) => {
  test.setTimeout(60_000);
  await start(app);
  const key = await code(app);
  await step(app, '#lk-start', '#lk-same', '#lk-saved', '#lk-key', '#lk-check');
  await expect.poll(() => app.page.evaluate(() => localStorage.getItem('imm1'))).toBeNull();
  await app.page.reload();
  await step(app, '#lkc');
  await app.$('#lki').fill('AAAA-BBBB');
  await step(app, '#lkf .go');
  await expect(app.$('#lks')).not.toBeEmpty();
  await expect(app.$('#nav')).toBeHidden();
  await app.$('#lki').fill(key);
  await step(app, '#lkf .go');
  await expect(app.$('#nav')).toBeVisible();
  await app.go('me');
  await step(app, '#lk-off');
  await expect.poll(async () => (await app.state())?.name).toBe('นัทลับ');
});
test('เครื่องที่ไม่รองรับ ไม่ล็อกครึ่ง ๆ กลาง ๆ ข้อมูลยังเปิดได้', async ({ app }) => {
  await start(app, false);
  await step(app, '#lk-start', '#lk-same', '#lk-saved', '#lk-key');
  await app.page.waitForTimeout(500);
  expect((await app.state()).name).toBe('นัทลับ');
  await app.page.reload();
  await expect(app.$('#nav')).toBeVisible();
});
