// ข้อมูลที่ sync และสำรองได้ พร้อมตรวจความถูกต้อง และรวมข้อมูลจากหลายเครื่อง
import { cleanMenu } from './dish.js';
import { cleanNu } from './food.js';
import { cleanOrd, cleanSop, laterOrd } from './sop.js';
import { I, S, SLOTS, cleanOwn, cleanPlan, isOwn, plainName, round2 } from './catalog.js';

const DAY = /^\d{4}-\d\d-\d\d$/;
const FIELDS = [
  'start',
  'days',
  'stock',
  'log',
  'use',
  'name',
  'goal',
  'kg',
  'cm',
  'okf',
  'oky',
  'meds',
  'own',
  'plan',
  'menu',
  'sop',
  'ord',
  'kept',
];
// รายการในแอป หรือที่กรอกเองซึ่งมากับข้อมูลชุดเดียวกัน
const item = (own) => (i) => (isOwn(i) ? Object.hasOwn(own, i) : Object.hasOwn(I, i));
const dose = (k) => typeof k === 'string' && /^r[a-z0-9]{1,12}:[mnez]$/.test(k);
const num = (v, lo, hi) => (Number.isFinite(+v) && +v >= lo && +v <= hi ? +v : undefined);
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

function cleanDay(d, has) {
  const known = (k) => typeof k === 'string' && !!S[k[0]] && has(k.slice(1));
  const out = { t: {}, lift: !!d.lift, cof: num(d.cof, 0, 1e14) || 0 };
  for (const [k, v] of Object.entries(d.t)) if (known(k) && +v) out.t[k] = +v;
  if (Array.isArray(d.c) && d.c.every(known)) out.c = [...d.c];
  if (Array.isArray(d.mc) && d.mc.every(dose)) out.mc = [...d.mc];
  if (obj(d.r)) {
    out.r = {};
    for (const [k, v] of Object.entries(d.r)) if (dose(k) && +v) out.r[k] = +v;
  }
  // กินเพิ่มนอกแผน: ของในรายการ { i, n หน่วย } หรืออย่างอื่น { o ชื่อ, p โปรตีนกรัม }
  if (obj(d.x)) {
    const x = {};
    for (const [k, v] of Object.entries(d.x).slice(0, 40)) {
      if (!/^e[a-z0-9]{1,14}$/.test(k) || !obj(v) || !SLOTS.includes(v.s) || !(+v.t > 0)) continue;
      if (typeof v.i === 'string' && has(v.i) && num(v.n, 0.01, 5000))
        x[k] = { i: v.i, n: round2(+v.n), s: v.s, t: +v.t };
      else if (typeof v.o === 'string' && plainName(v.o))
        x[k] = {
          o: plainName(v.o),
          p: Math.round(num(v.p, 0, 200) || 0),
          ...(cleanNu(v.nu) && { nu: cleanNu(v.nu) }),
          s: v.s,
          t: +v.t,
        };
    }
    if (Object.keys(x).length) out.x = x;
  }
  if (num(d.feel, 1, 5)) out.feel = Math.round(+d.feel);
  if (d.off) out.off = true;
  if (obj(d.f)) {
    out.f = {};
    for (const k of ['m', 'n', 'x', 'e']) {
      const z = d.f[k];
      if (Array.isArray(z) && num(z[0], 1, 3)) out.f[k] = [Math.round(+z[0]), +z[1] || 0];
    }
  }
  // อาหารที่แก้เองในแต่ละมื้อของวันนั้น
  const fm = cleanMenu(d.fm);
  if (fm) out.fm = fm;
  return out;
}

function cleanMed(m) {
  const w = ['m', 'n', 'e', 'z'].filter((x) => Array.isArray(m.w) && m.w.includes(x));
  if (typeof m.n !== 'string' || !m.n.trim() || !w.length || !DAY.test(m.s)) return null;
  const out = {
    n: m.n.trim().slice(0, 30),
    d: String(m.d ?? '').slice(0, 20),
    w,
    r: ['b', 'w', 'a'].includes(m.r) ? m.r : 'a',
  };
  // ไม่มี g แปลว่ายังไม่ได้ถามเภสัชกร
  if ([0, 2, 4, 6].includes(m.g)) out.g = m.g;
  out.s = m.s;
  if (DAY.test(m.e)) out.e = m.e;
  out.o = num(m.o, 0, 1e6) || 0;
  return out;
}

// คืนข้อมูลที่ตรวจแล้ว หรือ null ถ้าใช้ไม่ได้ ไม่เชื่อค่าใด ๆ ที่มาจากนอกเครื่อง
export function clean(o) {
  if (!obj(o) || !obj(o.days) || !DAY.test(o.start)) return null;
  const out = { start: o.start, days: {}, stock: {}, log: [] };
  const own = cleanOwn(obj(o.own) ? o.own : {}),
    has = item(own);
  if (Object.keys(own).length) out.own = own;
  const plan = cleanPlan(o.plan, (i) => has(i) && !own[i]?.f);
  if (Object.keys(plan).length) out.plan = plan;
  const menu = cleanMenu(o.menu);
  if (menu) out.menu = menu;
  const box = (i) => has(i) && !!(own[i] || I[i]).box && !own[i]?.f,
    sop = cleanSop(o.sop, box),
    ord = cleanOrd(o.ord, box);
  if (Object.keys(sop).length) out.sop = sop;
  if (ord) out.ord = ord;
  for (const [k, d] of Object.entries(o.days)) {
    if (!DAY.test(k) || !obj(d) || !obj(d.t)) return null;
    out.days[k] = cleanDay(d, has);
  }
  for (const [i, q] of Object.entries(o.stock || {})) {
    if (!has(i) || !obj(q)) continue;
    out.stock[i] = { n: +q.n || 0, at: +q.at || 0, d: DAY.test(q.d) ? q.d : '', e: !!q.e };
  }
  for (const x of Array.isArray(o.log) ? o.log : []) {
    if (!obj(x) || !obj(x.q) || !DAY.test(x.d)) continue;
    const q = {};
    for (const [i, n] of Object.entries(x.q)) if (has(i)) q[i] = +n || 0;
    out.log.push(x.auto ? { d: x.d, q, auto: 1 } : { d: x.d, q });
  }
  if (Array.isArray(o.use)) out.use = o.use.filter((i) => typeof i === 'string' && has(i));
  if (typeof o.name === 'string' && o.name) out.name = o.name.slice(0, 20);
  if (o.goal === 'keep' || o.goal === 'grow') out.goal = o.goal;
  if (num(o.kg, 30, 200)) out.kg = +o.kg;
  if (num(o.cm, 120, 220)) out.cm = +o.cm;
  if (obj(o.meds)) {
    out.meds = {};
    for (const [id, m] of Object.entries(o.meds)) {
      const x = /^r[a-z0-9]{1,12}$/.test(id) && obj(m) && cleanMed(m);
      if (x) out.meds[id] = x;
    }
  }
  if (obj(o.kept)) {
    const kept = {};
    for (const k of ['p', 'g']) {
      const x = o.kept[k];
      if (obj(x) && /^[0-9a-f]{4}$/.test(x.c)) kept[k] = { c: x.c, d: DAY.test(x.d) ? x.d : '' };
    }
    if (Object.keys(kept).length) out.kept = kept;
  }
  if (o.okf) out.okf = 1;
  if (DAY.test(o.oky)) out.oky = o.oky;
  return out;
}

export const pick = (s) => clean(Object.fromEntries(FIELDS.map((k) => [k, s[k]])));

// ข้อความเดียวกันเสมอสำหรับข้อมูลเดียวกัน ไม่ขึ้นกับลำดับ key
export const canon = (v) =>
  JSON.stringify(v, (_, x) =>
    obj(x)
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map((k) => [k, x[k]]),
        )
      : x,
  );
export const same = (a, b) => canon(a) === canon(b);

// รวมแบบสามทาง: เทียบกับข้อมูลที่ sync ล่าสุด ใครเปลี่ยนใช้ของคนนั้น ถ้าเปลี่ยนทั้งคู่ให้ clash ตัดสิน
const three = (b, l, r, clash) => (same(l, r) ? l : same(l, b) ? r : same(r, b) ? l : clash(l, r));
const each = (b = {}, l = {}, r = {}, clash) => {
  const out = {};
  for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
    const v = three(b[k], l[k], r[k], (x, y) => (x === undefined ? y : y === undefined ? x : clash(x, y, b[k])));
    if (v !== undefined) out[k] = v;
  }
  return out;
};

const mergeDay = (l, r, b = { t: {} }) => {
  const mine = (x) => x;
  const out = {
    t: each(b.t, l.t, r.t, Math.min),
    lift: three(b.lift, l.lift, r.lift, mine),
    cof: three(b.cof, l.cof, r.cof, Math.max),
  };
  if (l.f || r.f) out.f = each(b.f, l.f, r.f, (x, y) => (y[1] > x[1] ? y : x));
  if (l.fm || r.fm) {
    const fm = each(b.fm, l.fm, r.fm, mine);
    if (Object.keys(fm).length) out.fm = fm;
  }
  if (l.r || r.r) out.r = each(b.r, l.r, r.r, Math.min);
  if (l.x || r.x) {
    const x = each(b.x, l.x, r.x, mine);
    if (Object.keys(x).length) out.x = x;
  }
  for (const k of ['c', 'mc', 'feel', 'off']) {
    const v = three(b[k], l[k], r[k], (x, y) => x ?? y);
    if (v !== undefined) out[k] = v;
  }
  return out;
};

// จำนวนของเหลือ: ถ้าทั้งสองเครื่องเติมของพร้อมกัน ให้บวกส่วนที่เติมของทั้งคู่
const mergeStock = (join) => (l, r, b) => {
  if (join) return r;
  if (b && [l, r].every((x) => x.at === b.at && x.d === b.d)) return { ...l, n: Math.max(0, l.n + r.n - b.n) };
  return r.d > l.d ? r : l;
};

const mergeLog = (b = [], l, r, join) => {
  const rest = b.map(canon);
  const extra = r.filter((x) => {
    const i = rest.indexOf(canon(x));
    if (i >= 0) rest.splice(i, 1);
    return i < 0;
  });
  const mine = new Set(l.map(canon));
  return [...l, ...extra.filter((x) => !join || !mine.has(canon(x)))].sort((x, y) =>
    x.d < y.d ? -1 : x.d > y.d ? 1 : 0,
  );
};

const mergeUse = (b, l, r) =>
  [...new Set([...b, ...l, ...r])].filter((i) => {
    const [x, y, z] = [b, l, r].map((a) => a.includes(i));
    return y === z ? y : y === x ? z : y;
  });

// ยกเลิกรายการแรกของวันแล้ววันนั้นจะหายไปทั้งวัน ถ้าอีกเครื่องจดเพิ่มในวันเดียวกัน
// ต้องมองว่าเป็น "วันว่าง" ไม่ใช่ "ไม่มีข้อมูล" ไม่อย่างนั้นของที่ยกเลิกจะกลับมา
const whole = (mine, other, base) => {
  const out = { ...mine.days };
  for (const [k, d] of Object.entries(base.days || {}))
    if (!out[k] && other.days[k] && !same(other.days[k], d)) out[k] = { t: {}, lift: false, cof: 0 };
  return out;
};

// base = null คือเพิ่งเชื่อมเครื่องครั้งแรก ค่าส่วนตัวที่ชนกันให้เชื่อข้อมูลเดิมที่อยู่ใน sync
export function merge(base, local, remote) {
  const join = !base;
  const b = base || {};
  const side = (l, r) => (join ? (r ?? l) : (l ?? r));
  const out = {
    start: three(b.start, local.start, remote.start, (x, y) => (x < y ? x : y)),
    days: each(b.days, whole(local, remote, b), whole(remote, local, b), mergeDay),
    stock: each(b.stock, local.stock, remote.stock, mergeStock(join)),
    log: mergeLog(b.log, local.log, remote.log, join),
  };
  for (const k of ['name', 'goal', 'kg', 'cm', 'okf', 'oky']) {
    const v = three(b[k], local[k], remote[k], k === 'oky' ? (x = '', y = '') => (x > y ? x : y) : side);
    if (v !== undefined) out[k] = v;
  }
  if (local.meds || remote.meds) out.meds = each(b.meds, local.meds, remote.meds, side);
  if (local.plan || remote.plan) out.plan = each(b.plan, local.plan, remote.plan, side);
  if (local.menu || remote.menu) out.menu = each(b.menu, local.menu, remote.menu, side);
  if (local.sop || remote.sop) out.sop = each(b.sop, local.sop, remote.sop, side);
  if (local.kept || remote.kept) out.kept = each(b.kept, local.kept, remote.kept, (x, y) => (y.d > x.d ? y : x));
  const ord = three(b.ord, local.ord, remote.ord, laterOrd);
  if (ord) out.ord = ord;
  // ของที่กรอกเองไม่เคยถูกลบ แค่เลิกใช้ เพื่อให้ประวัติเดิมยังมีชื่อ
  if (local.own || remote.own) out.own = { ...local.own, ...remote.own, ...each(b.own, local.own, remote.own, side) };
  const u = three(b.use, local.use, remote.use, (l, r) =>
    join || !l || !r || !b.use ? side(l, r) : mergeUse(b.use, l, r),
  );
  if (u !== undefined) out.use = u;
  return out;
}
