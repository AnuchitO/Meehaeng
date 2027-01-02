// รอบสั่งของตาม SOP Nutrilite Flex (เงื่อนไขจาก amway.co.th/landing/sop-flex-info ตรวจ 2 ม.ค. 2570)
//   1 ผลิตภัณฑ์ = 1 SOP ซื้อ 1 ชิ้นทุกเดือนปฏิทิน ครั้งที่ 6 ลด 40% ถ้าเดือนไหนไม่ซื้อ โปรแกรมของตัวนั้นหยุด
// โปรแกรม 11 เดือน: เดือนที่ 11 ซื้อ 1 ฟรี 1  โปรแกรม 60 วัน: เฉพาะ Double X แพ็ก 2 กล่อง ครั้งที่ 6 ลด 40%
// เดือนเก็บเป็น 'YYYY-MM'  sop = { รหัสสินค้า: 'เดือนแรก' หรือ 'เดือนแรก/11' หรือ 'เดือนแรก/60' }  ord = { m เดือน, q จำนวน, in ของถึงแล้ว }
export const PROG = {
  6: { n: '6 เดือน', times: 6, every: 1 },
  11: { n: '11 เดือน', times: 11, every: 1 },
  60: { n: 'ทุก 60 วัน', times: 6, every: 2 },
};
export const OFF = 0.4,
  PAIR = 4486, // ราคา Double X 2 กล่อง
  LEAD = 5; // เผื่อสั่งต้นเดือนถัดไปแล้วของถึงวันที่ 5

const MON = /^\d{4}-(0[1-9]|1[0-2])$/;
const n = (m) => +m.slice(0, 4) * 12 + +m.slice(5) - 1;
export const addMonth = (m, k) => {
  const t = n(m) + k;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};
const days = (a, b) => Math.round((Date.parse(b + 'T12:00Z') - Date.parse(a + 'T12:00Z')) / 864e5);
export const lastDay = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10);

// สถานะของโปรแกรมในรอบเดือน m
//   k = ครั้งที่ของรอบนี้ (0 = รอบนี้ไม่ต้องสั่ง) done = สั่งไปแล้วกี่ครั้งก่อนรอบนี้ next = เดือนที่ต้องสั่งครั้งถัดไป
export function progOf(v, m) {
  if (!v) return null;
  const start = v.slice(0, 7),
    type = v.slice(8) || '6',
    { times, every } = PROG[type],
    gap = n(m) - n(start),
    past = gap <= 0 ? 0 : Math.ceil(gap / every),
    over = past >= times;
  return {
    start,
    type,
    times,
    over,
    done: Math.min(times, past),
    k: gap >= 0 && !over && gap % every === 0 ? past + 1 : 0,
    next: over ? '' : addMonth(start, past * every),
    last: addMonth(start, (times - 1) * every),
  };
}
export const turn = (v, m) => progOf(v, m)?.k || 0;
// จำนวนกล่องที่ได้จากสิทธิ์ SOP 1 ครั้ง
export const unitsOf = (v, m) => {
  const p = progOf(v, m);
  return !p?.k ? 0 : p.type === '60' || (p.type === '11' && p.k === p.times) ? 2 : 1;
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
    q[i] = Math.max(unitsOf(sop[i], m), need[i]);
  }
  return { q, need };
}
// ราคารวมของ count กล่อง ส่วนลดใช้กับชิ้นที่เป็น SOP เท่านั้น ที่ซื้อเพิ่มคิดราคาเต็ม
export function costOf(price, count, v, m) {
  const u = unitsOf(v, m);
  if (!u || count < u) return price * count;
  const { type, k, times } = progOf(v, m),
    unit = type === '60' ? PAIR : price;
  return Math.round(unit * (type !== '11' && k === times ? 1 - OFF : 1) + price * (count - u));
}
// เตือนให้สั่ง 2 ครั้ง: ก่อนหมดเดือน 5 วัน และ 1 วัน ตอน 19:00
export function sopBells(m, now) {
  const end = lastDay(m);
  return [5, 1]
    .map((b) => {
      const d = new Date(end + 'T19:00');
      d.setDate(d.getDate() - b);
      return { kind: 'sop', t: +d, title: 'รอบ SOP เดือนนี้', body: `ยังไม่ได้กดสั่งแล้ว เหลือถึงวันที่ ${+end.slice(8)}` };
    })
    .filter((x) => x.t > now + 6e4 && x.t < now + 14 * 864e5);
}

const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export const cleanSop = (o, has) =>
  obj(o)
    ? Object.fromEntries(
        Object.entries(o).filter(
          ([i, v]) =>
            has(i) &&
            typeof v === 'string' &&
            (i === 'dx' ? /^.{7}(\/(11|60))?$/ : /^.{7}(\/11)?$/).test(v) &&
            MON.test(v.slice(0, 7)),
        ),
      )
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
