import { PLAN, TODAY, day, expect, state, taken, test } from './app.js';

test('แท็บเลือกให้เองตามเวลา', async ({ app }) => {
  for (const [time, tab] of [
    ['08:10', 'm'],
    ['13:30', 'n'],
    ['19:00', 'e'],
  ]) {
    await app.open(state(), { time });
    expect(await app.pressed(`#tab-${tab}`), time).toBe(true);
  }
});
test('แตะจดทีละอย่าง แตะซ้ำเพื่อเอาออก', async ({ app }) => {
  await app.open();
  await app.tap('#it-c');
  expect(Object.keys((await app.day()).t)).toEqual(['mc']);
  expect(await app.text('#cnt')).toContain('1/7');
  await app.tap('#it-c');
  expect((await app.day()).t).toEqual({});
});
test('กดครั้งเดียวครบทั้งชุด แล้วครบทั้งวัน', async ({ app }) => {
  await app.open();
  for (const k of 'mne') {
    await app.tap(`#tab-${k}`, '#all');
    await app.page.waitForTimeout(950); // ปุ่มนี้กันแตะเบิ้ลไว้ 0.9 วินาที
  }
  expect(Object.keys((await app.day()).t).sort()).toEqual([...PLAN].sort());
  expect(await app.text('#cnt')).toContain('7/7');
  for (const k of 'mne') expect(await app.text(`#tab-${k}`)).toContain('ครบ');
});
test('ยกเลิกและทำใหม่', async ({ app }) => {
  await app.open();
  await app.tap('#all', '#tu');
  expect((await app.day()).t).toEqual({});
  await app.tap('#tr');
  expect(Object.keys((await app.day()).t)).toHaveLength(5);
});
test('ปิดแล้วเปิดใหม่ ที่จดไว้ยังอยู่ ขึ้นวันใหม่เริ่มนับใหม่', async ({ app }) => {
  await app.open();
  await app.tap('#all');
  await app.goTo('13:00');
  expect(await app.text('#cnt')).toContain('5/7');
  await app.goTo('08:00', '2027-01-03');
  expect(await app.text('#cnt')).toContain('0/7');
  expect(Object.keys((await app.day(TODAY)).t)).toHaveLength(5);
});
test('ถามเรื่องเมื่อวาน กดกินครบแล้วเติมให้', async ({ app }) => {
  await app.open(state({ days: { '2027-01-01': day({ t: taken(['mp']) }) } }));
  await app.tap('#y1');
  expect(Object.keys((await app.day('2027-01-01')).t)).toHaveLength(7);
  expect((await app.day()).t).toEqual({});
});
test('วันเวท: BodyKey กับ Zinc โผล่ให้จดเฉพาะวันนั้น', async ({ app }) => {
  await app.open(state(), { time: '19:00' });
  await expect(app.$('#it-k')).toHaveCount(0);
  await app.tap('#lift');
  await app.tap('#it-k');
  const d = await app.day();
  expect([d.lift, !!d.t.ek]).toEqual([true, true]);
  await app.tap('#tab-n');
  await expect(app.$('#it-z')).toBeVisible();
});
test('ดื่มกาแฟแล้วเตือนให้เว้น Double X', async ({ app }) => {
  await app.open();
  await app.tap('#cof');
  expect((await app.day()).cof).toBeGreaterThan(0);
  expect(await app.pressed('#cof')).toBe(true);
  expect(await app.text('#say')).toMatch(/Double X|กาแฟ/);
  await app.page.reload();
  expect(await app.pressed('#cof'), 'เปิดใหม่แล้วยังจำได้').toBe(true);
  await app.tap('#cof');
  expect((await app.day()).cof).toBe(0);
});
test('บอกความรู้สึกตอนเย็น', async ({ app }) => {
  await app.open(state({ days: { [TODAY]: day({ t: taken(['ep']) }) } }), { time: '19:30' });
  await app.$('#ask button').nth(3).click();
  expect((await app.day()).feel).toBe(4);
});

test.describe('พิมพ์บอก', () => {
  test('กินครบแล้ว และข้ามบางตัว', async ({ app }) => {
    await app.open();
    expect(await app.note('กินชุดเช้าครบแล้ว ข้ามโปรตีน')).toContain('4/5');
    expect(Object.keys((await app.day()).t).sort()).toEqual(['mb', 'mc', 'mdx', 'mo']);
  });
  test('ห้ามตอบว่าจดแล้วทั้งที่ไม่ได้จด: กินโปรตีนช้อนเย็นตอนบ่าย', async ({ app }) => {
    await app.open(state({ days: { [TODAY]: day({ t: taken(['mp']) }) } }), { time: '13:40' });
    expect(await app.note('กินโปรตีนแล้ว')).toContain('แทนช่วงเย็น');
    expect(Object.keys((await app.day()).t).sort()).toEqual(['mp', 'np']);
  });
  test('ช่วงก่อนหน้ายังไม่ได้จด นับเป็นของช่วงนั้น', async ({ app }) => {
    await app.open(state(), { time: '13:40' });
    expect(await app.note('กินโปรตีนแล้ว')).toContain('เช้า');
    expect(Object.keys((await app.day()).t)).toEqual(['mp']);
  });
  test('จดครบแล้วพิมพ์ซ้ำ ไม่นับเพิ่ม แต่ถ้าบอกว่าเพิ่ม นับให้', async ({ app }) => {
    await app.open(state({ days: { [TODAY]: day({ t: taken(['mp', 'ep']) }) } }), { time: '13:40' });
    expect(await app.note('กินโปรตีนแล้ว')).toContain('ไม่นับซ้ำ');
    expect((await app.day()).x).toBeUndefined();
    await app.note('กินโปรตีนเพิ่ม');
    expect(Object.values((await app.day()).x)).toMatchObject([{ i: 'p', n: 1, s: 'n' }]);
  });
  test('ไม่เข้าใจ ต้องไม่จดอะไร', async ({ app }) => {
    await app.open();
    await app.note('วันนี้ฝนตก');
    expect((await app.day()).t).toEqual({});
  });
});
