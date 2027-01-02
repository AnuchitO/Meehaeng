// ส่วนที่ใช้ไม่บ่อย แต่พังแล้วเจ็บ: ของเข้า ไฟล์สำรอง คีย์ลัด อัปเดต ออฟไลน์ สแกน และแจ้งเตือน
import { TODAY, TUNA, YESTERDAY, day, expect, state, taken, test } from './app.js';

test('ของมาถึง เติมให้ตามรอบสั่ง แล้วยกเลิกได้', async ({ app }) => {
  await app.open();
  await app.go('shelf', '#vs-stock');
  const was = (await app.state()).stock;
  if (await app.$('#got').isDisabled()) await app.tap('#ord [data-v="1"]');
  await app.tap('#got');
  const s = await app.state();
  expect(s.log).toHaveLength(1);
  for (const [i, n] of Object.entries(s.log[0].q)) {
    expect(n).toBeGreaterThan(0);
    expect(s.stock[i].n).toBeGreaterThan(was[i]?.n || 0);
  }
  await app.tap('#tu');
  expect((await app.state()).log).toHaveLength(0);
});
test('ในหน้าของ: ปุ่มบวกลบแพ็ก หมดแล้ว และกดกินของกินจากตรงนั้น', async ({ app }) => {
  const s = state({ own: { xtuna: TUNA } });
  s.use.push('xtuna');
  s.stock.xtuna = { n: 4, at: 0, d: '', e: false };
  await app.open(s);
  await app.go('shelf', '#vs-stock', '#h-k', '#a-k');
  expect(await app.text('#h-k')).toContain('เหลือ 24');
  await app.tap('#m-k');
  expect(await app.text('#h-k')).toContain('เหลือ 10');
  await app.tap('#h-xtuna', '#eat-xtuna');
  expect(Object.values((await app.day()).x)).toMatchObject([{ i: 'xtuna', n: 1 }]);
  expect(await app.text('#h-xtuna')).toContain('เหลือ 3');
});
test('สำรองเป็นข้อความแล้วนำกลับมาได้ครบ ข้อความเสียไม่ทับของเดิม', async ({ app }) => {
  const s = state({
    name: 'นัท',
    plan: { c: { w: ['l'], q: 1 } },
    menu: { m: [{ n: 'โจ๊ก', q: 1, u: 'ถ้วย', p: 9 }] },
    days: { [TODAY]: day({ t: taken(['mp']) }) },
  });
  await app.open(s);
  await app.go('me', '.bk summary', '#bc1');
  const text = await app.$('#bt').inputValue();
  await app.$('#bt').fill(text.slice(0, 40));
  await app.tap('#br');
  expect((await app.state()).name).toBe('นัท');
  await app.open(state());
  await app.go('me', '.bk summary');
  await app.$('#bt').fill(text);
  await app.tap('#br');
  const now = await app.state();
  expect([now.name, now.plan, now.menu, Object.keys(now.days[TODAY].t)]).toEqual(['นัท', s.plan, s.menu, ['mp']]);
});
test('คีย์ลัดบน Mac', async ({ app }) => {
  await app.open();
  const k = app.page.keyboard;
  await k.press('2');
  expect(await app.pressed('#tab-n')).toBe(true);
  await k.press('1');
  await k.press('g');
  expect(Object.keys((await app.day()).t)).toHaveLength(5);
  await k.press('z');
  expect((await app.day()).t).toEqual({});
  await k.press('Shift+Z');
  expect(Object.keys((await app.day()).t)).toHaveLength(5);
  await k.press('n');
  await expect(app.$('#note')).toBeFocused();
  await k.type('2g');
  expect(await app.pressed('#tab-m'), 'พิมพ์ในช่องต้องไม่ใช่คีย์ลัด').toBe(true);
});
test('มีเวอร์ชันใหม่: ขึ้นให้กดอัปเดต และกดทีหลังได้', async ({ app }) => {
  const v = (version, deployed) => `export const APP = ${JSON.stringify({ version, deployed, commit: 'x' })};`;
  let now = v('1.0.0', '2027-01-01T00:00:00Z');
  await app.page.route('**/js/version.js', (r) => r.fulfill({ contentType: 'text/javascript', body: now }));
  await app.open();
  await expect(app.$('#up')).toBeHidden();
  now = v('1.1.0', '2027-01-02T00:00:00Z');
  await app.page.clock.runFor(31 * 60e3);
  await expect(app.$('#up')).toBeVisible();
  expect(await app.text('#upv')).toContain('1.1.0');
  await app.tap('#up2');
  await expect(app.$('#up')).toBeHidden();
});
test('สแกนฉลากจากรูป: อ่านชื่อบนฉลากแล้วเพิ่มจำนวนให้', async ({ app }) => {
  test.setTimeout(90_000);
  await app.open(state({ use: ['p', 'dx'] }));
  const png = await app.page.evaluate(() => {
    const c = document.createElement('canvas'),
      x = c.getContext('2d');
    [c.width, c.height] = [900, 500];
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 900, 500);
    x.fillStyle = '#000';
    x.font = 'bold 90px Arial, sans-serif';
    x.fillText('NUTRILITE', 60, 140);
    x.fillText('Bio C Plus', 60, 270);
    x.font = '60px Arial, sans-serif';
    x.fillText('120 Tablets', 60, 390);
    return c.toDataURL('image/png').split(',')[1];
  });
  await app.go('shelf', '#snap');
  await app.$('#scf').setInputFiles({ name: 'label.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(app.$('#scg')).toContainText('Bio C Plus', { timeout: 60_000 });
  await expect(app.$('#scok')).toBeEnabled({ timeout: 30_000 });
  await app.tap('#scok');
  const s = await app.state();
  expect(s.use).toContain('c');
  expect(s.stock.c.n).toBe(120);
});
test('เตือน: เปิด เลือกแบบ ส่งแค่เวลา ไม่ส่งชื่อยา แล้วปิดได้', async ({ app }) => {
  const sent = [];
  await app.page.route('**/api/push', (r) => {
    if (r.request().method() === 'GET')
      return r.fulfill({
        json: { key: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM' },
      });
    sent.push([r.request().method(), r.request().postData()]);
    return r.fulfill({ json: { ok: true } });
  });
  await app.page.addInitScript(() => {
    let ok = 'default',
      live = null;
    Object.defineProperty(Notification, 'permission', { get: () => ok, configurable: true });
    Notification.requestPermission = async () => (ok = 'granted');
    const sub = { endpoint: 'https://web.push.apple.com/test', unsubscribe: async () => true },
      reg = { pushManager: { subscribe: async () => (live = sub), getSubscription: async () => live }, update() {} };
    Object.defineProperty(navigator, 'serviceWorker', {
      value: {
        ready: Promise.resolve(reg),
        register: async () => reg,
        getRegistration: async () => reg,
        addEventListener() {},
      },
    });
  });
  await app.open(state({ meds: { rabc: { n: 'ยาลับ', d: '', w: ['z'], r: 'a', s: YESTERDAY, o: 0 } } }));
  await app.go('me', '#bl-on');
  await expect(app.$('#bl-few')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  const body = JSON.parse(sent.at(-1)[1]);
  expect(Object.keys(body).sort()).toEqual(['endpoint', 'times']);
  expect(body.times.length).toBeGreaterThan(0);
  expect(JSON.stringify(sent)).not.toContain('ลับ');
  await app.tap('#bl-each');
  await expect.poll(() => JSON.parse(sent.at(-1)[1]).times.length).toBeGreaterThan(body.times.length);
  await app.tap('#bl-off');
  await expect.poll(() => sent.at(-1)[0]).toBe('DELETE');
});

test.describe('ออฟไลน์', () => {
  test.use({ serviceWorkers: 'allow' });
  test('ไม่มีเน็ตก็เปิดแอปและจดได้', async ({ app, context }) => {
    await app.open();
    await app.page.evaluate(() => navigator.serviceWorker.ready);
    await app.page.reload();
    await context.setOffline(true);
    await app.page.reload();
    await expect(app.$('#nav')).toBeVisible();
    await app.tap('#it-c');
    expect((await app.day()).t.mc).toBeTruthy();
    await context.setOffline(false);
  });
});
