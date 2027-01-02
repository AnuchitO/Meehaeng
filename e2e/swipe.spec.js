import { expect, state, test } from './app.js';

// นิ้วจริงผ่าน DevTools เพราะต้องผ่านท่าเลื่อนของเบราว์เซอร์ด้วย
const finger = async (app) => {
  const c = await app.page.context().newCDPSession(app.page);
  return async (x, y, dx, dy = 4) => {
    const send = (type, p) => c.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
    await send('touchStart', { x, y });
    for (let i = 1; i <= 8; i++) await send('touchMove', { x: x + (dx * i) / 8, y: y + (dy * i) / 8 });
    await send('touchEnd');
    await app.page.clock.runFor(300);
  };
};

test('ปัดเปลี่ยนแท็บย่อยได้ทุกหน้า สุดแถบแล้วหยุด', async ({ app }) => {
  await app.open(state({ start: '2026-10-01' }), { time: '13:10' });
  const swipe = await finger(app);
  for (const [page, tabs] of [
    ['today', ['#tab-n', '#tab-e', '#tab-e']],
    ['garden', ['#r-d', '#r-w', '#r-w']],
    ['nut', ['#e-e', '#e-n', '#e-n']],
    ['shelf', ['#vs-plan', '#vs-stock', '#vs-menu', '#vs-menu']],
  ]) {
    await app.go(page);
    for (const [i, t] of tabs.entries()) {
      if (i) await swipe(300, 420, -150);
      await expect(app.$(t), `${page} ครั้งที่ ${i}`).toHaveAttribute('aria-pressed', 'true');
    }
    await swipe(80, 420, 150);
    await expect(app.$(tabs.at(-1))).toHaveAttribute('aria-pressed', 'false');
  }
});
test('ปัดผ่านปุ่มไม่ใช่การกด เลื่อนขึ้นลงไม่เปลี่ยนแท็บ ขอบจอไม่นับ', async ({ app }) => {
  await app.open();
  const swipe = await finger(app),
    was = JSON.stringify(await app.state());
  const b = await app.$('#all').boundingBox();
  await swipe(b.x + b.width - 40, b.y + 20, -150);
  await expect(app.$('#tab-n')).toHaveAttribute('aria-pressed', 'true');
  expect(JSON.stringify(await app.state())).toBe(was);
  await swipe(200, 600, -20, -250);
  await swipe(5, 420, 200);
  await expect(app.$('#tab-n')).toHaveAttribute('aria-pressed', 'true');
});
