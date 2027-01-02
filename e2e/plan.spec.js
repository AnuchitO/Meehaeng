import { TODAY, YESTERDAY, day, expect, state, taken, test } from './app.js';

const mine = async (app, i) => (await app.day()).c?.filter((k) => k.slice(1) === i);
const edit = async (app, which = 'all') => app.go('shelf', '#vs-menu', `#mcv-${which}`);

test('BodyKey วันเว้นวัน ไม่กำหนดเวลา: ต่อจากครั้งล่าสุด เห็นทุกแท็บ นับครั้งเดียว', async ({ app }) => {
  const s = state({ days: { [YESTERDAY]: day({ x: { e1: { i: 'k', n: 1, s: 'm', t: 5 } } }) } });
  delete s.plan;
  await app.open(s);
  await app.tap('#kq2');
  expect((await app.state()).plan.k).toEqual({ w: ['a'], q: 2, s: '2027-01-03' });
  await expect(app.$('#kq')).toBeHidden();
  await expect(app.$('#it-a-k')).toHaveCount(0);
  await app.goTo('08:10', '2027-01-03');
  for (const k of 'mne') {
    await app.tap(`#tab-${k}`);
    await expect(app.$('#it-a-k')).toBeVisible();
  }
  const before = await app.text('#cnt');
  await app.tap('#it-a-k');
  expect(before).toContain('0/8');
  expect(await app.text('#cnt')).toContain('1/8');
  await app.goTo('08:10', '2027-01-04');
  await expect(app.$('#it-a-k')).toHaveCount(0);
  await app.goTo('08:10', '2027-01-05');
  await expect(app.$('#it-a-k')).toBeVisible();
});
test('เปลี่ยนแผนทุกวัน: เพิ่มและลดช่วง วันเก่าไม่เปลี่ยน', async ({ app }) => {
  await app.open(state({ days: { [YESTERDAY]: day({ t: taken(['mc']) }) } }));
  await edit(app);
  await app.tap('#mc-c-w-m', '#mc-c-w-l');
  expect((await app.state()).plan.c).toEqual({ w: ['l'], q: 1 });
  await app.go('today');
  await expect(app.$('#tab-l')).toBeVisible();
  await app.tap('#tab-l', '#it-c');
  expect((await app.day()).t.lc).toBeTruthy();
  expect((await app.day(YESTERDAY)).c).toContain('mc');
});
test('เลือกวันในสัปดาห์: วันที่ไม่ใช่รอบไม่ต้องกิน', async ({ app }) => {
  await app.open();
  await edit(app);
  await app.tap('#mc-c-o', '#mc-c-q-d');
  expect((await app.state()).plan.c).toMatchObject({ q: 'd', d: [1, 3, 5] });
  await app.go('today'); // วันเสาร์
  await expect(app.$('#it-c')).toHaveCount(0);
  await app.goTo('08:10', '2027-01-04'); // วันจันทร์
  await expect(app.$('#it-c')).toBeVisible();
});
test('ปรับเฉพาะวันนี้ พรุ่งนี้กลับไปตามแผน และกดกลับเองได้', async ({ app }) => {
  await app.open();
  await app.tap('#tomenu', '#mc-c-w-m');
  expect(await mine(app, 'c')).toEqual([]);
  expect((await app.state()).plan.c).toBeUndefined();
  await app.tap('#mcr');
  expect(await mine(app, 'c')).toEqual(['mc']);
  await app.tap('#mc-c-w-m');
  await app.goTo('08:10', '2027-01-03');
  await expect(app.$('#it-c')).toBeVisible();
});
test('แก้แผนประจำ ต้องไม่ทับที่ปรับไว้เฉพาะวันนี้', async ({ app }) => {
  await app.open();
  await app.tap('#tomenu', '#mc-c-w-m', '#mcv-all', '#mc-b-w-e');
  expect(await mine(app, 'c')).toEqual([]);
  expect(await mine(app, 'b')).toEqual(['mb', 'eb']);
});
test('ย้ายช่วงหลังจดแล้ว ที่จดไว้ตามไปด้วย เอาออกแล้วใส่กลับไม่นับซ้ำ', async ({ app }) => {
  await app.open(state({ days: { [TODAY]: day({ t: taken(['mc', 'mo']) }) } }));
  await app.tap('#tomenu', '#mc-c-w-m');
  let d = await app.day();
  expect([d.t.mc, Object.values(d.x)[0].i]).toEqual([undefined, 'c']);
  await app.tap('#mc-c-w-e');
  d = await app.day();
  expect([!!d.t.ec, d.x]).toEqual([true, undefined]);
});
test('ตารางกินอะไรวันไหน: จดจากตาราง ดูวันอื่นได้ และตัวที่ไม่ใช่รอบกดจดได้', async ({ app }) => {
  await app.open(state({ plan: { k: { w: ['a'], q: 2, s: '2027-01-03' } } }));
  await app.go('shelf', '#vs-plan', '#p-mc');
  expect((await app.day()).t.mc).toBeTruthy();
  await app.tap('#po-k');
  expect(Object.values((await app.day()).x)).toMatchObject([{ i: 'k', n: 1 }]);
  await app.tap('#pd--1');
  await expect(app.$('#wk td.any')).toHaveCount(1);
  await app.tap('#pd-1', '#p-mc');
  expect((await app.day(YESTERDAY)).t.mc).toBeTruthy();
});
test('เตือนเมื่อตั้งเกินที่แนะนำ', async ({ app }) => {
  await app.open();
  await edit(app);
  await app.tap('#mc-c-w-e');
  expect(await app.text('#mcl')).toContain('มากกว่าที่แนะนำ');
});
