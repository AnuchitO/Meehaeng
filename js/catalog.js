// รายการอาหารเสริมที่แอปรู้จัก และช่วงเวลาที่กิน
// u = จำนวนเม็ดต่อครั้ง, box = จำนวนต่อแพ็ก, full = ค่าเริ่มต้น, per = ใช้ต่อวัน, pr = ราคาต่อแพ็ก (0 = ไม่ทราบ)
export const I = {
  p: {
    n: 'โปรตีน',
    d: '1 ช้อน',
    u: 1,
    pg: '1 กระป๋อง 900 กรัม 45 ช้อน ช้อนละ 20 กรัม',
    pk: 'กระป๋อง',
    pr: 2300,
    box: 45,
    full: 45,
    per: 2,
    unit: 'ช้อน',
    re: /โปรตีน|โพรตีน|protein|เวย์/g,
  },
  dx: {
    n: 'Double X',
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
    d: '1 ซอง',
    u: 1,
    pg: '1 กล่อง 30 ซอง',
    pk: 'กล่อง',
    pr: 0,
    box: 30,
    full: 30,
    per: 1,
    unit: 'ซอง',
    re: /โพร?ไบโอติก|โปรไบโอติก|probiotics?/g,
  },
  z: { n: 'Zinc 15 mg', d: '1 เม็ด ไม่บังคับ', u: 1, full: null, unit: 'เม็ด', re: /zinc|ซิงค์|ซิงก์|สังกะสี/g },
  k: {
    n: 'BodyKey',
    d: '1 ซอง ไม่บังคับ',
    u: 1,
    pg: '1 กล่อง 14 ซอง ซองละ 51 กรัม รวม 714 กรัม',
    pk: 'กล่อง',
    pr: 1700,
    box: 14,
    full: 14,
    unit: 'ซอง',
    re: /body\s*key|บอดี้\s*คีย์/g,
  },
};

// รายการที่ผู้ใช้มีจริง ถ้ายังไม่เคยเลือกจะใช้ชุดตั้งต้น
let used = null;
export const setUsed = (ids) => {
  used = Array.isArray(ids) ? ids : null;
};
export const uses = (id) => (used ? used.includes(id) : id !== 'q');

const slot = (n, t, daily, extra) => ({
  n,
  t,
  all: [...daily, ...extra],
  get core() {
    return daily.filter(uses);
  },
  get opt() {
    return extra.filter(uses);
  },
});
export const S = {
  m: slot('เช้า', '09:00–10:00', ['p', 'dx', 'c', 'b', 'o', 'q'], []),
  n: slot('บ่าย', '13:00–14:00', ['dx'], ['z']),
  e: slot('เย็น', '18:30–19:30', ['p'], ['k']),
};
export const CORE = () => Object.keys(S).flatMap((k) => S[k].core.map((i) => k + i));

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
