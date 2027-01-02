// รอบสั่งตาม Amway SOP
import { expect, state, test } from './app.js';

const SOP = { dx: '2026-12', c: '2026-12', k: '2026-12' };
const mine = (o = {}) =>
  state({
    sop: SOP,
    stock: {
      p: { n: 41, at: 0, d: '', e: false },
      dx: { n: 174, at: 0, d: '', e: false },
      c: { n: 58, at: 0, d: '', e: false },
      k: { n: 13, at: 0, d: '', e: false },
    },
    ...o,
  });

test('เดือนนี้ยังไม่ได้สั่ง แสดงรอบเดือนนี้ อย่างละ 1 และบอกครั้งที่ของ SOP', async ({ app }) => {
  await app.open(mine());
  await app.go('shelf', '#vs-stock');
  const t = await app.text('#ord');
  expect(t).toContain('รอบมกราคมควรสั่ง');
  expect(t).toMatch(/สั่งภายใน 31\s*ม\.ค\./);
  expect(t).toContain('SOP ครั้งที่ 2 จาก 6');
  expect(t).toContain('ของยังพอ สั่งเพื่อรักษาสิทธิ์');
  for (const n of await app.$('#ord .st b').allTextContents()) expect(n).toBe('1');
});
test('สั่งแล้ว รอของ ของถึง แล้วไปรอบเดือนหน้า ย้อนกลับได้', async ({ app }) => {
  await app.open(mine());
  await app.go('shelf', '#vs-stock');
  await app.tap('#sent');
  expect((await app.state()).ord).toMatchObject({ m: '2027-01', q: { p: 1, dx: 1, c: 1, k: 1 } });
  expect((await app.state()).log).toHaveLength(0);
  expect(await app.text('#ord')).toContain('รอของมาถึง');
  await app.goTo('09:00', '2027-02-01');
  await app.go('shelf', '#vs-stock');
  expect(await app.text('#ord')).toContain('รอบมกราคม');
  await app.tap('#got');
  const s = await app.state();
  expect(s.ord.in).toBe(1);
  expect(s.log).toHaveLength(1);
  expect(await app.text('#ord')).toContain('รอบกุมภาพันธ์');
  await app.tap('#tu');
  expect(await app.text('#ord')).toContain('รอบมกราคม');
});
test('ของถึงในเดือนเดียวกัน รอบหน้ายังกดไม่ได้จนถึงวันที่ 1', async ({ app }) => {
  await app.open(mine({ ord: { m: '2027-01', q: { dx: 1 }, in: 1 } }));
  await app.go('shelf', '#vs-stock');
  expect(await app.text('#ord')).toContain('เปิดให้สั่ง');
  await expect(app.$('#sent')).toHaveCount(0);
  await expect(app.$('#got')).toHaveCount(0);
  await app.tap('#jo');
});
test('กดสั่งแล้วผิด แก้รายการต่อได้ และเตือนเมื่อลด SOP เหลือ 0', async ({ app }) => {
  await app.open(mine());
  await app.go('shelf', '#vs-stock', '#oa-p', '#sent');
  await app.page.clock.runFor(2000);
  await app.tap('#unsent');
  expect(await app.text('#ord')).toContain('รอบมกราคมควรสั่ง');
  await app.tap('#om-dx');
  expect(await app.text('#ord')).toContain('สั่งไม่ครบสิทธิ์ SOP จะหยุด');
});
test('เพิ่มและเอา SOP ออก', async ({ app }) => {
  await app.open(mine());
  await app.go('shelf', '#vs-stock', '#sp-p');
  expect((await app.state()).sop.p).toBe('2027-01');
  expect(await app.text('#ord')).toContain('SOP ครั้งที่ 1 จาก 6');
  await app.tap('#so-c', '#sx-c');
  expect((await app.state()).sop).toEqual({ dx: '2026-12', k: '2026-12', p: '2027-01' });
});
test('เดือนที่ 6 คิดราคาลด 40%', async ({ app }) => {
  await app.open(mine({ use: ['dx'], stock: { dx: { n: 190, at: 0, d: '', e: false } }, start: '2027-05-01' }), {
    date: '2027-05-02',
  });
  await app.go('shelf', '#vs-stock');
  expect(await app.text('#ord')).toContain('ครั้งที่ 6 จาก 6 ลด 40%');
  expect(await app.text('#ord')).toContain('1,418');
});
test('ข้อมูลเก่าได้ SOP เดิม ผู้ใช้ใหม่ไม่ได้', async ({ app }) => {
  await app.open(state());
  await app.go('shelf', '#vs-stock');
  expect(await app.text('#ord')).toContain('SOP ครั้งที่ 2 จาก 6');
  await app.open(state({ start: '2027-02-10', days: {} }), { date: '2027-02-10' });
  await app.go('shelf', '#vs-stock');
  expect(await app.text('#mysop')).toContain('ยังไม่มี');
});
test('แก้แบบโปรแกรมและเดือนที่เริ่ม แล้วรอบสั่งเปลี่ยนตาม', async ({ app }) => {
  await app.open(mine());
  await app.go('shelf', '#vs-stock', '#so-dx');
  expect(await app.text('#mysop')).toContain('ลด 40% เหลือ 1,418 บาท');
  await app.tap('#sm-dx');
  expect((await app.state()).sop.dx).toBe('2026-11');
  expect(await app.text('#so-dx')).toContain('ครั้งที่ 3 จาก 6');
  await app.tap('#sa-dx', '#sk-dx-60');
  expect((await app.state()).sop.dx).toBe('2026-12/60');
  expect(await app.text('#ord')).toMatch(/SOP ครั้งหน้า\s*ก\.พ\./);
  await app.tap('#sk-dx-11');
  expect(await app.text('#mysop')).toContain('ซื้อ 1 ฟรี 1');
  await app.tap('#tu');
  expect((await app.state()).sop.dx).toBe('2026-12/60');
  await expect(app.$('#sopgo')).toHaveAttribute('href', 'https://amway.co.th/my-subscriptions');
  await app.tap('#so-c');
  await expect(app.$('#sk-c-60')).toHaveCount(0);
});
test('เพิ่ม SOP หลังสั่งรอบนี้แล้ว เริ่มนับเดือนหน้า', async ({ app }) => {
  await app.open(mine({ ord: { m: '2027-01', q: { dx: 1 } } }));
  await app.go('shelf', '#vs-stock', '#sp-p');
  expect((await app.state()).sop.p).toBe('2027-02');
  expect(await app.text('#so-dx')).toContain('สั่งครั้งที่ 2 จาก 6 แล้ว');
});
test('7 วันสุดท้ายเตือนในหน้าวันนี้ กดแล้วไปที่รายการ สั่งแล้วหาย', async ({ app }) => {
  await app.open(mine());
  await expect(app.$('#sopn')).toBeHidden();
  await app.open(mine(), { date: '2027-01-24' });
  await expect(app.$('#sopn')).toBeHidden();
  await app.open(mine(), { date: '2027-01-29' });
  expect(await app.text('#sopn')).toContain('เหลืออีก 2 วัน');
  await app.tap('#sopn1');
  await expect(app.$('#ord')).toBeInViewport();
  await app.tap('#sent');
  await app.goTo('09:00', '2027-01-31');
  await expect(app.$('#sopn')).toBeHidden();
  await app.open(mine({ sop: {} }), { date: '2027-01-31' });
  await expect(app.$('#sopn')).toBeHidden();
});
test('ข้ามเดือนโดยไม่ได้กดสั่ง บอกว่า SOP อาจหยุดแล้ว', async ({ app }) => {
  await app.open(mine({ ord: { m: '2027-01', q: { dx: 1 }, in: 1 } }), { date: '2027-02-03' });
  await app.go('shelf', '#vs-stock');
  expect(await app.text('#mysop')).not.toContain('ไม่ได้กดสั่งแล้ว');
  await app.open(mine({ ord: { m: '2027-01', q: { dx: 1 }, in: 1 } }), { date: '2027-03-03' });
  await app.go('shelf', '#vs-stock');
  expect(await app.text('#mysop')).toContain('ไม่ได้กดสั่งแล้ว');
});
