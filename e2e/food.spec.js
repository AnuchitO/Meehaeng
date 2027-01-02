import { TODAY, YESTERDAY, day, expect, state, test } from './app.js';

const open = async (app, k) => {
  await app.go('nut', '#e-e');
  if (await app.$(`#mr-${k}`).count()) await app.tap(`#mr-${k}`);
};
const edit = async (app, k) => {
  await open(app, k);
  await app.tap(`#fb-${k}`);
};
const dish = async (app, k, date = TODAY) => (await app.day(date)).fm?.[k];

test('แก้อาหารในมื้อ: เพิ่ม ลด เอาออก ใส่ใหม่ มีผลเฉพาะวันนี้', async ({ app }) => {
  await app.open();
  await edit(app, 'm');
  expect((await app.day()).fm, 'เปิดดูเฉย ๆ ไม่บันทึกอะไร').toBeUndefined();
  await app.tap('#fe-u-1');
  expect((await dish(app, 'm'))[1]).toMatchObject({ n: 'ไข่', q: 3 });
  await app.tap('#fe-r-2');
  expect((await dish(app, 'm')).map((x) => x.n)).toEqual(['ข้าว', 'ไข่', 'ผลไม้']);
  await app.$('#fe-n').fill('แซล');
  await app.tap('#fe-c button');
  await app.$('#fe-n').fill('ต้มยำ');
  await app.$('#fe-p').fill('18');
  await app.tap('#fe-add');
  expect((await dish(app, 'm')).slice(-2)).toMatchObject([
    { n: 'แซลมอน', u: 'กรัม' },
    { n: 'ต้มยำ', p: 18 },
  ]);
  expect(await app.text('#ms .mc')).toContain('ใส่ตัวเลขไม่ครบ');
  expect((await app.state()).menu?.m).toBeUndefined();
  await app.goTo('08:10', '2027-01-03');
  expect(await app.text('#meal')).not.toContain('ต้มยำ');
});
test('ใช้เมนูนี้ทุกวัน และกลับเป็นเมนูแนะนำ วันที่จดไปแล้วไม่เปลี่ยน', async ({ app }) => {
  await app.open();
  await edit(app, 'm');
  await app.$('#fe-n').fill('โจ๊ก');
  await app.$('#fe-p').fill('10');
  await app.tap('#fe-add', '#fe-all', '#fe-x', '#ms [data-f="m"][data-v="2"]');
  await app.goTo('08:10', '2027-01-03');
  expect(await app.text('#meal')).toContain('โจ๊ก');
  await app.tap('#ft-m', '#fe-base');
  expect((await app.state()).menu?.m).toBeUndefined();
  expect(await dish(app, 'm', '2027-01-03')).toBeUndefined();
  expect((await dish(app, 'm', TODAY)).map((x) => x.n)).toContain('โจ๊ก');
});
test('แก้แล้วยกเลิกได้', async ({ app }) => {
  await app.open();
  await edit(app, 'e');
  await app.tap('#fe-u-0', '#tu');
  expect(await dish(app, 'e')).toBeUndefined();
});
test('กดความรู้สึกหลังมื้อ กดซ้ำเพื่อเอาออก', async ({ app }) => {
  await app.open();
  await open(app, 'm');
  await app.tap('#ms [data-f="m"][data-v="3"]');
  expect((await app.day()).f.m[0]).toBe(3);
  await open(app, 'm');
  await app.tap('#ms [data-f="m"][data-v="3"]');
  expect((await app.day()).f.m).toBeUndefined();
});
test('จุกสองครั้งติด ลดข้าวมื้อนั้นให้ 1 ทัพพี', async ({ app }) => {
  const f = { m: [3, 1] };
  await app.open(state({ days: { '2026-12-31': day({ f }), [YESTERDAY]: day({ f }) } }));
  await open(app, 'm');
  expect(await app.text('#ms .mc')).toContain('ลดข้าวให้ 1 ทัพพีแล้ว');
});
test('จดมื้อด้วยเมนูประจำ แล้วเปลี่ยนเมนูทีหลัง วันที่จดไปแล้วยังเป็นของเดิม', async ({ app }) => {
  await app.open(state({ menu: { m: [{ n: 'โจ๊ก', q: 1, u: 'ถ้วย', p: 10, c: 200 }] } }));
  await open(app, 'm');
  await app.tap('#ms [data-f="m"][data-v="2"]');
  await app.goTo('08:10', '2027-01-03');
  await app.tap('#ft-m', '#fe-r-0', '#fe-all');
  expect((await app.state()).menu.m).toEqual([]);
  expect((await dish(app, 'm', TODAY)).map((x) => x.n)).toEqual(['โจ๊ก']);
});
