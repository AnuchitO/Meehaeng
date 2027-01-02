import { TODAY, YESTERDAY, day, expect, state, taken, test } from './app.js';

const MED = { rabc: { n: 'ยาความดัน', d: '1 เม็ด', w: ['m'], r: 'b', g: 2, s: YESTERDAY, o: 0 } };

test('เพิ่มยา แล้วจดว่ากิน ยานับรวมในวันนั้น', async ({ app }) => {
  await app.open();
  await app.go('me', '#me-med');
  await app.$('#md-n').fill('ยาเบาหวาน');
  await app.tap('#md-w button', '#md-g button', '#mdok');
  const meds = Object.entries((await app.state()).meds);
  expect(meds).toHaveLength(1);
  expect(meds[0][1]).toMatchObject({ n: 'ยาเบาหวาน' });
  await app.go('today');
  expect(await app.text('#cnt')).toContain('0/8');
  await app.note('กินยาแล้ว');
  expect(Object.keys((await app.day()).r)).toHaveLength(1);
  expect(await app.text('#cnt')).toContain('1/8');
});
test('ยาที่ต้องเว้นช่วง: เตือนก่อนจดอาหารเสริม', async ({ app }) => {
  await app.open(state({ meds: MED }), { time: '08:10' });
  await app.note('กินยาแล้ว');
  await expect(app.$('#steps')).toBeVisible();
  expect(await app.text('#steps')).toContain('ยาความดัน');
  expect(await app.text('#nr')).toContain('กินอาหารเสริมได้ตั้งแต่ 10:10');
});
test('กินอาหารเสริมครบ ไม่ได้แปลว่ากินยาแล้ว', async ({ app }) => {
  await app.open(state({ meds: MED }));
  expect(await app.note('กินชุดเช้าครบแล้ว')).toContain('ยังไม่ได้จดยา');
  expect((await app.day()).r || {}).toEqual({});
});
test('ลบยาแล้ว วันเก่ายังนับเหมือนเดิม', async ({ app }) => {
  const old = day({ t: taken(['mp']), r: { 'rabc:m': 5 }, mc: ['rabc:m'] });
  await app.open(state({ meds: MED, days: { [YESTERDAY]: old } }));
  await app.go('me');
  await app.$('[data-med="rabc"]').first().click();
  await app.tap('#mdd', '#mdd');
  await app.go('today');
  expect(await app.text('#cnt')).toContain('0/7');
  expect((await app.day(YESTERDAY)).r).toEqual({ 'rabc:m': 5 });
  expect((await app.day(TODAY)).r || {}).toEqual({});
});
