import { TODAY, day, expect, state, taken, test } from './app.js';

const left = (app, i) => app.text(`#h-${i}`);

test('ของเหลือลดเมื่อกิน กลับคืนเมื่อเอาออก', async ({ app }) => {
  await app.open();
  await app.go('shelf', '#vs-stock');
  expect(await left(app, 'k')).toContain('เหลือ 10');
  await app.add('k', 'm');
  await app.go('shelf', '#vs-stock');
  expect(await left(app, 'k')).toContain('เหลือ 9');
  await app.tap('#h-k', '.ul button');
  expect(await left(app, 'k')).toContain('เหลือ 10');
});
test('แก้จำนวนที่เหลือเอง ค่าเพี้ยนถูกจำกัด', async ({ app }) => {
  await app.open();
  await app.go('shelf', '#vs-stock', '#h-c');
  await app.$('#st-c').fill('30');
  await app.$('#st-c').press('Enter');
  await expect(app.$('#h-c')).toContainText('30');
  await app.$('#st-c').fill('-5');
  await app.$('#st-c').press('Enter');
  await expect(app.$('#h-c')).toContainText('หมด');
});
test('กินจนหมดแพ็ก เปิดขวดใหม่ให้เอง และเอาออกแล้วปิดคืน', async ({ app }) => {
  const s = state();
  s.stock.k = { n: 0, at: 0, d: TODAY, e: false };
  await app.open(s);
  await app.add('k', 'm');
  expect((await app.state()).log).toHaveLength(1);
  await app.tap('#items .ex');
  expect((await app.state()).log).toHaveLength(0);
});
test('วันเว้นวัน ของอยู่ได้นานขึ้นสองเท่า', async ({ app }) => {
  const days = async (q) => {
    const s = state({ plan: { k: { w: ['a'], ...q } } });
    s.stock.k.n = 6;
    await app.open(s);
    await app.go('shelf', '#vs-stock');
    return left(app, 'k');
  };
  const every = await days({ q: 1 }),
    other = await days({ q: 2, s: TODAY });
  expect(every).not.toBe(other);
  expect(every).toMatch(/8 ม.ค./);
  expect(other).toMatch(/1[34] ม.ค./);
});
test('เพิ่มอาหารเสริมเอง แล้วจดและเลิกกินได้ ประวัติยังอยู่', async ({ app }) => {
  await app.open();
  await app.go('shelf', '#snap', '#scn');
  await expect(app.$('#owok')).toBeDisabled();
  await app.$('#ow-n').fill('แคลเซียม <b>');
  await app.$('#ow-u').fill('2');
  await app.$('#ow-b').fill('60');
  await app.tap('#owok', '#scok');
  const [id, o] = Object.entries((await app.state()).own)[0];
  expect(o).toMatchObject({ n: 'แคลเซียม b', u: 2, box: 60 });
  await app.go('today', '#tab-m', `#it-${id}`);
  expect((await app.day()).t[`m${id}`]).toBeTruthy();
  await app.go('shelf', '#vs-stock', `#h-${id}`);
  expect(await left(app, id)).toContain('58');
  await app.tap(`#ow-${id}`, '#owd', '#owd');
  await expect(app.$(`#h-${id}`)).toHaveCount(0);
  const d = await app.day();
  expect(Object.keys(d.t).length + Object.keys(d.x || {}).length, 'ที่จดไว้ไม่หาย').toBe(1);
});
test('เพิ่มของกินพร้อมโปรตีนและสารอาหาร', async ({ app }) => {
  await app.open();
  await app.go('shelf', '#snap', '#scn', '#ow-k-f');
  await app.$('#ow-n').fill('ทูน่ากระป๋อง');
  await app.$('#ow-g').fill('20');
  await app.tap('#owok', '#scok');
  const own = Object.values((await app.state()).own)[0];
  expect(own).toMatchObject({ f: 1, pro: 20, unit: 'กระป๋อง' });
  await app.go('today');
  expect(await app.text('#cnt'), 'ของกินไม่เข้าแผนประจำวัน').toContain('0/7');
});
test('จัดเรียงแท็บในหน้าของ: จัดเมนูไม่ทับของเดิม และไม่จำเป็นหน้าเริ่ม', async ({ app }) => {
  await app.open(state({ days: { [TODAY]: day({ t: taken(['mp']) }) } }));
  await app.go('shelf', '#vs-menu');
  for (const s of ['#nav', '#vs-plan', '#vs-stock']) await expect(app.$(s)).toBeVisible();
  await app.go('today');
  await app.go('shelf');
  await expect(app.$('#wk')).toBeVisible();
  await expect(app.$('#menu')).toBeHidden();
});
