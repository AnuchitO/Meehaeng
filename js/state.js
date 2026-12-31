// ข้อมูลที่ sync และสำรองได้ พร้อมตรวจความถูกต้อง และรวมข้อมูลจากหลายเครื่อง
import { I, S } from './catalog.js';

const DAY = /^\d{4}-\d\d-\d\d$/;
const FIELDS = ['start', 'days', 'stock', 'log', 'use', 'name', 'goal', 'kg', 'cm', 'okf', 'oky'];
const known = (k) => typeof k === 'string' && !!S[k[0]] && Object.hasOwn(I, k.slice(1));
const num = (v, lo, hi) => (Number.isFinite(+v) && +v >= lo && +v <= hi ? +v : undefined);
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

function cleanDay(d) {
  const out = { t: {}, lift: !!d.lift, cof: num(d.cof, 0, 1e14) || 0 };
  for (const [k, v] of Object.entries(d.t)) if (known(k) && +v) out.t[k] = +v;
  if (Array.isArray(d.c) && d.c.every(known)) out.c = [...d.c];
  if (num(d.feel, 1, 5)) out.feel = Math.round(+d.feel);
  if (d.off) out.off = true;
  if (obj(d.f)) {
    out.f = {};
    for (const k of ['m', 'n', 'x', 'e']) {
      const z = d.f[k];
      if (Array.isArray(z) && num(z[0], 1, 3)) out.f[k] = [Math.round(+z[0]), +z[1] || 0];
    }
  }
  return out;
}

// คืนข้อมูลที่ตรวจแล้ว หรือ null ถ้าใช้ไม่ได้ ไม่เชื่อค่าใด ๆ ที่มาจากนอกเครื่อง
export function clean(o) {
  if (!obj(o) || !obj(o.days) || !DAY.test(o.start)) return null;
  const out = { start: o.start, days: {}, stock: {}, log: [] };
  for (const [k, d] of Object.entries(o.days)) {
    if (!DAY.test(k) || !obj(d) || !obj(d.t)) return null;
    out.days[k] = cleanDay(d);
  }
  for (const [i, q] of Object.entries(o.stock || {})) {
    if (!Object.hasOwn(I, i) || !obj(q)) continue;
    out.stock[i] = { n: +q.n || 0, at: +q.at || 0, d: DAY.test(q.d) ? q.d : '', e: !!q.e };
  }
  for (const x of Array.isArray(o.log) ? o.log : []) {
    if (!obj(x) || !obj(x.q) || !DAY.test(x.d)) continue;
    const q = {};
    for (const [i, n] of Object.entries(x.q)) if (Object.hasOwn(I, i)) q[i] = +n || 0;
    out.log.push(x.auto ? { d: x.d, q, auto: 1 } : { d: x.d, q });
  }
  if (Array.isArray(o.use)) out.use = o.use.filter((i) => Object.hasOwn(I, i));
  if (typeof o.name === 'string' && o.name) out.name = o.name.slice(0, 20);
  if (o.goal === 'keep' || o.goal === 'grow') out.goal = o.goal;
  if (num(o.kg, 30, 200)) out.kg = +o.kg;
  if (num(o.cm, 120, 220)) out.cm = +o.cm;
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
  for (const k of ['c', 'feel', 'off']) {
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
  Object.keys(I).filter((i) => {
    const [x, y, z] = [b, l, r].map((a) => a.includes(i));
    return y === z ? y : y === x ? z : y;
  });

// base = null คือเพิ่งเชื่อมเครื่องครั้งแรก ค่าส่วนตัวที่ชนกันให้เชื่อข้อมูลเดิมที่อยู่ใน sync
export function merge(base, local, remote) {
  const join = !base;
  const b = base || {};
  const side = (l, r) => (join ? (r ?? l) : (l ?? r));
  const out = {
    start: local.start < remote.start ? local.start : remote.start,
    days: each(b.days, local.days, remote.days, mergeDay),
    stock: each(b.stock, local.stock, remote.stock, mergeStock(join)),
    log: mergeLog(b.log, local.log, remote.log, join),
  };
  for (const k of ['name', 'goal', 'kg', 'cm', 'okf', 'oky']) {
    const v = three(b[k], local[k], remote[k], k === 'oky' ? (x = '', y = '') => (x > y ? x : y) : side);
    if (v !== undefined) out[k] = v;
  }
  const u = three(b.use, local.use, remote.use, (l, r) =>
    join || !l || !r || !b.use ? side(l, r) : mergeUse(b.use, l, r),
  );
  if (u !== undefined) out.use = u;
  return out;
}
