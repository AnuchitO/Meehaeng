// สารอาหารของของกิน เก็บเป็นปริมาณจริงต่อการกินหนึ่งครั้ง
import { round2 } from './catalog.js';

// ชื่อ หน่วย ค่ามากสุดที่รับ และเพดานต่อวันที่ใช้เทียบ
// ไขมัน คาร์บ โซเดียม: ค่าอ้างอิงบนฉลากไทย (ประกาศ สธ. 445) น้ำตาล: ไม่เกิน 10% ของพลังงาน (WHO)
export const MAC = {
  kc: ['พลังงาน', 'กิโลแคลอรี', 5000, 2000],
  fat: ['ไขมัน', 'กรัม', 300, 65],
  carb: ['คาร์บ', 'กรัม', 600, 300],
  sug: ['น้ำตาล', 'กรัม', 300, 50],
  na: ['โซเดียม', 'มก.', 20000, 2000],
};
// 100% ต่อวันบนฉลากไทย (ประกาศ สธ. 445 พ.ศ. 2566 บัญชี 3) หน่วยเดียวกับตารางในหน้าสารอาหาร
export const RDI = {
  va: 800,
  vc: 100,
  vd: 15,
  ve: 9,
  b1: 1.2,
  b2: 1.2,
  ni: 15,
  b6: 1.3,
  fo: 400,
  b12: 2.4,
  bi: 30,
  pa: 5,
  ca: 1000,
  fe: 22,
  mg: 310,
  zn: 11,
  io: 150,
  se: 60,
};
export const KEYS = [...Object.keys(MAC), ...Object.keys(RDI), 'om'];
const most = (k) => MAC[k]?.[2] || (k === 'om' ? 10000 : RDI[k] * 20);

export function cleanNu(o) {
  if (!o || typeof o !== 'object') return null;
  const out = {};
  for (const k of KEYS) {
    const v = o[k];
    if (typeof v === 'number' && v >= 0 && v <= most(k) && (v > 0 || k in MAC)) out[k] = round2(v);
  }
  return Object.keys(out).length ? out : null;
}
export const times = (nu, n) => Object.fromEntries(Object.entries(nu || {}).map(([k, v]) => [k, round2(v * n)]));
export const sum = (list) => {
  const out = {};
  for (const nu of list) for (const [k, v] of Object.entries(nu || {})) out[k] = round2((out[k] || 0) + v);
  return out;
};

// ของสดที่ไม่มีฉลาก ค่าเฉลี่ยต่อ 1 หน่วย ตามตารางอาหารทั่วไป ใช้เป็นค่าประมาณ
// prettier-ignore
export const COMMON = [
  ['ไข่ต้ม', 'ฟอง', 6.3, { kc: 78, fat: 5.3, carb: 0.6, sug: 0.6, na: 62, va: 75, vd: 1.1, b2: 0.26, b12: 0.56, fo: 22, fe: 0.6, zn: 0.5, se: 15.4 }],
  ['ไข่ดาว', 'ฟอง', 6.3, { kc: 90, fat: 6.8, carb: 0.4, sug: 0.2, na: 95, va: 101, vd: 1, b2: 0.23, b12: 0.45, fo: 23, fe: 0.9, zn: 0.6, se: 15 }],
  ['ข้าวสวย', 'ทัพพี', 1.6, { kc: 78, fat: 0.2, carb: 16.9, sug: 0, na: 1 }],
  ['อกไก่', '100 กรัม', 31, { kc: 165, fat: 3.6, carb: 0, sug: 0, na: 74, ni: 13.7, b6: 0.6, b12: 0.34, zn: 1, se: 27.6 }],
  ['หมูเนื้อแดง', '100 กรัม', 26, { kc: 143, fat: 3.5, carb: 0, sug: 0, na: 57, b1: 0.95, ni: 7.4, b6: 0.74, b12: 0.6, zn: 2.4, se: 38 }],
  ['แซลมอน', '100 กรัม', 22, { kc: 206, fat: 12.4, carb: 0, sug: 0, na: 61, vd: 13, ni: 8, b6: 0.65, b12: 2.8, se: 41, om: 2100 }],
  ['กล้วยหอม', 'ลูก', 1.3, { kc: 105, fat: 0.4, carb: 27, sug: 14.4, na: 1, vc: 10, b6: 0.43, mg: 32 }],
  ['ส้ม', 'ลูก', 1.2, { kc: 62, fat: 0.2, carb: 15.4, sug: 12.2, na: 0, vc: 70, fo: 39, ca: 52 }],
  ['แอปเปิล', 'ลูก', 0.5, { kc: 95, fat: 0.3, carb: 25, sug: 19, na: 2, vc: 8 }],
  ['ฝรั่ง', '100 กรัม', 2.6, { kc: 68, fat: 1, carb: 14.3, sug: 8.9, na: 2, vc: 228, fo: 49 }],
  ['นมจืด', 'กล่อง', 6.5, { kc: 126, fat: 6.7, carb: 9.9, sug: 9.9, na: 89, ca: 233, b2: 0.35, b12: 0.93 }],
  ['ขนมปังโฮลวีต', 'แผ่น', 4, { kc: 81, fat: 1.1, carb: 13.8, sug: 1.4, na: 146 }],
  ['มันหวาน', '100 กรัม', 2, { kc: 90, fat: 0.2, carb: 20.7, sug: 6.5, na: 36, va: 961, vc: 20 }],
  ['อัลมอนด์', 'กำมือ', 6, { kc: 164, fat: 14.2, carb: 6.1, sug: 1.2, na: 0, ve: 7.3, mg: 76, ca: 76 }],
  ['เต้าหู้แข็ง', '100 กรัม', 17, { kc: 144, fat: 8.7, carb: 2.8, sug: 0.6, na: 14 }],
].map(([n, unit, pro, nu]) => ({ n, unit, pro, nu }));
