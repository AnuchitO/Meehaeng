// รอบสั่งของตาม SOP Nutrilite Flex (เงื่อนไขจาก amway.co.th/landing/sop-flex-info ตรวจ 2 ม.ค. 2570)
//   1 ผลิตภัณฑ์ = 1 SOP ซื้อ 1 ชิ้นทุกเดือนปฏิทิน ครั้งที่ 6 ลด 40% ถ้าเดือนไหนไม่ซื้อ โปรแกรมของตัวนั้นหยุด
// เดือนเก็บเป็น 'YYYY-MM'  sop = { รหัสสินค้า: เดือนแรก }  ord = { m เดือน, q จำนวน, in ของถึงแล้ว }
export const TIMES = 6,
  OFF = 0.4,
  LEAD = 5; // เผื่อสั่งต้นเดือนถัดไปแล้วของถึงวันที่ 5

const MON = /^\d{4}-(0[1-9]|1[0-2])$/;
const n = (m) => +m.slice(0, 4) * 12 + +m.slice(5) - 1;
export const addMonth = (m, k) => {
  const t = n(m) + k;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};
const days = (a, b) => Math.round((Date.parse(b + 'T12:00Z') - Date.parse(a + 'T12:00Z')) / 864e5);
export const lastDay = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10);

// ครั้งที่เท่าไรของโปรแกรม 0 = ไม่มี SOP หรือครบ 6 ครั้งแล้ว
export const turn = (start, m) => {
  const k = start ? n(m) - n(start) + 1 : 0;
  return k >= 1 && k <= TIMES ? k : 0;
};
// รอบที่ต้องดูตอนนี้ sent = สั่งแล้วแต่ของยังไม่ถึง open = เข้าเดือนนั้นแล้ว
export function roundOf(today, ord) {
  const now = today.slice(0, 7);
  if (ord && !ord.in) return { m: ord.m, sent: true, open: true };
  const m = ord && ord.m >= now ? addMonth(ord.m, 1) : now;
  return { m, sent: false, open: m === now };
}
// items: [{ i, box, per, left }] คืน need = ต้องซื้อเพื่อให้พอกิน และ q = จำนวนที่ควรสั่งเมื่อรวม SOP
export function roundNeed(items, { m, today, wait = 0, sop = {} }) {
  const span = Math.max(0, days(today, `${addMonth(m, 1)}-0${LEAD}`) - wait),
    q = {},
    need = {};
  for (const { i, box, per, left } of items) {
    need[i] = per ? Math.ceil(Math.max(0, per * span - (left || 0)) / box - 1e-9) || 0 : 0;
    q[i] = Math.max(turn(sop[i], m) ? 1 : 0, need[i]);
  }
  return { q, need };
}
// ราคาครั้งที่ 6 ลดเฉพาะชิ้นที่เป็น SOP
export const costOf = (price, count, k) => Math.round(price * (count - (k === TIMES && count > 0 ? OFF : 0)));

const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export const cleanSop = (o, has) =>
  obj(o)
    ? Object.fromEntries(Object.entries(o).filter(([i, m]) => has(i) && typeof m === 'string' && MON.test(m)))
    : {};
export function cleanOrd(o, has) {
  if (!obj(o) || typeof o.m !== 'string' || !MON.test(o.m)) return null;
  const q = {};
  for (const [i, k] of Object.entries(obj(o.q) ? o.q : {}))
    if (has(i) && Number.isInteger(k) && k > 0 && k <= 9) q[i] = k;
  return { m: o.m, q, ...(o.in && { in: 1 }) };
}
// สองเครื่องกดไม่เหมือนกัน: ใช้รอบที่ใหม่กว่า ถ้ารอบเดียวกันใช้อันที่ของถึงแล้ว
export const laterOrd = (a, b) => {
  if (!a || !b) return a || b;
  return a.m !== b.m ? (a.m > b.m ? a : b) : b.in && !a.in ? b : a;
};
