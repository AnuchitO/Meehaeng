// ตัวเลขโปรตีน: ทุกทางที่จดได้ ต้องได้ยอดเดียวกับที่คิดมือ และทุกหน้าต้องตรงกัน
import { TODAY, TUNA, YESTERDAY, day, expect, state, taken, test } from './app.js';

const SCOOP = 17.5,
  one = () => state({ days: { [TODAY]: day({ t: taken(['mp']) }) } });

for (const [name, kg, goal, low, high] of [
  ['รักษากล้าม 60 กก.', 60, 'keep', 84, 120],
  ['เพิ่มกล้าม 60 กก.', 60, 'grow', 96, 120],
  ['รักษากล้าม 75 กก.', 75, 'keep', 105, 150],
])
  test(`เป้าต่อวันเป็นเลขเดียวทั้งสองหน้า: ${name}`, async ({ app }) => {
    await app.open(state({ kg, goal }));
    await app.go('nut', '#e-e');
    for (const box of ['#ept', '#pro']) {
      if (box === '#pro') await app.tap('#e-n', '#ns-t');
      expect(await app.text(`${box} .pgo`)).toContain(`วันละ ${low} กรัม`);
      expect(await app.text(`${box} .pgo`)).toContain(`${high} กรัม`);
    }
  });

const WAYS = {
  แตะจดที่ช่วงเย็น: (app) => app.tap('#n-today', '#tab-e', '#it-p'),
  ย้ายในจัดเมนูแล้วแตะจด: (app) => app.tap('#tomenu', '#mc-p-w-e', '#mc-p-w-n', '#n-today', '#tab-n', '#it-p'),
  แตะช่วงเย็นก่อนแล้วค่อยย้าย: (app) => app.tap('#tab-e', '#it-p', '#tomenu', '#mc-p-w-e', '#mc-p-w-n'),
  'จดที่กินเพิ่ม แทนช่วงเย็น': (app) => app.add('p', 'n'),
  'จดที่กินเพิ่ม เป็นของเพิ่ม': (app) => app.add('p', 'n', { extra: true }),
  พิมพ์บอก: (app) => app.note('กินโปรตีนแล้ว'),
  แผนทุกวันย้ายมาบ่าย: (app) => app.tap('#tomenu', '#mcv-all', '#mc-p-w-e', '#mc-p-w-n', '#n-today', '#tab-n', '#it-p'),
  จดจากตาราง: (app) => app.tap('#n-shelf', '#vs-plan', '#p-ep'),
};
for (const [name, act] of Object.entries(WAYS))
  test(`สองช้อนได้ 35 กรัม: ${name}`, async ({ app }) => {
    await app.open(one(), { time: '13:40' });
    await act(app);
    expect(await app.protein()).toBe(2 * SCOOP);
    expect(await app.text('#np')).toContain('2/2');
  });

test('ของที่ไม่ใส่โปรตีน หรือชื่อซ้ำ ไม่ทำให้ยอดพัง', async ({ app }) => {
  await app.open(one());
  await app.add({ name: 'กาแฟดำ' }, 'm');
  expect(await app.protein()).toBe(18);
  await app.add({ name: 'ขนม', protein: 5 }, 'm');
  await app.add({ name: 'ขนม' }, 'n');
  expect(await app.protein()).toBe(23);
  await app.tap('#e-e');
  expect(await app.text('#et')).toMatch(/โปรตีนราว \d+ ก/);
});
test('มื้ออาหารนับเมื่อกดว่ากินแล้ว แก้อาหารอย่างเดียวยังไม่นับ และบอกให้รู้', async ({ app }) => {
  await app.open();
  await app.go('nut', '#e-e');
  if (await app.$('#mr-m').count()) await app.tap('#mr-m');
  await app.tap('#fb-m');
  for (let i = 0; i < 4; i++) await app.tap('#fe-r-0');
  await app.$('#fe-n').fill('สเต๊ก');
  await app.$('#fe-p').fill('40');
  await app.tap('#fe-add', '#fe-x');
  expect(await app.protein()).toBe(0);
  await app.tap('#e-e');
  expect(await app.text('#ept')).toContain('ยังไม่นับ');
  for (const [v, g] of [
    [2, 40],
    [1, 24],
    [3, 56],
  ]) {
    await app.go('nut', '#e-e');
    if (await app.$('#mr-m').count()) await app.tap('#mr-m');
    await app.tap(`#ms [data-f="m"][data-v="${v}"]`);
    expect(await app.protein(), `ความรู้สึก ${v}`).toBe(g);
  }
});
test('ของกินจากฉลาก BodyKey และยกเลิก', async ({ app }) => {
  const s = one();
  s.own = { xtuna: TUNA };
  s.use.push('xtuna');
  await app.open(s);
  await app.add('xtuna', 'n');
  expect(await app.protein()).toBe(38);
  await app.add('k', 'n');
  expect(await app.protein()).toBe(55);
  await app.go('today', '#undo');
  expect(await app.protein()).toBe(38);
});
test('ถ้ากินครบทุกมื้อ รวมของที่จดเพิ่มแล้ว', async ({ app }) => {
  await app.open();
  await app.go('nut', '#e-e');
  const was = Number((await app.text('#et')).match(/โปรตีนราว (\d+)/)[1]);
  await app.add({ name: 'ไก่ย่าง', protein: 30 }, 'n');
  await app.go('nut', '#e-e');
  expect(Number((await app.text('#et')).match(/โปรตีนราว (\d+)/)[1])).toBe(was + 30);
});
test('เฉลี่ย 7 วัน หารเฉพาะวันที่จด และไม่รวมวันนี้', async ({ app }) => {
  await app.open(
    state({
      days: {
        [YESTERDAY]: day({ t: taken(['mp', 'ep']) }),
        '2026-12-31': day({ t: taken(['mp']) }),
        [TODAY]: day({ t: taken(['mp']) }),
      },
    }),
  );
  await app.go('nut', '#e-n', '#ns-a');
  expect(await app.number('#pro .prt strong')).toBe(26); // (35 + 17.5) / 2
  expect(await app.text('#pro')).toContain('เฉลี่ยจาก 2 วัน');
});
