// ที่กินไปแล้วในหนึ่งวัน: โปรตีนเท่าไร และการย้ายช่วงโดยไม่ให้หายหรือนับซ้ำ
// ไม่ยุ่งกับหน้าจอและไม่อ่านเวลาเอง จึงทดสอบตรง ๆ ได้
import { I, ORDER, S, byOrder, slotAt } from './catalog.js';
import { sum, times } from './food.js';

// สารอาหารต่อการกินหนึ่งครั้งของตัวในรายการ
export const NU = {
  p: { pro: 17.5 },
  k: { pro: 17 },
  o: { om: 500 },
  q: {},
  z: { zn: 15 },
  c: { vc: 550 },
  dx: {
    ca: 375,
    mg: 160,
    ni: 10,
    ve: 4.7,
    b6: 0.9,
    b2: 0.85,
    b1: 0.75,
    fo: 100,
    bi: 75,
    b12: 1,
    io: 75,
    zn: 7.5,
    fe: 3.5,
    mn: 1.6,
    cu: 0.9,
    va: 890,
    se: 33,
    cr: 60,
    mo: 72,
    vc: 30,
    vd: 2.5,
    pa: 3,
  },
  b: { pa: 6, ni: 16, bi: 50, b12: 2, b6: 1.4, b2: 1.4, b1: 1.1, fo: 200 },
};
// เวลาของแต่ละมื้อ และกินได้กี่ส่วนของมื้อเมื่อบอกว่า ไม่ค่อยอิ่ม พอดี จุก
export const MEAL_AT = { m: 9.5, n: 13.5, x: 16.5, e: 19 };
export const ATE = [0, 0.6, 1, 1.4];

export const extras = (d) =>
  Object.entries(d.x || {}).sort(([, a], [, b]) => ORDER.indexOf(a.s) - ORDER.indexOf(b.s) || a.t - b.t);
// ของกินที่ผู้ใช้เพิ่มเอง เช่น ทูน่ากระป๋อง จดเมื่อกินจริง ไม่นับเป็นอาหารเสริม
export const isMeal = (i) => !!I[i]?.f;

// โปรตีนจากของกินที่จดเพิ่ม: พิมพ์กรัมเอง หรือคิดจากฉลากของตัวที่เพิ่มไว้
export const mealP = (x) => x.p || (x.i && isMeal(x.i) ? ((I[x.i].pro || 0) * x.n) / I[x.i].u : 0);
// โปรตีนของรายการที่จดเพิ่มหนึ่งรายการ ทั้งของกิน อาหารเสริม และที่พิมพ์เอง (ไม่ใส่ตัวเลข = 0)
export const proOf = (x) => mealP(x) || (x.i && !isMeal(x.i) ? ((NU[x.i]?.pro || 0) * x.n) / I[x.i].u : 0);
export const xFood = (d) => Object.values(d.x || {}).reduce((a, x) => a + mealP(x), 0);
export const nuOf = (x) => (x.i ? (isMeal(x.i) ? times(I[x.i].nu, x.n / I[x.i].u) : {}) : x.nu || {});
export const foodNu = (d) => sum(Object.values(d.x || {}).map(nuOf));

// โปรตีนของวันนี้: ได้จากอะไร ยังขาดเท่าไร และที่เหลือตามแผนพอไหม
// core = ของในแผนวันนี้, meals = โปรตีนของแต่ละมื้อ, hour = เวลาตอนนี้เป็นชั่วโมง, rate = กรัมต่อน้ำหนัก 1 กก.
export function proteinDay({ d, core, meals, hour, kg, rate }) {
  const low = Math.round(kg * rate),
    high = Math.round(kg * 2),
    parts = [];
  for (const k of Object.keys(d.t)) if (I[k.slice(1)]) parts.push({ i: k.slice(1), g: NU[k.slice(1)]?.pro || 0 });
  for (const k in meals) if (d.f?.[k]) parts.push({ meal: k, g: meals[k] * (ATE[d.f[k][0]] || 0) });
  for (const x of Object.values(d.x || {})) parts.push({ x, g: proOf(x) });
  const got = parts.reduce((a, x) => a + x.g, 0),
    open = Object.keys(meals).filter((k) => !d.f?.[k]),
    // มื้อที่เลยเวลามานานแล้ว อาจกินแล้วแต่ไม่ได้จด จึงไม่นับว่ายังจะได้
    next = open.filter((k) => hour < MEAL_AT[k] + 2.5),
    late = open.filter((k) => hour >= MEAL_AT[k] + 2.5),
    edited = open.filter((k) => d.fm?.[k]),
    dose = d.off ? [] : core.filter((k) => !d.t[k] && NU[k.slice(1)]?.pro),
    soon = next.reduce((a, k) => a + meals[k], 0) + dose.reduce((a, k) => a + NU[k.slice(1)].pro, 0),
    lack = Math.max(0, low - Math.round(got));
  return {
    low,
    high,
    parts,
    got,
    next,
    late,
    edited,
    dose,
    soon,
    lack,
    short: Math.max(0, Math.ceil(low - got - soon)),
  };
}

// จดไว้ตอนไหน: ตัวที่ไม่กำหนดเวลาดูจากเวลาที่กดจด
export const slotOf = (k, t) => (k[0] !== 'a' ? k[0] : t > 1 ? slotAt(new Date(t)) : 'a');

// ที่จดไว้แล้วต้องไม่หายและไม่นับซ้ำ: ย้ายไปช่วงใหม่ของตัวเดิม ถ้าไม่มีให้เป็นรายการกินเพิ่ม
// id ขึ้นต้น ep = มาจากแผน จึงกลับเข้าแผนช่วงไหนก็ได้ ส่วนที่ผู้ใช้จดเพิ่มเองต้องตรงช่วง
export function settleDay(d) {
  for (const k of Object.keys(d.t)) {
    const i = k.slice(1);
    if (d.c.includes(k) || S[k[0]].opt.includes(i)) continue;
    const to = d.c.find((q) => q.slice(1) === i && !d.t[q]);
    if (to) d.t[to] = d.t[k];
    else
      (d.x ??= {})['ep' + Date.now().toString(36) + k.replace(/[^a-z0-9]/g, '').slice(0, 4)] = {
        i,
        n: I[i].u,
        s: slotOf(k, d.t[k]) === 'a' ? 'm' : slotOf(k, d.t[k]),
        t: d.t[k],
      };
    delete d.t[k];
  }
  for (const k of d.c) {
    if (d.t[k]) continue;
    const x = extras(d).find(
      ([id, x]) => x.i === k.slice(1) && x.n === I[x.i].u && (k[0] === 'a' || x.s === k[0] || id.startsWith('ep')),
    );
    if (!x) continue;
    d.t[k] = x[1].t;
    delete d.x[x[0]];
    if (!Object.keys(d.x).length) delete d.x;
  }
}
// แผนเปลี่ยนจาก was เป็น now: แก้เฉพาะตัวที่เปลี่ยน ที่ผู้ใช้ปรับไว้เฉพาะวันนี้ต้องอยู่เหมือนเดิม
export function replanDay(d, have, was, now) {
  d.c = byOrder([...have.filter((k) => now.includes(k) || !was.includes(k)), ...now.filter((k) => !was.includes(k))]);
  settleDay(d);
}
// กินของช่วง k ตอนช่วง to แทน คืนช่องที่ต้องจด แผนของวันนั้นย้ายตาม ช่วงเดิมจึงไม่ค้าง
export function shiftDay(d, k, to) {
  const q = to + k.slice(1);
  if (k[0] === 'a' || !d.c.includes(k) || d.c.includes(q)) return k;
  d.c = byOrder(d.c.map((x) => (x === k ? q : x)));
  return q;
}
