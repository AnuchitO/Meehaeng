import { cleanNu } from './food.js';

// รายการอาหารเสริมที่แอปรู้จัก และช่วงเวลาที่กิน
// mix = น้ำที่ใช้ผสมต่อ 1 ครั้ง ตามหน้าสินค้าของ Amway ประเทศไทย (ตรวจ 1 ม.ค. 2570)
// eat = กินกับข้าวยังไง: n กินได้เลย, w พร้อมข้าว, a หลังข้าว, tip = รายละเอียดเพิ่ม (ตรวจ 1 ม.ค. 2570)
//   o, b: ข่าวเปิดตัวของ Amway ประเทศไทย "พร้อมมื้ออาหาร"  c, q, k: หน้าสินค้า Amway มาเลเซีย/สิงคโปร์/สหราชอาณาจักร
//   z: Mayo Clinic  p, dx: หลักทั่วไปของโปรตีนผงและวิตามินรวม หน้าสินค้าไม่ได้ระบุ
// u = จำนวนเม็ดต่อครั้ง, box = จำนวนต่อแพ็ก, full = ค่าเริ่มต้น, per = ใช้ต่อวัน, pr = ราคาต่อแพ็ก (0 = ไม่ทราบ)
export const I = {
  p: {
    n: 'โปรตีน',
    eat: 'n',
    tip: 'กินพร้อมข้าวหรือระหว่างมื้อก็ได้',
    d: '1 ช้อน',
    u: 1,
    pg: '1 กระป๋อง 900 กรัม 45 ช้อน ช้อนละ 20 กรัม',
    pk: 'กระป๋อง',
    pr: 2300,
    box: 45,
    full: 45,
    per: 2,
    unit: 'ช้อน',
    // ช้อนแบบใหม่ 20 กรัม: 2 ช้อนใช้น้ำเย็น 400 มล.
    mix: { ml: 200, water: 'น้ำเย็น', how: 'เขย่าให้เข้ากัน' },
    re: /โปรตีน|โพรตีน|protein|เวย์/g,
  },
  dx: {
    n: 'Double X',
    eat: 'w',
    tip: 'มีวิตามินที่ละลายในไขมัน กินกับข้าวดูดซึมดีกว่า',
    d: '3 เม็ด',
    u: 3,
    pg: '1 กล่อง 186 เม็ด ฟอยล์ทอง เงิน เขียว สีละ 62 เม็ด',
    pk: 'กล่อง',
    pr: 2364,
    box: 186,
    full: 186,
    per: 6,
    unit: 'เม็ด',
    re: /double\s*x|ดับเบิ้?ล\s*เอ็?กซ์|\bdx\b/g,
  },
  c: {
    n: 'Bio C Plus',
    eat: 'a',
    tip: 'ถ้ายังไม่ได้กินข้าวก็กินได้ กลืนทั้งเม็ด อย่าเคี้ยวหรือหัก',
    d: '1 เม็ด',
    u: 1,
    pg: '1 ขวด 60 เม็ด',
    pk: 'ขวด',
    pr: 990,
    box: 60,
    full: 60,
    per: 1,
    unit: 'เม็ด',
    re: /ไบโอ\s*ซี|วิตามิน\s*ซี|วิตซี|bio\s*c|vitamin\s*c/g,
  },
  b: {
    n: 'Vitamin B',
    eat: 'w',
    tip: 'กินระหว่างมื้อหรือพอกินข้าวเสร็จก็ได้',
    d: '1 เม็ด',
    u: 1,
    pg: '1 ขวด 60 เม็ด',
    pk: 'ขวด',
    pr: 527,
    box: 60,
    full: 60,
    per: 1,
    unit: 'เม็ด',
    re: /วิตามิน\s*บี|วิตบี|บีพลัส|บีรวม|vitamin\s*b/g,
  },
  o: {
    n: 'Triple Omega',
    eat: 'w',
    tip: 'มื้อที่มีไขมันบ้าง เช่น ไข่ จะดูดซึมดีกว่า',
    d: '1 แคปซูล',
    u: 1,
    pg: '1 ขวด 30 แคปซูล',
    pk: 'ขวด',
    pr: 975,
    box: 30,
    full: 60,
    per: 1,
    unit: 'แคปซูล',
    re: /โอเมก้า|omega|น้ำมันปลา/g,
  },
  q: {
    n: 'Probiotic',
    eat: 'n',
    tip: 'กินเวลาไหนก็ได้ แต่อย่ากินกับของร้อน',
    d: '1 ซอง',
    u: 1,
    pg: '1 กล่อง 30 ซอง',
    pk: 'กล่อง',
    pr: 1650,
    box: 30,
    full: 30,
    per: 1,
    unit: 'ซอง',
    mix: { ml: 150, water: 'น้ำอุณหภูมิห้อง', how: 'ดื่มภายใน 5 นาที ห้ามใช้น้ำร้อน หรือเทใส่ปากได้เลย' },
    re: /โพร?ไบโอติก|โปรไบโอติก|probiotics?/g,
  },
  z: {
    n: 'Zinc 15 mg',
    eat: 'a',
    gap: '2 ชม.',
    tip: 'เว้นจากข้าวประมาณ 2 ชม. ดูดซึมดีที่สุด ถ้าคลื่นไส้ให้กินพร้อมข้าวแทน',
    d: '1 เม็ด',
    u: 1,
    full: null,
    unit: 'เม็ด',
    re: /zinc|ซิงค์|ซิงก์|สังกะสี/g,
  },
  k: {
    n: 'BodyKey',
    eat: 'n',
    tip: 'ใช้แทนมื้ออาหารได้ 1 มื้อ',
    d: '1 ซอง',
    u: 1,
    pg: '1 กล่อง 14 ซอง ซองละ 51 กรัม รวม 714 กรัม',
    pk: 'กล่อง',
    pr: 1700,
    box: 14,
    full: 14,
    unit: 'ซอง',
    mix: { ml: 250, water: 'น้ำ', how: 'คนให้เข้ากัน แล้วดื่มทันที' },
    re: /body\s*key|บอดี้\s*คีย์/g,
  },
};

export const EAT = { n: 'กินได้เลย', w: 'พร้อมข้าว', a: 'หลังข้าว' };

// รายการที่ผู้ใช้มีจริง ถ้ายังไม่เคยเลือกจะใช้ชุดตั้งต้น
let used = null;
export const setUsed = (ids) => {
  used = Array.isArray(ids) ? ids : null;
};
export const uses = (id) => (used ? used.includes(id) : id !== 'q' && !isOwn(id));

// อาหารเสริมที่ผู้ใช้กรอกเอง id ขึ้นต้นด้วย x เก็บแยกจากรายการในแอป
// หน่วย: ชื่อแพ็กที่ใส่หน่วยนั้น ผู้ใช้พิมพ์หน่วยอื่นเองได้ ซึ่งจะนับเป็นแพ็ก
export const UNITS = {
  เม็ด: 'ขวด',
  แคปซูล: 'ขวด',
  ซอง: 'กล่อง',
  ช้อน: 'กระป๋อง',
  กระป๋อง: 'แพ็ก',
  ชิ้น: 'แพ็ก',
  ฟอง: 'แผง',
  ลูก: 'แพ็ก',
  แผ่น: 'ห่อ',
  ถ้วย: 'แพ็ก',
  กล่อง: 'แพ็ก',
  ขวด: 'แพ็ก',
  ถุง: 'แพ็ก',
  แก้ว: 'แพ็ก',
  กรัม: 'ถุง',
  'มล.': 'ขวด',
  ลิตร: 'ขวด',
};
export const SUP_UNITS = ['เม็ด', 'แคปซูล', 'ซอง', 'ช้อน', 'มล.'];
const SMALL = ['ซอง', 'ช้อน', 'กรัม', 'มล.', 'ลิตร'];
export const FOOD_UNITS = [...Object.keys(UNITS).filter((u) => ![...SMALL, 'เม็ด', 'แคปซูล'].includes(u)), ...SMALL];
export const packName = (unit) => (Object.hasOwn(UNITS, unit) ? UNITS[unit] : 'แพ็ก');
// แตะ + หรือ − ครั้งหนึ่งเปลี่ยนเท่าไร: เม็ดและซองนับเต็ม ของแบ่งกินได้ทีละครึ่ง ของตวงทีละน้อย
const WHOLE = ['เม็ด', 'แคปซูล', 'ซอง', 'กรัม', 'มล.'];
export const stepOf = (unit, u = 1) =>
  unit === 'กรัม'
    ? Math.min(10, u)
    : unit === 'มล.'
      ? Math.min(50, u)
      : unit === 'ลิตร'
        ? 0.1
        : WHOLE.includes(unit)
          ? 1
          : 0.5;
export const round2 = (n) => Math.round(n * 100) / 100;
export const half = (n) => (n % 1 === 0.5 ? `${Math.floor(n) || ''}½` : String(round2(n)));
// ของที่เป็นผงเท่านั้นที่ต้องผสม
export const MIXED = ['ซอง', 'ช้อน'];
export const isOwn = (id) => /^x[a-z0-9]{1,12}$/.test(id);
const whole = (v, lo, hi) => (Number.isInteger(+v) && +v >= lo && +v <= hi ? +v : null);
const amount = (v, unit, hi) => (WHOLE.includes(unit) ? whole(v, 1, hi) : +v >= 0.01 && +v <= hi ? round2(+v) : null);
// ชื่อถูกนำไปแสดงใน HTML จึงตัดอักขระที่เป็นโค้ดได้ออกตั้งแต่ต้น
export const plainName = (t) =>
  String(t)
    .replace(/[<>"`&]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 30)
    .trim();
// ช่วงเวลาของวัน เรียงตามเวลา a = วันนั้นต้องกิน แต่ยังไม่กำหนดว่าเวลาไหน
export const SLOTS = ['m', 'l', 'n', 'e'];
export const ORDER = 'mlnea';
export function cleanOwn(all) {
  const out = {};
  for (const [id, o] of Object.entries(all || {})) {
    if (!isOwn(id) || !o || typeof o.n !== 'string') continue;
    const n = plainName(o.n);
    const w = SLOTS.filter((k) => Array.isArray(o.w) && o.w.includes(k));
    const unit = typeof o.unit === 'string' ? plainName(o.unit).slice(0, 12) : '';
    const u = amount(o.u, unit, ['กรัม', 'มล.'].includes(unit) ? 5000 : 50);
    // ของกิน (f) ไม่อยู่ในแผนประจำวัน จดเมื่อกินจริง จึงไม่มีช่วงเวลา
    if (!n || (!o.f && !w.length) || !u || !unit) continue;
    out[id] = { n, u, unit, w: o.f ? [] : w, box: amount(o.box, unit, 9999) || 0 };
    if (o.f) {
      out[id].f = 1;
      const pro = round2(Math.min(200, Math.max(0, +o.pro || 0)));
      if (pro) out[id].pro = pro;
      const nu = cleanNu(o.nu);
      if (nu) out[id].nu = nu;
    }
    const ml = !o.f && MIXED.includes(unit) && whole(o.ml, 1, 3000);
    if (ml) out[id].ml = ml;
  }
  return out;
}
export const setOwn = (all) => {
  for (const id of Object.keys(I)) if (isOwn(id)) delete I[id];
  for (const [id, o] of Object.entries(cleanOwn(all))) {
    // ซื้อทีละ 1 หน่วย ก็เรียกตามหน่วยนั้นเลย ไม่ต้องพูดว่าแพ็ก
    const pk = o.box === 1 && o.f ? o.unit : packName(o.unit);
    I[id] = {
      ...o,
      d: `${half(o.u)} ${o.unit}`,
      pk,
      pg: o.box ? `1 ${pk} ${o.box} ${o.unit}` : '',
      pr: 0,
      full: o.box || null,
      per: o.u * o.w.length,
      ...(o.ml ? { mix: { ml: o.ml, water: 'น้ำ', how: '' } } : {}),
      re: new RegExp(o.n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'),
    };
  }
};
// แผนของแต่ละตัว: w = ช่วงเวลา, q = บ่อยแค่ไหน 1 ทุกวัน, 2 วันเว้นวันนับจาก s, 'd' เฉพาะวันใน d (0 = อาทิตย์), 'l' เฉพาะวันเวท
const BASE = {
  p: { w: ['m', 'e'], q: 1 },
  dx: { w: ['m', 'n'], q: 1 },
  c: { w: ['m'], q: 1 },
  b: { w: ['m'], q: 1 },
  o: { w: ['m'], q: 1 },
  q: { w: ['m'], q: 1 },
  z: { w: ['n'], q: 'l' },
  k: { w: ['e'], q: 'l' },
};
const NONE = { w: [], q: 1 };
const DATE = /^\d{4}-\d\d-\d\d$/;
export function cleanPlan(all, has = () => true) {
  const out = {};
  for (const [id, r] of Object.entries(all && typeof all === 'object' && !Array.isArray(all) ? all : {})) {
    if (!has(id) || !r || !Array.isArray(r.w)) continue;
    const w = r.w.includes('a') ? ['a'] : SLOTS.filter((k) => r.w.includes(k));
    if (r.q === 2 && DATE.test(r.s)) out[id] = { w, q: 2, s: r.s };
    else if (r.q === 'd' && Array.isArray(r.d)) {
      const d = [0, 1, 2, 3, 4, 5, 6].filter((x) => r.d.includes(x));
      if (d.length) out[id] = { w, q: 'd', d };
    } else if (r.q === 1 || r.q === 'l') out[id] = { w, q: r.q };
  }
  return out;
}
let plans = {},
  ctx = '';
export const ruleOf = (id) => {
  if (!I[id] || I[id].f) return NONE;
  return plans[id] || BASE[id] || { w: I[id].w || [], q: 1 };
};
const utc = (date) => Date.parse(date + 'T00:00Z');
// วันนั้นตรงกับแผนของตัวนี้ไหม วันเวทไม่นับ เพราะแผนรู้ล่วงหน้าไม่ได้
export const dueOn = (id, date) => {
  const r = ruleOf(id);
  if (!r.w.length || r.q === 'l') return false;
  if (r.q === 2) return date >= r.s && ((utc(date) - utc(r.s)) / 864e5) % 2 === 0;
  return r.q !== 'd' || r.d.includes(new Date(utc(date)).getUTCDay());
};
// เรียกหลัง setOwn ทุกครั้ง เพราะจำนวนที่ใช้ต่อวันขึ้นกับแผน
export const setPlan = (all, today) => {
  plans = cleanPlan(all, (id) => Object.hasOwn(I, id));
  ctx = today;
  for (const id of Object.keys(I)) {
    const r = ruleOf(id);
    if (!I[id].f) I[id].per = I[id].u * r.w.length * { 1: 1, 2: 0.5, d: (r.d?.length || 0) / 7, l: 0 }[r.q];
  }
};
const inSlot = (k) => Object.keys(I).filter((id) => uses(id) && ruleOf(id).w.includes(k));
const slot = (k, n, t) => ({
  n,
  t,
  get core() {
    return inSlot(k).filter((id) => dueOn(id, ctx || '9999-12-31'));
  },
  get opt() {
    return inSlot(k).filter((id) => ruleOf(id).q === 'l');
  },
});
export const S = {
  m: slot('m', 'เช้า', '09:00–10:00'),
  l: slot('l', 'สาย', '11:00–12:00'),
  n: slot('n', 'บ่าย', '13:00–14:00'),
  e: slot('e', 'เย็น', '18:30–19:30'),
};
// ไม่ใช่แท็บ จึงไม่โผล่ตอนวนทุกช่วง แต่ยังเรียก S.a ได้
Object.defineProperty(S, 'a', { value: slot('a', 'ไม่กำหนดเวลา', ''), enumerable: false });
export const byOrder = (keys) => {
  const ids = Object.keys(I);
  return [...new Set(keys)].sort(
    (a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]) || ids.indexOf(a.slice(1)) - ids.indexOf(b.slice(1)),
  );
};
export const CORE = (date = ctx || '9999-12-31') =>
  [...ORDER].flatMap((k) =>
    inSlot(k)
      .filter((id) => dueOn(id, date))
      .map((id) => k + id),
  );

// วันที่จดไว้ก่อนมีการเลือกรายการ นับด้วยชุดเดิม 7 อย่าง
export const LEGACY = ['mp', 'mdx', 'mc', 'mb', 'mo', 'ndx', 'ep'];
export const coreOf = (d) => d.c || (Object.keys(d.t).length ? LEGACY : CORE());
// ยาของวันนั้น (ดู meds.js) นับเป็นอย่างละ 1 ขั้นเหมือนกัน
let doses = [];
export const setDoses = (keys) => {
  doses = keys;
};
export const medsOf = (d) => d.mc || (Object.keys(d.t).length ? [] : doses);
export const total = (d) => coreOf(d).filter((k) => d.t[k]).length + medsOf(d).filter((k) => d.r?.[k]).length;
export const goalOf = (d) => coreOf(d).length + medsOf(d).length;
export const isFull = (d) => goalOf(d) > 0 && total(d) === goalOf(d);

// ขั้นของต้นไม้ 0–8 ครบทุกอย่าง = ออกดอกเสมอ ไม่ว่าจะกินวันละกี่อย่าง
export const stage = (n, N) => {
  if (!N || !n) return 0;
  if (n >= N) return 8;
  return N === 7 || N === 8 ? n : Math.max(1, Math.round((n / N) * 7));
};

// ช่วงเวลาตามนาฬิกา: ก่อนเที่ยง = เช้า, ก่อนห้าโมงเย็น = บ่าย, หลังจากนั้น = เย็น
export const slotAt = (d = new Date()) => (d.getHours() < 12 ? 'm' : d.getHours() < 17 ? 'n' : 'e');
