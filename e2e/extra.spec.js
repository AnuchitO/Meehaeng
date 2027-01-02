import { TODAY, TUNA, YESTERDAY, day, expect, state, taken, test } from './app.js';

const xs = async (app, date) => Object.values((await app.day(date)).x || {}).map(({ t, nu, ...x }) => x);

test('กินก่อนเวลา: เลือกแทนช่วงเดิมให้เอง ช่วงเย็นไม่ค้าง', async ({ app }) => {
  await app.open(state({ days: { [TODAY]: day({ t: taken(['mp']) }) } }), { time: '13:40' });
  await app.add('p', 'n');
  const d = await app.day();
  expect(Object.keys(d.t).sort()).toEqual(['mp', 'np']);
  expect(d.c).not.toContain('ep');
  expect(d.x).toBeUndefined();
});
test('กินเพิ่มจริง: เลือกเพิ่มจากแผน ช่วงเย็นยังรออยู่', async ({ app }) => {
  await app.open(state({ days: { [TODAY]: day({ t: taken(['mp']) }) } }), { time: '13:40' });
  await app.add('p', 'n', { extra: true });
  expect(await xs(app)).toEqual([{ i: 'p', n: 1, s: 'n' }]);
  expect((await app.day()).c).toContain('ep');
});
test('BodyKey จดสองช่วง: ถามว่าย้าย ไม่นับสองครั้ง', async ({ app }) => {
  await app.open();
  await app.add('k', 'm');
  await app.add('k', 'n');
  expect(await xs(app)).toEqual([{ i: 'k', n: 1, s: 'n' }]);
});
test('อาหารอย่างอื่น ใส่หรือไม่ใส่โปรตีนก็ได้ และเลือกชื่อเดิมได้', async ({ app }) => {
  await app.open();
  await app.add({ name: 'ข้าวมันไก่ <b>', protein: 25 }, 'm');
  await app.add({ name: 'กาแฟดำ' }, 'm');
  expect(await xs(app)).toEqual([
    { o: 'ข้าวมันไก่ b', p: 25, s: 'm' },
    { o: 'กาแฟดำ', p: 0, s: 'm' },
  ]);
  await app.tap('#more', '#ad-other-1');
  expect(await app.text('#adr')).toContain('กาแฟดำ');
});
test('ของสดในรายการ คิดสารอาหารให้', async ({ app }) => {
  await app.open();
  await app.tap('#more', '#ad-other-1', '#ad-cm-0', '#adok');
  const [x] = Object.values((await app.day()).x);
  expect(x.o).toContain('ไข่ต้ม');
  expect(x.nu.kc).toBeGreaterThan(0);
});
test('เอารายการที่จดเพิ่มออก แล้วยกเลิกได้', async ({ app }) => {
  await app.open();
  await app.add('k', 'm');
  await app.tap('#items .ex');
  expect(await xs(app)).toEqual([]);
  await app.tap('#tu');
  expect(await xs(app)).toHaveLength(1);
});
test('จดเพิ่มย้อนหลัง ไปอยู่วันนั้น ไม่ใช่วันนี้', async ({ app }) => {
  await app.open();
  await app.go('shelf', '#vs-plan', '#pd-1', '#wk-add', '#ad-i-k', '#ad-s-m', '#adok');
  expect(await xs(app, YESTERDAY)).toHaveLength(1);
  expect(await xs(app)).toHaveLength(0);
});
test('ของกินที่นับจำนวน: จดแล้วเหลือลดลง', async ({ app }) => {
  const s = state({ own: { xtuna: TUNA } });
  s.use.push('xtuna');
  s.stock.xtuna = { n: 4, at: 0, d: '', e: false };
  await app.open(s);
  await app.add('xtuna', 'm');
  await app.go('shelf', '#vs-stock');
  expect(await app.text('#h-xtuna')).toContain('เหลือ 3 กระป๋อง');
});
