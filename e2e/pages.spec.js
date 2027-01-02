// กันฟีเจอร์เดิมหาย: ทุกหน้าและทุกแท็บต้องเปิดได้ ส่วนสำคัญต้องเห็น ไม่ล้นจอ และไม่มีค่าแปลก
import { TODAY, TUNA, YESTERDAY, day, expect, state, taken, test } from './app.js';

const MAP = {
  today: {
    '#tab-m': ['#all', '#items', '#more', '#tomenu', '#meal', '#lift', '#cof', '#note', '#cnt', '#say'],
    '#tab-n': ['#all'],
    '#tab-e': ['#all'],
  },
  garden: { '#n-garden': ['#now', '#d-0', '#goal', '#s-ex'] },
  nut: { '#e-e': ['#ept', '#cv', '#et', '#ms'], '#e-n': ['#ns-t', '#ns-a', '#ns-p', '#bk', '#one', '#pro', '#np'] },
  shelf: {
    '#vs-plan': ['#wk', '#wk-add', '#snap', '#pd-0'],
    '#vs-stock': ['#stock', '#ord', '#snap', '#hist'],
    '#vs-menu': ['#mcv-all', '#mcv-day', '#mcl'],
  },
  me: { '#n-me': ['#me-name', '#me-kg', '#me-cm', '#me-start', '#me-med', '#me-keep', '#me-grow', '#sy', '#lkb'] },
};
const walk = async (app) => {
  for (const [name, tabs] of Object.entries(MAP))
    for (const [tab, parts] of Object.entries(tabs)) {
      await app.go(name, tab);
      for (const p of parts) await expect(app.$(p).first(), `${name} ${tab} ต้องมี ${p}`).toBeVisible();
      await expect(app.$('#nav')).toBeVisible();
      await app.clean(`${name} ${tab}`);
    }
};
const rich = () =>
  state({
    own: { xtuna: TUNA },
    use: ['p', 'dx', 'c', 'b', 'o', 'q', 'z', 'k', 'xtuna'],
    plan: { k: { w: ['a'], q: 2, s: TODAY }, c: { w: ['l'], q: 1 } },
    meds: { rabc: { n: 'ยาความดัน', d: '1 เม็ด', w: ['m', 'z'], r: 'a', g: 2, s: YESTERDAY, o: 0 } },
    days: {
      [YESTERDAY]: day({ t: taken(['mp', 'ep']), f: { e: [3, 1] }, feel: 3 }),
      [TODAY]: day({
        t: taken(['mp']),
        c: ['mp', 'mdx', 'mb', 'mo', 'mq', 'lc', 'ndx', 'ep', 'ak'],
        x: { e1: { i: 'xtuna', n: 1, s: 'm', t: 5 } },
      }),
    },
  });

for (const [w, h] of [
  [320, 640],
  [375, 800],
  [430, 930],
  [1280, 900],
])
  test(`ทุกหน้าครบและไม่ล้นจอ กว้าง ${w}`, async ({ app }) => {
    await app.page.setViewportSize({ width: w, height: h });
    await app.open(rich(), { time: '10:40' });
    await walk(app);
    for (const name of Object.keys(MAP)) {
      await app.go(name);
      expect(await app.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name).toBe(true);
    }
  });

// ข้อมูลไม่ครบหรือแปลก ที่เกิดได้จริงจากการใช้งาน
const ODD = {
  ยังไม่เคยจดอะไร: {},
  ยังไม่ถึงวันเริ่ม: { start: '2027-01-05' },
  ไม่ใช้อาหารเสริมเลย: { use: [] },
  ไม่มีของเหลือ: { stock: {} },
  ไม่ได้ใส่น้ำหนัก: { kg: undefined, cm: undefined },
  ตัวเล็กสุด: { kg: 30, cm: 220 },
  ตัวใหญ่สุด: { kg: 200, cm: 120, goal: 'grow' },
  วันพัก: { days: { [TODAY]: day({ off: true }) } },
  ทุกตัวนอกแผน: { plan: Object.fromEntries(['p', 'dx', 'c', 'b', 'o', 'z', 'k'].map((i) => [i, { w: [], q: 1 }])) },
  จดเพิ่มไม่มีตัวเลข: {
    days: { [TODAY]: day({ x: { e1: { o: 'ชา', p: 0, s: 'm', t: 5 }, e2: { o: 'ชา', p: 3, s: 'n', t: 6 } } }) },
  },
  อาหารไม่มีตัวเลข: {
    menu: { m: [{ n: 'แกง', q: 1, u: 'ถ้วย' }], x: [] },
    days: { [YESTERDAY]: day({ f: { m: [2, 1] }, fm: { m: [] } }) },
  },
  ของกินไม่มีข้อมูล: {
    use: ['p', 'xa'],
    own: { xa: { n: 'ขนม', u: 1, unit: 'ซอง', w: [], f: 1 } },
    days: { [TODAY]: day({ x: { e1: { i: 'xa', n: 2, s: 'm', t: 5 } } }) },
  },
  ข้อมูลรุ่นเก่า: { plan: undefined, days: { '2026-12-31': { t: { mp: 1, mx1: 1, ex1: 1 }, lift: false, cof: 0 } } },
};
for (const [name, o] of Object.entries(ODD))
  test(`เปิดได้ทุกหน้า: ${name}`, async ({ app }) => {
    await app.open(state(o), { time: '19:30' });
    for (const page of Object.keys(MAP))
      for (const tab of Object.keys(MAP[page])) {
        await app.go(page, tab);
        await app.clean(`${page} ${tab}`);
      }
    await app.go('nut', '#e-n');
    for (const m of 'tap') {
      await app.tap(`#ns-${m}`);
      await app.clean(`สารอาหาร ${m}`);
    }
  });

test('ไฟล์เปิดจากลิงก์ตรงได้ และไม่เรียกของนอกเว็บ', async ({ app }) => {
  const out = [];
  app.page.on(
    'request',
    (r) => !r.url().startsWith('http://localhost') && !/^(data|blob):/.test(r.url()) && out.push(r.url()),
  );
  await app.open();
  await walk(app);
  expect(out).toEqual([]);
});
