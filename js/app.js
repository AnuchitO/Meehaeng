import {
  EAT,
  FOOD_UNITS,
  SUP_UNITS,
  packName,
  round2,
  I,
  S,
  CORE,
  ORDER,
  byOrder,
  cleanOwn,
  dueOn,
  ruleOf,
  setPlan,
  LEGACY,
  coreOf,
  goalOf,
  isFull,
  isOwn,
  half,
  MIXED,
  plainName,
  stepOf,
  medsOf,
  setDoses,
  setOwn,
  setUsed,
  slotAt,
  stage,
  total,
  uses,
} from './catalog.js';
import { COMMON, MAC, RDI, sum, times } from './food.js';
import { lock, store } from './lock.js';
import { MOST, PICKS, baseDish, cleanDish, picOf, stepDish, sumDish } from './dish.js';
import {
  ATE as FF,
  MEAL_AT as FT,
  NU,
  extras,
  foodNu,
  isMeal,
  mealP,
  nuOf,
  proOf,
  proteinDay,
  replanDay,
  settleDay,
  shiftDay,
  slotOf,
  xFood,
} from './intake.js';
import {
  OFF,
  PAIR,
  PROG,
  addMonth,
  costOf,
  lastDay,
  progOf,
  roundNeed,
  roundOf,
  sopBells,
  turn,
  unitsOf,
} from './sop.js';
import { onSwipe } from './swipe.js';
import { FOOD, GAPS, WHEN, activeOn, dosesOn, esc, hhmm, planDay, tabOf, timeOf, waitUntil } from './meds.js';
import { SYNC } from './config.js';
import { pretty, readCode } from './crypto.js';
import { canPush, push as bell } from './push.js';
import { MODES, remind } from './remind.js';
import { platformOf } from './install.js';
import { parse } from './parse.js';
import { clean, merge, pick as shared } from './state.js';
import { createSync } from './sync.js';
import { isNewer, readVersion } from './update.js';
import { APP } from './version.js';
import { finishGoogle, fromGoogle, goGoogle, googleReady, readDrive, writeDrive } from './google.js';
import { gather, guess, readFacts, readLabel } from './label.js';
import { canScanLive, closeThai, frame, imageOf, loadReader, PASSES, readThai, readWords } from './scan.js';

const $ = (i) => document.getElementById(i);
const SN = [
  'นมโปรตีนสูงรสจืดหรือหวานน้อย ถั่วอบ และไข่ต้ม 1 ฟอง',
  'ไข่ต้ม 2 ฟอง อัลมอนด์อบ และน้ำเต้าหู้ Tofusan หวานน้อย',
  'แซนด์วิชโฮลวีตไข่ต้ม และโยเกิร์ตรสธรรมชาติ',
  'อกไก่นุ่ม กล้วยหอม และเม็ดมะม่วงหิมพานต์อบ',
  'ไข่ตุ๋นคัพ และโอนิกิริแซลมอน',
  'ทูน่าในน้ำมันรำข้าว 1 กระป๋อง กับขนมปังโฮลวีตหรือสลัดผัก',
  'เต้าหู้ไข่หรืออกไก่ในน้ำซุป และถั่วแระญี่ปุ่นต้ม',
];
const DN = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'],
  HR = 36e5;
const key = (d = new Date()) =>
  d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const ago = (n) => {
  const d = new Date();
  d.setHours(12);
  d.setDate(d.getDate() - n);
  return d;
};
let s = { start: key(), days: {}, stock: {}, draft: '', log: [] };
try {
  const o = JSON.parse(store.getItem('imm1'));
  if (o && o.days) s = { ...s, ...o };
  // ข้อมูลที่มีก่อนรุ่น 0.22: ใช้ SOP ที่สมัครไว้ตั้งแต่ ธ.ค. 2569 แก้เองได้ที่หน้าของ
  if (s.ob && !s.sop && s.start <= '2027-01-02') s.sop = { dx: '2026-12', c: '2026-12', q: '2026-12', k: '2026-12' };
} catch {}
const save = () => {
  try {
    store.setItem('imm1', JSON.stringify(s));
  } catch {}
  syncSoon();
  bellSoon();
};
// ตัวที่กำลังกรอกแต่ยังไม่ได้กดจด ก็ต้องแสดงได้
const useOwn = () => {
  setOwn({ ...s.own, ...(page === 'scan' || page === 'own' ? sc.own : null) });
  setPlan(s.plan, today);
};
let upNew = null,
  upLater = '',
  upAt = 0;
let bellT = 0,
  bellNote = '',
  bellTry = 0;
let cur = slotAt(),
  today = key(),
  hist = [],
  fresh = new Set(),
  forced = false,
  msg = '';
// วันที่ยังไม่ได้จดอะไร ใช้แผนของวันนั้นเอง เพราะบางตัวไม่ได้กินทุกวัน
const day = (k = today) => s.days[k] || { t: {}, lift: false, cof: 0, c: CORE(k) };
const planFor = (d, date) => d.c || (Object.keys(d.t).length ? coreOf(d) : CORE(date));
const coreIn = (k, d = day()) =>
  coreOf(d)
    .filter((q) => q[0] === k)
    .map((q) => q.slice(1));
// ตัวที่วันนี้ต้องกินแต่ไม่กำหนดเวลา และยังไม่ได้กิน
const anyLeft = (d = day()) => coreIn('a', d).filter((i) => !d.t['a' + i]);
// มีแท็บสายเฉพาะเมื่อมีของในช่วงนั้น
const tabsNow = (d = day()) =>
  Object.keys(S).filter(
    (k) => k !== 'l' || coreIn(k, d).length || (d.lift && S.l.opt.length) || extras(d).some(([, x]) => x.s === 'l'),
  );
const slotNow = () => {
  const t = new Date();
  return t.getHours() * 60 + t.getMinutes() >= 630 && t.getHours() < 12 && tabsNow().includes('l') ? 'l' : slotAt(t);
};
const edit = () => {
  const d = (s.days[today] ??= { t: {}, lift: false, cof: 0 });
  const mc = medsOf(d);
  d.c ??= planFor(d, today);
  d.mc ??= mc;
  return d;
};
const has = (sl, id) => !!day().t[sl + id];
// ย้อนกลับและทำใหม่: เก็บสภาพก่อนแก้ทุกครั้ง ใช้ชุดเดียวกันทุกหน้า
let redo = [],
  acted = false,
  offer = '';
const EMPTY = { use: null, meds: {}, own: {}, plan: {}, menu: {}, sop: {}, ord: null, okf: 0, oky: '' };
const snap = () =>
  JSON.stringify({
    start: s.start,
    days: s.days,
    stock: s.stock,
    log: s.log,
    use: s.use || null,
    meds: s.meds || {},
    own: s.own || {},
    plan: s.plan || {},
    menu: s.menu || {},
    sop: s.sop || {},
    ord: s.ord || null,
    okf: s.okf || 0,
    oky: s.oky || '',
  });
const push = () => {
  hist.push(snap());
  if (hist.length > 30) hist.shift();
  redo = [];
  acted = true;
};
// มีข้อมูลจากอีกเครื่องเข้ามา: เติมของใหม่ลงในประวัติด้วย จะได้ยังย้อนกลับได้โดยไม่ลบของที่อีกเครื่องจด
const rebase = (before, now) => {
  const move = (h) => {
    const { start, days, stock, log, use, meds, own, plan, menu, sop, ord, okf, oky } = merge(
      before,
      shared(JSON.parse(h)),
      now,
    );
    const x = { start, days, stock, log, use, meds, own, plan, menu, sop, ord, okf, oky };
    for (const k in x) if (x[k] === undefined) delete x[k];
    return JSON.stringify({ ...EMPTY, ...x });
  };
  try {
    hist = hist.map(move);
    redo = redo.map(move);
  } catch {
    hist = redo = [];
  }
};
// ที่กินเพิ่มนอกแผน เรียงตามช่วงเวลา
const supTimes = (d) => [
  ...Object.values(d.t),
  ...extras(d)
    .filter(([, x]) => x.i && !isMeal(x.i))
    .map(([, x]) => x.t),
];
const units = (id, from = '') =>
  Object.entries(s.days).reduce((a, [k, d]) => {
    if (k < from) return a;
    const plan = Object.keys(d.t).filter((q) => q.slice(1) === id).length * I[id].u;
    return a + plan + Object.values(d.x || {}).reduce((z, x) => z + (x.i === id ? x.n : 0), 0);
  }, 0);
const left = (id) => {
  const q = s.stock[id],
    n = q ? q.n : I[id].full;
  return n == null ? null : round2(Math.max(0, n - (units(id, q?.d || '') - (q ? q.at : 0))));
};
// นับจริง ณ ตอนนี้: มื้อที่จดย้อนหลังก่อนวันนี้จะไม่ถูกหักซ้ำ
const setLeft = (id, n, e) => {
  s.stock[id] = { n: round2(Math.max(0, n)), at: units(id, today), d: today, e: !!e };
};
const addLeft = (id, u) => {
  const q = s.stock[id] || { n: I[id].full || 0, at: 0, d: '' };
  const raw = q.n - (units(id, q.d || '') - q.at);
  s.stock[id] = { ...q, n: q.n + u + Math.max(0, -raw) };
};
const zinc = () => {
  let c = 0;
  for (let i = 1; i < 7; i++)
    if (
      Object.keys(day(key(ago(i))).t).some((q) => q.slice(1) === 'z') ||
      extras(day(key(ago(i)))).some(([, x]) => x.i === 'z')
    )
      c++;
  return c;
};
const cofWait = () => {
  const m = Math.ceil((day().cof + HR - Date.now()) / 6e4);
  return day().cof && m > 0 ? m : 0;
};
const gap = () => {
  let g = 0;
  for (; key(ago(g + 1)) >= s.start; g++) {
    const d = day(key(ago(g + 1)));
    if (d.off || d.x || Object.keys(d.t).length) break;
  }
  return g;
};
const editN = (n) => {
  const d = (s.days[key(ago(n))] ??= { t: {}, lift: false, cof: 0 });
  const mc = d.mc || (Object.keys(d.t).length ? [] : dosesOn(s.meds, key(ago(n))));
  d.c ??= planFor(d, key(ago(n)));
  d.mc ??= mc;
  return d;
};
let oneSeen = false,
  yAck = '',
  free = false,
  block = 0,
  bEl = null,
  askOpen = false,
  seeI = false,
  page = 'today';
const cnt = (d, sl) => coreIn(sl, d).filter((i) => d.t[sl + i]).length;
let opened = '';
const openPack = (id) => {
  if (!I[id].box || isMeal(id) || left(id) !== 0) return;
  addLeft(id, I[id].box);
  s.log.push({ d: today, q: { [id]: 1 }, auto: 1 });
  opened = I[id].n;
};
const take = (sl, id) => {
  // จดก่อนถึงวันเริ่ม แปลว่าเริ่มวันนี้เลย
  if (today < s.start) s.start = today;
  const t = edit().t;
  if (!t[sl + id]) {
    openPack(id);
    t[sl + id] = Date.now();
    fresh.add(sl + id);
  }
};
// เอาออก: ถ้าการจดครั้งนั้นทำให้แอปเปิดขวดใหม่ให้เอง ต้องปิดขวดคืนด้วย ของเหลือจะได้เท่าเดิม
const untake = (k) => {
  delete edit().t[k];
  closePack(k.slice(1));
};
const closePack = (id) => {
  const box = I[id].box,
    at = s.log.findLastIndex((x) => x.auto && x.d === today && x.q[id]);
  if (at >= 0 && box && left(id) === box) {
    s.log.splice(at, 1);
    s.stock[id].n -= box;
  }
};
const addExtra = (n, x) => {
  if (!n && today < s.start) s.start = today;
  const d = editN(n);
  if (!n && x.i) openPack(x.i);
  (d.x ??= {})['e' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36)] = {
    ...x,
    t: n ? 1 : Date.now(),
  };
};
const dropExtra = (n, id) => {
  const d = editN(n),
    x = d.x?.[id];
  if (!x) return;
  delete d.x[id];
  if (!Object.keys(d.x).length) delete d.x;
  if (!n && x.i) closePack(x.i);
};
// ที่จดของตัวนี้ไว้แล้วนอกแผนประจำวัน: ตัวไม่บังคับที่ติ๊กไว้ กับรายการกินเพิ่ม ใช้กันจดซ้ำ
// ตัวที่ไม่ได้กินทุกวันหรือไม่กำหนดเวลา จดอีกช่วงมักหมายถึงครั้งเดียวกัน
const loose = (i) => !isMeal(i) && (ruleOf(i).q !== 1 || ruleOf(i).w[0] === 'a');
const loggedOf = (d, i) => [
  ...Object.keys(d.t)
    .filter((k) => k.slice(1) === i && !coreOf(d).includes(k))
    .map((k) => ({ ref: 't' + k, s: slotOf(k, d.t[k]), n: I[i].u, t: d.t[k] })),
  ...extras(d)
    .filter(([, x]) => x.i === i)
    .map(([id, x]) => ({ ref: 'x' + id, s: x.s, n: x.n, t: x.t })),
];
// ย้ายช่วงเวลา: เป็นครั้งเดิม ของเหลือจึงไม่ถูกหักเพิ่ม
const moveLog = (n, i, from, to) => {
  const d = editN(n);
  if (from.ref[0] === 't') delete d.t[from.ref.slice(1)];
  else delete d.x[from.ref.slice(1)];
  (d.x ??= {})['e' + Date.now().toString(36) + 'm'] = { i, n: from.n, s: to, t: from.t };
};
const extraName = (x) => (x.i ? I[x.i].n : x.o);
const extraSub = (x) => (x.i ? `${half(x.n)} ${I[x.i].unit}` : x.p ? `โปรตีน ${x.p} กรัม` : '');
// จดหรือเอาออก 1 ครั้ง ทุกหน้าเรียกตัวนี้ n = กี่วันก่อน, k = 'mdx' หรือ 'รหัสยา:m'
const setDose = (n, k, on) => {
  const d = editN(n);
  if (k.includes(':')) {
    d.r ??= {};
    if (on) d.r[k] ??= n ? 1 : Date.now();
    else delete d.r[k];
  } else if (n) {
    if (on) d.t[k] ??= 1;
    else delete d.t[k];
  } else if (on) take(k[0], k.slice(1));
  else untake(k);
};
// กินของช่วง k ตอนช่วง to แทน: แผนของวันนั้นย้ายตามไปด้วย ช่วงเดิมจึงไม่ค้างและไม่นับซ้ำ
const shiftDose = (n, k, to) => setDose(n, shiftDay(editN(n), k, to), true);
const doneOn = (n, k) => {
  const d = day(key(ago(n)));
  return !!(k.includes(':') ? d.r?.[k] : d.t[k]);
};
const nameIn = (k) => I[k.slice(1)].n + (k[0] === 'a' ? '' : ' ' + S[k[0]].n);
const doseName = (k, d) =>
  k[0] === '+'
    ? `${extraName(d.x[k.slice(1)])} ${S[d.x[k.slice(1)].s].n} (เพิ่ม)`
    : k.includes(':')
      ? `${s.meds?.[k.split(':')[0]]?.n || 'ยา'} ${WHEN[k.slice(-1)]}`
      : nameIn(k);
// บอกให้ชัดว่าการแตะเมื่อกี้เปลี่ยนอะไร เทียบก่อนกับหลัง
const whatChanged = (before) => {
  const add = [],
    cut = [],
    when = new Set();
  for (const k of new Set([...Object.keys(before.days), ...Object.keys(s.days)])) {
    const all = (d) => ({
        ...d?.t,
        ...d?.r,
        ...Object.fromEntries(Object.keys(d?.x || {}).map((q) => ['+' + q, 1])),
      }),
      x = all(before.days[k]),
      y = all(s.days[k]);
    for (const q in y) if (!x[q]) (add.push(q), when.add(k));
    for (const q in x) if (!y[q]) (cut.push(q), when.add(k));
  }
  const list = add.length ? add : cut;
  if (!list.length) return '';
  const d = [...when],
    at = d.length > 1 ? ` ${d.length} วัน` : d[0] === today ? '' : ` ${th(new Date(d[0] + 'T12:00'))}`;
  return `${add.length ? 'จดแล้ว' : 'เอาออกแล้ว'} ${list.length > 2 ? `${list.length} อย่าง` : list.map((q) => doseName(q, (add.length ? s : before).days[d[0]])).join(', ')}${at}`;
};
const names = (a) => a.map((i) => I[i].n).join(', ');

const tab = (x, y, c, r = 9) =>
  `<ellipse cx="${x}" cy="${y + 2}" rx="${r}" ry="${r * 0.72}" fill="#0002"/><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.72}" fill="${c}"/><ellipse cx="${x - r * 0.3}" cy="${y - r * 0.25}" rx="${r * 0.35}" ry="${r * 0.18}" fill="#fff9"/>`;
const art = {
  p: '<path d="M9 13h20l-2.500 21a3 3 0 0 1-3 2.500h-9a3 3 0 0 1-3-2.500z" fill="#ecdccb"/><path d="M23 13h6l-2.500 21a3 3 0 0 1-3 2.500h-3z" fill="#cdb196"/><rect x="7" y="6" width="24" height="8" rx="3" fill="#3f9b46"/>',
  dx: tab(12, 13, '#efe6d2') + tab(26, 16, '#b9c0b4') + tab(18, 27, '#8a9a4b'),
  c: tab(19, 20, '#a5cf4c', 14),
  b: tab(19, 20, '#b39af0', 14),
  o: '<g transform="rotate(-35 19 19)"><rect x="4" y="12" width="30" height="15" rx="7.500" fill="#f08a1d"/><rect x="8" y="14.500" width="18" height="3.500" rx="1.700" fill="#fff9"/></g>',
  q: '<rect x="12" y="3" width="14" height="33" rx="2" fill="#63b7d8"/><path d="M12 8h14M12 31h14" stroke="#fff9" stroke-width="1.500"/><circle cx="19" cy="17" r="3.500" fill="#fff"/><circle cx="19" cy="24" r="2.300" fill="#fff"/>',
  z: tab(19, 20, '#a9b8c9', 12),
  k: '<rect x="8" y="4" width="22" height="31" rx="2" fill="#ef6f8f"/><path d="M8 9h22M8 30h22" stroke="#fff8" stroke-width="1.500"/><circle cx="19" cy="20" r="6" fill="#ffd9e2"/>',
};
// ตัวที่กรอกเองใช้รูปเม็ดยากลาง ๆ รูปเดียวกัน
const MEAL_ART = {
  กระป๋อง:
    '<path d="M6 12v17c0 3 6 5 13 5s13-2 13-5V12z" fill="#3d66c4"/><path d="M6 18v7c0 3 6 5 13 5s13-2 13-5v-7c0 3-6 5-13 5S6 21 6 18z" fill="#f3a46a"/><ellipse cx="19" cy="12" rx="13" ry="5" fill="#dfe7ee"/><ellipse cx="19" cy="12" rx="9" ry="3" fill="#b9c6d3"/>',
  ขวด: '<path d="M15 5h8v6c0 2 4 4 4 8v13a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V19c0-4 4-6 4-8z" fill="#8fd0ee"/><rect x="14.500" y="3" width="9" height="4" rx="1.500" fill="#3d66c4"/><rect x="11" y="21" width="16" height="7" fill="#fff"/>',
  ถุง: '<path d="M9 8h20l2 25H7z" fill="#f3a46a"/><path d="M8 5h22l-1 5H9z" fill="#e0865a"/><circle cx="19" cy="21" r="6" fill="#fff"/>',
};
MEAL_ART['มล.'] = MEAL_ART.ลิตร = MEAL_ART.ขวด;
MEAL_ART.ซอง = MEAL_ART.กรัม = MEAL_ART.ถุง;
const DISH =
  '<path d="M4 19h30c0 9-6 14-15 14S4 28 4 19z" fill="#3d66c4"/><ellipse cx="19" cy="19" rx="15" ry="5" fill="#f3a46a"/>';
const artOf = (id) =>
  art[id] ||
  (isMeal(id) && (Object.hasOwn(MEAL_ART, I[id].unit) ? MEAL_ART[I[id].unit] : DISH)) ||
  '<rect x="5" y="11" width="28" height="17" rx="8.500" fill="#2f9c8f"/><path d="M19 11h5.500a8.500 8.500 0 0 1 0 17H19z" fill="#d9f2ee"/>';
// อัตราส่วนผสมน้ำ: สั้นสำหรับหน้าจด เต็มสำหรับหน้ารายละเอียด
const DROP =
  '<svg class="dr" viewBox="0 0 12 16" aria-hidden="true"><path d="M6 1c3 4 5 6.500 5 9.200A5 5 0 0 1 1 10.200C1 7.500 3 5 6 1z" fill="#3f9bd8"/></svg>';
// กินกับข้าวยังไง ป้ายสีเดียวกันทุกหน้า ตัวที่กรอกเองไม่มีข้อมูลจึงไม่เดาให้
const eatTag = (x) => (x.eat ? `<small class="eat e-${x.eat}">${EAT[x.eat]}${x.gap ? ` ${x.gap}` : ''}</small>` : '');
const eatFull = (x) => `<p class="eatf">${x.eat ? `${eatTag(x)} ${x.tip}` : 'กินก่อนหรือหลังข้าว ดูที่ฉลากของตัวนี้'}</p>`;
const byEat = (l) => [...l].sort((a, b) => 'nwa'.indexOf(I[a].eat || 'a') - 'nwa'.indexOf(I[b].eat || 'a'));
const eatSum = (l) =>
  `<div id="eats">${Object.keys(EAT)
    .map((e) => [e, l.filter((i) => I[i].eat === e)])
    .filter(([, m]) => m.length)
    .map(
      ([e, m]) =>
        `<div><small class="eat e-${e}">${EAT[e]}</small><span>${m.map((i) => I[i].n + (I[i].gap ? ` (${I[i].gap})` : '')).join(', ')}</span></div>`,
    )
    .join('')}</div>`;
const mixShort = (x) => (x.mix ? `<small class="mix">${DROP}น้ำ ${x.mix.ml} มล.</small>` : '');
const mixLine = (x) => (x.mix ? `<small class="mix">${DROP}${x.mix.water} ${x.mix.ml} มล.</small>` : '');
const mixFull = (x) =>
  x.mix
    ? `<p class="mix">${DROP}<span><b>${x.u} ${x.unit} ต่อ${x.mix.water} ${x.mix.ml} มล.</b>${x.mix.how ? ` ${x.mix.how}` : ''}</span></p>`
    : '';
const MEDI =
  '<svg class="i" viewBox="0 0 38 40" aria-hidden="true"><rect x="5" y="11" width="28" height="17" rx="8.500" fill="#fff" stroke="#17293b" stroke-width="2"/><path d="M19 11h5.500a8.500 8.500 0 0 1 0 17H19z" fill="#ff7d98" stroke="#17293b" stroke-width="2"/></svg>';
const icon = (id) => `<svg class="i" viewBox="0 0 38 40" aria-hidden="true">${artOf(id)}</svg>`;
const POS = [
  [142, 232],
  [181, 238],
  [218, 231],
  [128, 204],
  [164, 206],
  [202, 205],
  [236, 203],
  [148, 178],
  [186, 177],
  [222, 177],
];

const FLOWER = (x, y, q) =>
  [0, 72, 144, 216, 288]
    .map(
      (a) =>
        `<circle cx="${(x + q * 1.1 * Math.sin((a * Math.PI) / 180)).toFixed(1)}" cy="${(y - q * 1.1 * Math.cos((a * Math.PI) / 180)).toFixed(1)}" r="${q * 0.78}" fill="#ff7d98"/>`,
    )
    .join('') + `<circle cx="${x}" cy="${y}" r="${q * 0.6}" fill="#fff"/>`;
// 8 ขั้น: หน่อ, ต้นกล้า, ไม้พุ่ม, ไม้อ่อน, ต้นเล็ก, ต้นกลาง, ต้นใหญ่มีตูม, ต้นใหญ่ออกดอก (โคนอยู่ที่ 100,212)
const CROWN = {
  4: [[100, 132, 25]],
  5: [
    [84, 124, 24],
    [117, 122, 25],
    [100, 100, 27],
  ],
  6: [
    [70, 116, 27],
    [131, 114, 28],
    [86, 88, 29],
    [116, 84, 29],
    [100, 112, 30],
  ],
  7: [
    [58, 112, 29],
    [143, 110, 30],
    [72, 80, 31],
    [128, 76, 32],
    [100, 54, 30],
    [100, 100, 38],
  ],
  8: [
    [52, 112, 32],
    [149, 110, 33],
    [64, 74, 34],
    [136, 70, 35],
    [100, 44, 34],
    [100, 96, 44],
  ],
};
const TW = { 4: [5, 3], 5: [8, 5], 6: [12, 8], 7: [16, 10], 8: [19, 12] };
const FL8 = [
  [46, 104],
  [66, 64],
  [100, 30],
  [138, 60],
  [156, 104],
  [92, 74],
  [118, 100],
  [76, 112],
  [128, 132],
];
const tree = (n) => {
  const lf = (x, y, s, q, c) =>
      `<path d="M${x} ${y}c${s * q * 0.2} ${-q * 0.62} ${s * q * 0.7} ${-q * 0.7} ${s * q} ${-q * 0.62}c${-s * q * 0.05} ${q * 0.5} ${-s * q * 0.5} ${q * 0.78} ${-s * q} ${q * 0.62}z" fill="${c}"/>`,
    G = '#4fae52',
    D = '#2f8a4a',
    st = (y, w) =>
      `<path d="M100 213Q${98} ${(213 + y) / 2} 100 ${y}" stroke="#4a9b45" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  if (!n)
    return '<ellipse cx="100" cy="211" rx="20" ry="7" fill="#8a5b3c"/><ellipse cx="100" cy="206" rx="7" ry="5" fill="#c99a68"/>';
  if (n === 1) return st(190, 4) + lf(100, 191, 1, 20, G) + lf(100, 191, -1, 20, D);
  if (n === 2)
    return (
      st(162, 5) + lf(100, 190, 1, 27, D) + lf(100, 186, -1, 27, G) + lf(100, 163, 1, 22, G) + lf(100, 163, -1, 22, D)
    );
  if (n === 3)
    return (
      st(134, 6) +
      lf(100, 200, 1, 42, D) +
      lf(100, 198, -1, 42, G) +
      lf(100, 176, 1, 38, G) +
      lf(100, 174, -1, 38, D) +
      lf(100, 153, 1, 30, D) +
      lf(100, 152, -1, 30, G) +
      lf(100, 136, 1, 19, G) +
      lf(100, 136, -1, 19, D)
    );
  const c = CROWN[n],
    [w, t] = TW[n],
    y = c[c.length - 1][1] + 8,
    all = (dx, dy, k, f) =>
      c.map(([a, b, q]) => `<circle cx="${a + dx}" cy="${b + dy}" r="${(q * k).toFixed(1)}" fill="${f}"/>`).join('');
  return (
    `<path d="M${100 - w * 0.9} 213Q${100 - w * 0.4} 190 ${100 - t / 2} ${y}H${100 + t / 2}Q${100 + w * 0.4} 190 ${100 + w * 0.9} 213z" fill="#9a6644"/><path d="M${100 + w * 0.1} 213L${100 + t * 0.1} ${y}H${100 + t / 2}Q${100 + w * 0.4} 190 ${100 + w * 0.9} 213z" fill="#7d4f33"/>` +
    (n > 5
      ? `<path d="M100 172Q${n > 6 ? 82 : 86} 156 ${n > 6 ? 70 : 76} 134M100 162Q118 148 ${n > 6 ? 132 : 126} 128" stroke="#8a5a3b" stroke-width="${n - 1}" fill="none" stroke-linecap="round"/>`
      : '') +
    all(2, 6, 1, '#2b7d47') +
    all(0, 0, 0.97, '#43a052') +
    c
      .map(
        ([a, b, q]) =>
          `<circle cx="${a - q * 0.24}" cy="${b - q * 0.28}" r="${(q * 0.56).toFixed(1)}" fill="#6cc265"/>`,
      )
      .join('') +
    (n === 7
      ? FL8.slice(0, 7)
          .map(([a, b]) => `<circle cx="${a}" cy="${b}" r="4.500" fill="#ff9db1"/>`)
          .join('')
      : '') +
    (n === 8
      ? FL8.map(([a, b], i) => FLOWER(a, b, i % 3 ? 7 : 8.5)).join('') +
        '<ellipse cx="62" cy="214" rx="5" ry="2.500" fill="#ff9db1"/><ellipse cx="142" cy="212" rx="5" ry="2.500" fill="#ff9db1"/><ellipse cx="128" cy="217" rx="4" ry="2" fill="#ff9db1"/>'
      : '')
  );
};
let lastN = null,
  lastOk = null;
const GEAR = {
  l: '<path d="M9 13h18v12a8 8 0 0 1-8 8h-2a8 8 0 0 1-8-8z" fill="#5f9e4a"/><path d="M27 17h3a4 4 0 0 1 0 9h-3" fill="none" stroke="#5f9e4a" stroke-width="3"/><path d="M14 9q-2-2 0-5M21 9q-2-2 0-5" stroke="#17293b" stroke-width="2.400" stroke-linecap="round" fill="none"/>',
  m: '<g stroke="#f0644a" stroke-width="3.600" stroke-linecap="round"><path d="M20 3v4M20 33v4M3 20h4M33 20h4M8 8l3 3M29 29l3 3M32 8l-3 3M11 29l-3 3"/></g><circle cx="20" cy="20" r="9.500" fill="#ff8a6b"/><path d="M14 18q2-5 6-5" stroke="#fff" stroke-width="2.200" stroke-linecap="round" fill="none" opacity=".8"/>',
  n: '<path d="M2 15q18-4 36 0" stroke="#17293b" stroke-width="2.500" fill="none"/><path d="M4 14h14q1 11-7 11t-7-11zM22 14h14q0 11-7 11t-7-11z" fill="#17293b"/><path d="M7 16h4l-3 5zM25 16h4l-3 5z" fill="#74d0f5"/>',
  e: '<path d="M10 20h20" stroke="#6b7c92" stroke-width="4"/><rect x="8" y="10" width="6" height="20" rx="2.500" fill="#4b5fc4"/><rect x="26" y="10" width="6" height="20" rx="2.500" fill="#4b5fc4"/><rect x="3" y="13" width="5" height="14" rx="2.200" fill="#7d90ea"/><rect x="32" y="13" width="5" height="14" rx="2.200" fill="#7d90ea"/>',
};
function pet() {
  const d = day(),
    ks = [
      ...Object.keys(d.t).sort((a, b) => d.t[a] - d.t[b]),
      ...extras(d)
        .filter(([, x]) => x.i)
        .map(([, x]) => '+' + x.i),
    ],
    n = total(d),
    was = lastN ?? n;
  lastN = n;
  const ok = { m: 0, n: 0, e: 0 };
  for (const k in ok) {
    const x = tabCount(d, k);
    ok[k] = x.a > 0 && x.c === x.a;
  }
  const nd = +ok.m + +ok.n + +ok.e,
    N = goalOf(d),
    full = isFull(d),
    neu = (k) => (ok[k] && lastOk && !lastOk[k] ? 'grow' : ''),
    ay = full ? 118 : 206;
  const eye = ok.n
    ? `<g class="${neu('n')}"><path d="M84 116q96-14 192 0" stroke="#17293b" stroke-width="5" fill="none"/><path d="M112 110h58q5 32-24 34-32 1-34-34zM190 110h58q-2 35-34 34-29-2-24-34z" fill="#17293b"/><path d="M123 116l14 0-10 17zM201 116l14 0-10 17z" fill="#74d0f5"/></g>`
    : nd
      ? '<path d="M128 124q10-12 20 0M212 124q10-12 20 0" fill="none" stroke="#17293b" stroke-width="5" stroke-linecap="round"/>'
      : '<circle cx="138" cy="122" r="8" fill="#17293b"/><circle cx="222" cy="122" r="8" fill="#17293b"/><circle cx="141" cy="119" r="2.600" fill="#fff"/><circle cx="225" cy="119" r="2.600" fill="#fff"/>';
  const mouth = !nd
    ? '<ellipse cx="180" cy="135" rx="8" ry="6" fill="#b83a2b"/>'
    : nd === 1
      ? '<path d="M166 132q14 13 28 0" fill="none" stroke="#17293b" stroke-width="4.500" stroke-linecap="round"/>'
      : '<path d="M158 131q22 30 44 0z" fill="#b83a2b"/><path d="M169 142q11 7 22 0-11-6-22 0z" fill="#ff9d8d"/>';
  const arm = (x, s) =>
    `<path d="M${180 + s * 92} 196Q${180 + s * (full ? 122 : 112)} ${full ? 176 : 214} ${x} ${ay}" stroke="#17293b" stroke-opacity=".16" stroke-width="22" stroke-linecap="round" fill="none"/><path d="M${180 + s * 92} 194Q${180 + s * (full ? 122 : 112)} ${full ? 174 : 212} ${x} ${ay - 2}" stroke="#fff" stroke-width="20" stroke-linecap="round" fill="none"/>`;
  const held = (k, x) =>
    ok[k] ? `<g transform="translate(${x - 34} ${ay - 46}) scale(1.7)"><g class="${neu(k)}">${GEAR[k]}</g></g>` : '';
  $('pet').innerHTML =
    `<defs><clipPath id="bc"><path id="bp" d="M180 70c66 0 104 52 104 124 0 68-42 106-104 106S76 262 76 194C76 122 114 70 180 70z"/></clipPath></defs>
 <circle cx="180" cy="180" r="128" fill="#fff" opacity=".28"/><ellipse cx="180" cy="300" rx="104" ry="9" fill="var(--deep)"/>
 ${
   full
     ? `<g stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".8">${[0, 1, 5, 6, 7, 8, 10, 11]
         .map((i) => {
           const a = (i * Math.PI) / 6,
             c = Math.cos(a),
             q = Math.sin(a);
           return `<path d="M${(180 + c * 138).toFixed(1)} ${(180 + q * 138).toFixed(1)}L${(180 + c * 156).toFixed(1)} ${(180 + q * 156).toFixed(1)}"/>`;
         })
         .join('')}</g>`
     : ''
 }<g class="${full ? 'joy' : 'bob'}">${arm(full ? 52 : 62, -1)}${arm(full ? 308 : 298, 1)}<g transform="translate(103 -83) scale(.77)"><g class="${n > was ? 'grow' : ''}">${tree(stage(n, N))}</g></g>
 <use href="#bp" fill="#fff"/><path clip-path="url(#bc)" d="M236 60c36 90 30 190-70 250h150V60z" fill="#dfe8ee"/>
 <ellipse cx="112" cy="142" rx="13" ry="8" fill="#ffb3a0"/><ellipse cx="248" cy="142" rx="13" ry="8" fill="#ffa48f"/>${eye}${mouth}
 <ellipse cx="180" cy="212" rx="80" ry="57" fill="#d8f1fb"/><ellipse cx="180" cy="212" rx="80" ry="57" fill="none" stroke="#fff" stroke-width="6"/>
 ${ks
   .slice(0, 10)
   .map(
     (k, i) =>
       `<g transform="translate(${POS[i][0] - 17} ${POS[i][1] - 18}) scale(.9)"><g class="${fresh.has(k) ? 'new' : ''}" style="animation-delay:${fresh.has(k) ? [...fresh].indexOf(k) * 0.13 : 0}s">${artOf(k.slice(1))}</g></g>`,
   )
   .join('')}
 <path d="M116 196q8-26 34-34" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" opacity=".85"/>${held('m', full ? 46 : 56)}${held('e', full ? 314 : 304)}</g>${full ? '<path d="M84 268l-26 8 10 14-10 14 34-4zM276 268l26 8-10 14 10 14-34-4z" fill="#c93f5c"/><rect x="82" y="264" width="196" height="38" rx="9" fill="#ff7d98"/><text x="180" y="290" text-anchor="middle" font-size="23" font-weight="600" fill="#17293b" font-family="Mitr,Noto Sans Thai,sans-serif">ครบทั้งวัน</text>' : ''}`;
  lastOk = ok;
  const xn = extras(d).length;
  $('cnt').innerHTML =
    `${n}<span>/${N}</span><small>${xn ? `กินเพิ่ม ${xn} อย่าง<br>` : ''}${full ? 'ดอกไม้บานแล้ว' : `อีก ${N - n} อย่าง<br>ดอกไม้บาน`}</small>`;
  if (full && was < N) {
    for (let i = 0; i < 18; i++) {
      const e = document.createElement('i');
      e.className = 'pt';
      e.style.cssText = `left:${(i * 37) % 100}%;animation-delay:${(i % 6) * 0.16 + 0.5}s`;
      $('stage').append(e);
    }
    setTimeout(() => document.querySelectorAll('.pt').forEach((e) => e.remove()), 4500);
  }
  fresh.clear();
}
const face = (v) => {
  const c = ['', '#aab0d8', '#9cc8ee', '#a3dfcd', '#ffbfa8', '#ff9db0'][v],
    k = '#17293b',
    P = (d, w = 2.6) =>
      `<path d="${d}" fill="none" stroke="${k}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const top =
    v === 1
      ? '<path d="M32 15q0-7 8-8" stroke="#6d8a63" stroke-width="2.500" fill="none" stroke-linecap="round"/><path d="M39 7c7-2 11 3 9 10-6 0-10-4-9-10z" fill="#8fa57f"/>'
      : `<path d="M32 15V${v === 2 ? 10 : 7}" stroke="#3c8f45" stroke-width="2.500" stroke-linecap="round"/><path d="M32 ${v === 2 ? 11 : 9}c1-7 7-9 13-7-1 6-7 9-13 7z" fill="#58b957"/>${v > 2 ? '<path d="M32 9c-1-7-7-9-13-7 1 6 7 9 13 7z" fill="#3c9a4a"/>' : ''}${v === 5 ? FLOWER(32, 6, 4.5) : ''}`;
  const eyes = [
    '',
    P('M19 35l7 2M45 35l-7 2') + P('M20 40q3 2 6 0M38 40q3 2 6 0'),
    P('M19 37h8M37 37h8') + `<path d="M20 38a3.200 3.200 0 0 0 6 0zM38 38a3.200 3.200 0 0 0 6 0z" fill="${k}"/>`,
    `<circle cx="23" cy="37" r="3" fill="${k}"/><circle cx="41" cy="37" r="3" fill="${k}"/>`,
    `<ellipse cx="23" cy="36" rx="3.200" ry="4" fill="${k}"/><ellipse cx="41" cy="36" rx="3.200" ry="4" fill="${k}"/><circle cx="24.200" cy="34.500" r="1.200" fill="#fff"/><circle cx="42.200" cy="34.500" r="1.200" fill="#fff"/>`,
    P('M18 37q5-7 10 0M36 37q5-7 10 0', 3),
  ][v];
  const mouth = [
    '',
    P('M27 50q5-5 10 0'),
    P('M28 48q4-2 8 0'),
    P('M27 46h10'),
    P('M25 44q7 7 14 0'),
    '<path d="M23 43q9 15 18 0z" fill="#a82f3c"/><path d="M27.500 48.500q4.500 4 9 0-4.500-3-9 0z" fill="#ffc2cc"/>',
  ][v];
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${top}<path d="M32 14c16 0 25 12 25 26 0 13-9 21-25 21S7 53 7 40c0-14 9-26 25-26z" fill="${c}"/><path d="M53 27c10 20-2 35-29 33 18-2 29-13 29-33z" fill="#17293b" opacity=".1"/><path d="M14 31q3-8 10-11" stroke="#fff" stroke-width="3.500" stroke-linecap="round" fill="none" opacity=".75"/>${v > 2 ? '<ellipse cx="15.500" cy="44" rx="4" ry="2.600" fill="#f2607c" opacity=".5"/><ellipse cx="48.500" cy="44" rx="4" ry="2.600" fill="#f2607c" opacity=".5"/>' : ''}${eyes}${mouth}${v === 1 ? '<path d="M52 24q5 7 0 9-5-2 0-9z" fill="#fff"/>' : ''}${v === 5 ? '<path d="M7 15l1.500 4 4 1.500-4 1.500L7 26l-1.500-4-4-1.500 4-1.500zM57 12l1.200 3 3 1.200-3 1.200L57 21l-1.200-3.400-3-1.200 3-1.200z" fill="#fff"/>' : ''}</svg>`;
};
const FL = ['', 'หมดแรง', 'เนือย', 'เฉย ๆ', 'มีแรง', 'สดชื่น'];
let view = '',
  demo = null,
  pick = null;
const rnd = (n) => {
  const v = Math.sin(n * 127.1 + 3) * 43758.5;
  return v - Math.floor(v);
};
const fake = (n) => {
  const g = 1 - n / 56,
    t = {};
  LEGACY.forEach((k, i) => {
    if (rnd(n * 11 + i) < 0.45 + g * 0.52 - (k === 'ep' ? 0.12 : 0)) t[k] = 1;
  });
  return {
    t,
    feel: Math.max(
      1,
      Math.min(5, Math.round(1.7 + g * 1.6 + (Object.keys(t).length / 7) * 1.1 + rnd(n + 900) * 0.9 - 0.4)),
    ),
  };
};
const realDays = () => {
  let n = 0;
  while (n < 56 && key(ago(n + 1)) >= s.start) n++;
  return n;
};
const isDemo = () => !!demo;
const rec = (n) => (isDemo() ? fake(n) : key(ago(n)) < s.start ? null : day(key(ago(n))));
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const span = (a, b, fn) => {
  const o = [];
  for (let n = a; n <= b; n++) {
    const d = rec(n);
    if (d && !d.off) {
      const v = fn(d);
      if (v != null) o.push(v);
    }
  }
  return o;
};
const pct = (v) => Math.round(v * 100);
const blooms = () =>
  isDemo()
    ? Array.from({ length: 56 }, (_, n) => fake(n)).filter(isFull).length
    : Object.entries(s.days).filter(([k, d]) => k >= s.start && k <= today && isFull(d)).length;
const plant = (n) => `<ellipse cx="100" cy="215" rx="${34 + n * 7}" ry="${7 + n * 0.6}" fill="#8fd19a"/>${tree(n)}`;
function progress() {
  const dm = isDemo();
  view ||= 'd';
  $('demo').hidden = !dm;
  $('s-me').setAttribute('aria-pressed', !dm);
  $('s-ex').setAttribute('aria-pressed', dm);
  $('r-d').setAttribute('aria-pressed', view === 'd');
  $('r-w').setAttribute('aria-pressed', view === 'w');
  const fr = (d) => total(d) / (goalOf(d) || 1),
    A = span(1, 7, fr),
    B = span(8, 14, fr);
  if (A.length >= 5 && B.length >= 5) {
    const a = pct(avg(A)),
      b = pct(avg(B)),
      x = a - b;
    $('ver').textContent = x >= 5 ? 'สม่ำเสมอขึ้นกว่าสัปดาห์ก่อน' : x <= -5 ? 'เบาลงกว่าสัปดาห์ก่อน' : 'คงที่ใกล้เคียงสัปดาห์ก่อน';
    $('why').textContent = `7 วันล่าสุดกินครบ ${a}% สัปดาห์ก่อนหน้า ${b}%${x <= -5 ? ' ค่อย ๆ เริ่มใหม่ได้เลย' : ''}`;
  } else {
    const n = total(day()),
      N = goalOf(day()),
      R = realDays();
    $('ver').textContent = waitDays()
      ? `เริ่ม ${th(new Date(s.start + 'T12:00'))}`
      : R < 7
        ? `วันที่ ${R + 1} ของสัปดาห์แรก`
        : 'สวนกำลังโต';
    $('why').textContent = waitDays()
      ? `อีก ${waitDays()} วัน`
      : R < 7
        ? isFull(day())
          ? 'วันนี้ดอกไม้บานแล้ว'
          : n
            ? `วันนี้กินแล้ว ${n} จาก ${N} อย่าง`
            : 'ป้อนอย่างแรก เมล็ดจะงอก'
        : 'ใช้ครบ 2 สัปดาห์แล้วจะเทียบให้ดูว่าดีขึ้นไหม';
  }
  const sel = pick ?? 0,
    sd = rec(sel) || day(),
    tn = total(sd),
    N = goalOf(sd),
    st = stage(tn, N),
    R = realDays(),
    young = !dm && R < 6;
  const all8 = blooms(),
    sx = ago(sel).toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'short' });
  $('big').innerHTML = plant(st);
  $('big').setAttribute('viewBox', ['60 150 80 90', '50 132 100 104', '40 112 120 122'][st] || '0 0 200 236');
  $('num').innerHTML = sd.off ? 'พัก' : `${tn}<span>/${N}</span>`;
  $('goal').textContent =
    (sel ? sx : 'วันนี้') +
    (sd.off ? ' ไม่นับในค่าเฉลี่ย' : isFull(sd) ? ' ต้นนี้ออกดอกแล้ว' : sel ? '' : ` อีก ${N - tn} อย่าง ออกดอก`);
  $('sum').innerHTML = all8
    ? `${`<svg viewBox="0 0 200 224" aria-hidden="true">${tree(8)}</svg>`.repeat(Math.min(all8, 5))}<br>ออกดอกแล้ว ${all8} ต้น`
    : '';
  $('rng').hidden = !dm && R < 13;
  if ($('rng').hidden) view = 'd';
  $('row').hidden = view !== 'd';
  $('weeks').hidden = view !== 'w';
  $('det').hidden = view === 'w';
  const cells = [6, 5, 4, 3, 2, 1, 0]
    .map((k) => (young ? R - (6 - k) - waitDays() : k))
    .map((n) => ({ n, d: n < 0 ? null : rec(n), x: ago(n) }));
  $('row').innerHTML = cells
    .map((c) => {
      const k = c.d ? total(c.d) : 0;
      return `<button id="d-${c.n}" data-n="${c.n}" ${c.d ? '' : 'disabled'} aria-pressed="${sel === c.n}"><svg viewBox="10 0 180 226" aria-hidden="true">${c.d ? plant(stage(k, goalOf(c.d))) : plant(0)}</svg><b>${c.d ? (c.d.off ? 'พัก' : k + '/' + goalOf(c.d)) : '–'}</b>${c.n === 0 ? 'วันนี้' : DN[c.x.getDay()] + ' ' + c.x.getDate()}${cells.some((q) => q.d?.feel) ? `<div class="fc">${c.d?.feel ? face(c.d.feel) : ''}</div>` : ''}</button>`;
    })
    .join('');
  $('weeks').innerHTML = [7, 6, 5, 4, 3, 2, 1, 0]
    .map((w) => {
      const v = avg(span(w * 7, w * 7 + 6, fr)),
        x = ago(w * 7 + 6);
      return v == null
        ? ''
        : `<div class="wk"><span>${w ? x.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' }) : 'ล่าสุด'}</span><div><i style="width:${pct(v)}%"></i></div><b>${pct(v)}%</b></div>`;
    })
    .join('');
  $('edit').hidden = view !== 'd' || pick == null || dm;
  $('tg').innerHTML =
    (tn < N ? '<button id="g-all" data-k="all"><b>กินครบทั้งวัน</b></button>' : '') +
    coreOf(sd)
      .map(
        (k) =>
          `<button id="g-${k}" data-k="${k}" aria-pressed="${!!sd.t[k]}">${k[0] === 'a' ? '' : S[k[0]].n + ' '}${I[k.slice(1)].n}</button>`,
      )
      .join('') +
    extras(sd)
      .map(
        ([id, x]) =>
          `<button id="gx-${id}" data-x="${id}" aria-pressed="true">${S[x.s].n} ${extraName(x)} (เพิ่ม)</button>`,
      )
      .join('') +
    `<button id="g-off" data-k="off" aria-pressed="${!!sd.off}">วันพัก</button>`;
  $('tg').insertAdjacentHTML(
    'beforeend',
    medsOf(sd)
      .map(
        (k) =>
          `<button id="g-${k.replace(':', '-')}" data-k="${k}" aria-pressed="${!!sd.r?.[k]}">${medName(k)} ${WHEN[k.slice(-1)]}</button>`,
      )
      .join(''),
  );
  const xl = pick != null ? extras(sd).map(([, x]) => extraName(x)) : [];
  $('det').textContent =
    xl.length && dm && tn >= N
      ? `กินเพิ่ม ${xl.join(', ')}`
      : dm && pick != null && tn < N
        ? 'ขาด ' +
          coreOf(sd)
            .filter((k) => !sd.t[k])
            .map(nameIn)
            .join(', ')
        : young
          ? 'แตะวันเพื่อดูหรือแก้ ช่องว่างคือวันที่ยังมาไม่ถึง'
          : 'แตะวันเพื่อดูหรือแก้ย้อนหลัง';
  $('fq').textContent = sel ? 'วันนั้นรู้สึกมีแรงแค่ไหน' : 'วันนี้รู้สึกมีแรงแค่ไหน';
  const fb = (p, v0) =>
    [1, 2, 3, 4, 5]
      .map(
        (v) =>
          `<button id="${p}-${v}" data-v="${v}" aria-label="${FL[v]}" aria-pressed="${v0 === v}">${face(v)}${FL[v]}</button>`,
      )
      .join('');
  $('feel').innerHTML = fb('fe', sd.feel);
  $('feel0').innerHTML = fb('f0', day().feel);
  const hi = span(1, 55, (d) => (d.feel && fr(d) >= 0.75 ? d.feel : null)),
    lo = span(1, 55, (d) => (d.feel && fr(d) < 0.75 ? d.feel : null));
  $('link').textContent =
    hi.length >= 5 && lo.length >= 5
      ? `วันที่กินเกือบครบให้คะแนนเฉลี่ย ${avg(hi).toFixed(1)} วันอื่น ${avg(lo).toFixed(1)} จาก 5 อาจมาจากการนอนหรือเรื่องอื่นด้วย`
      : 'จะไปอยู่ใต้ต้นของวันนั้น เป็นความรู้สึกของคุณเอง ไม่ใช่ผลตรวจสุขภาพ';
  $('rb').hidden = !span(1, 7, total).length;
  $('rate').innerHTML = [...new Set([...CORE(), ...span(1, 7, coreOf).flat()].map((k) => k.slice(1)))]
    .filter(uses)
    .map((i) => {
      const of = (d) => coreOf(d).filter((k) => k.slice(1) === i),
        a = span(1, 7, (d) => of(d).filter((k) => d.t[k]).length),
        m = span(1, 7, (d) => of(d).length).reduce((x, y) => x + y, 0);
      return { i, g: a.reduce((x, y) => x + y, 0), m };
    })
    .filter((o) => o.m)
    .sort((a, b) => b.g / b.m - a.g / a.m)
    .map(
      ({ i, g, m }) =>
        `<div class="q">${icon(i)}<span>${I[i].n}</span><div><i style="width:${m ? (g / m) * 100 : 0}%"></i></div><b>${g}/${m}</b></div>`,
    )
    .join('');
}

const nm = () => (s.name && s.name.length <= 10 ? ' ' + s.name : '');
function hello() {
  const d = day(),
    q = S[cur],
    x = tabCount(d, cur),
    n = x.a - x.c,
    first = nextStep();
  if (isFull(d)) return 'ครบทั้งวันแล้ว เก่งมาก' + nm();
  {
    const last = Math.max(0, ...Object.values(d.f || {}).map((z) => +z?.[1] || 0)),
      g = (Date.now() - last) / HR,
      H = new Date().getHours();
    if (last && g > 4.5 && H < 21) return `ห่างมื้อมา ${Math.floor(g)} ชม. แล้ว กินอะไรหน่อย`;
  }
  if (waitDays()) return `เริ่ม ${th(new Date(s.start + 'T12:00'))} อีก ${waitDays()} วัน เตรียมของไว้ก่อนนะ`;
  const any = n ? [] : anyLeft(d);
  if (any.length) return `เหลือ ${names(any)} กินเวลาไหนก็ได้`;
  if (!x.a) return 'ช่วงนี้ไม่มีอะไรต้องกิน พักได้เลย';
  if (!n)
    return { m: 'ครบมื้อเช้า ได้พระอาทิตย์แล้ว', l: 'ครบช่วงสายแล้ว', n: 'ครบมื้อบ่าย ได้แว่นกันแดดแล้ว', e: 'ครบมื้อเย็น ได้ดัมบ์เบลแล้ว' }[
      cur
    ];
  if (first?.kind === 'med' && cur === slotNow()) return `กิน${first.med.n} ก่อนเลย`;
  {
    const w = first && medWait();
    if (w) return `กินอาหารเสริมได้ตั้งแต่ ${clockOf(w.until)}`;
  }
  if (coreIn(cur).includes('dx') && !has(cur, 'dx') && cofWait())
    return `รอ Double X อีก ${cofWait()} นาทีนะ เพิ่งดื่มกาแฟ/ชา`;
  if (cur === slotNow() && cur !== 'm') {
    const w = ['m', 'l', 'n'].find((k) => ORDER.indexOf(k) < ORDER.indexOf(cur) && tabCount(d, k).c < tabCount(d, k).a);
    if (w) return `${S[w].n}ยังขาด ${tabCount(d, w).a - tabCount(d, w).c} อย่าง ลืมจดไหม`;
  }
  return {
    m: 'หิวแล้ว' + nm() + ' กินพร้อมมื้อเช้านะ',
    l: 'สายแล้ว อย่าลืมของช่วงนี้นะ',
    n: 'บ่ายแล้ว กินพร้อมของรองท้องนะ',
    e: 'เวทเสร็จหรือยัง ขอโปรตีนหน่อย',
  }[cur];
}
function render() {
  useOwn();
  setUsed(s.use);
  setDoses(dosesOn(s.meds, today));
  const d = day(),
    tabs = tabsNow(d);
  if (!tabs.includes(cur)) cur = 'm';
  const q = { n: S[cur].n, core: coreIn(cur), opt: S[cur].opt.filter((i) => !coreIn(cur).includes(i)) };
  $('stage').dataset.s = cur;
  $('tabs').classList.toggle('four', tabs.length > 3);
  $('tabs').innerHTML = tabs
    .map((k) => {
      const x = S[k];
      const { c, a } = tabCount(d, k),
        xn = extras(d).filter(([, x]) => x.s === k).length,
        px = xn ? ` +${xn}` : '';
      return `<button id="tab-${k}" data-k="${k}" class="${a && c === a ? 'y' : ''}" aria-pressed="${k === cur}" aria-label="${x.n} ${c} จาก ${a}${xn ? ` กินเพิ่ม ${xn}` : ''}"><svg viewBox="0 0 40 40" aria-hidden="true">${GEAR[k]}</svg><span>${x.n}<small>${!a ? (xn ? '' : 'ไม่มี') : c === a ? 'ครบ' : c + '/' + a}${px}</small></span></button>`;
    })
    .join('');
  $('say').textContent = msg || hello();
  const rest = q.core.filter((i) => !has(cur, i));
  const plan = stepsNow(),
    todo = plan.filter((x) => !x.done),
    hasMed = plan.some((x) => x.kind === 'med');
  $('all').classList.toggle('dn', hasMed ? !todo.length : !rest.length);
  if (rest.length) seeI = false;
  // ของที่กินเพิ่มอยู่ในชุดเดียวกับของช่วงนั้น จะได้เห็นว่ากินอะไรไปแล้วบ้าง
  const more = extras(d).filter(([, x]) => x.s === cur);
  // ไม่กำหนดเวลา: เห็นทุกแท็บจนกว่าจะกิน แล้วไปอยู่ในช่วงที่กิน
  const any = [...new Set([...coreIn('a'), ...(d.lift ? S.a.opt : [])])].filter((i) => !d.t['a' + i]),
    anyOn = Object.keys(d.t).filter((k) => k[0] === 'a' && [slotOf(k, d.t[k]), 'a'].includes(cur));
  $('items').hidden =
    !rest.length &&
    !seeI &&
    !(more.length && !q.core.length) &&
    !any.length &&
    !q.opt.some((i) => d.lift && !has(cur, i));
  // ชุดนี้ครบแล้ว เหลือแต่ตัวที่ไม่กำหนดเวลา ไม่ต้องกางของที่กินไปแล้วออกมาด้วย
  const only = !rest.length && !seeI && q.core.length > 0 && any.length > 0;
  $('all').innerHTML = rest.length
    ? rest.length < q.core.length
      ? `กินที่เหลืออีก ${rest.length} อย่างแล้ว`
      : `กินครบชุด${q.n}แล้ว`
    : !q.core.length
      ? `ช่วง${q.n}ไม่มีอาหารเสริม`
      : `ชุด${q.n}เรียบร้อย${more.length ? ` +${more.length}` : ''} <u>${seeI ? 'ซ่อน' : 'ดูหรือแก้'}</u>`;
  const opt = q.opt.filter((i) => has(cur, i) || (d.lift && left(i) !== 0 && (i !== 'z' || zinc() < 3)));
  const loose1 = (i, on) =>
    `<button id="it-a-${i}" data-any="${i}" class="${on ? 'on' : 'opt'}" aria-pressed="${on}">${icon(i)}<span><b>${I[i].n}</b><small>${on ? 'กินแล้ว' : 'วันนี้ เวลาไหนก็ได้'}</small>${mixShort(I[i])}${eatTag(I[i])}</span></button>`;
  $('items').innerHTML = (only ? [] : [...byEat(q.core), ...opt])
    .map((i) => {
      const on = has(cur, i);
      return `<button id="it-${i}" data-i="${i}" class="${on ? 'on' : ''} ${q.opt.includes(i) ? 'opt' : ''}" aria-pressed="${on}">${icon(i)}<span><b>${I[i].n}</b><small>${on ? 'กินแล้ว' : I[i].d + (q.opt.includes(i) ? ' ไม่บังคับ' : '')}</small>${mixShort(I[i])}${eatTag(I[i])}</span></button>`;
    })
    .concat(any.map((i) => loose1(i, false)))
    .concat(only ? [] : anyOn.map((k) => loose1(k.slice(1), true)))
    .concat(
      (only ? [] : more).map(
        ([id, x]) =>
          `<button id="it-${id}" data-x="${id}" class="on ex" aria-pressed="true">${x.i ? icon(x.i) : FD.rice}<span><b>${extraName(x)}</b><small>${['กินแล้ว', x.i && extraSub(x)].filter(Boolean).join(' ')}</small><small class="tagx">กินเพิ่ม</small></span></button>`,
      ),
    )
    .join('');
  if (hasMed) stepView(plan, todo);
  $('steps').hidden = !hasMed;
  $('lift').setAttribute('aria-pressed', !!d.lift);
  $('cof').setAttribute('aria-pressed', !!cofWait());
  $('undo').hidden = !hist.length;
  $('redo').hidden = !redo.length;
  $('meal').innerHTML = mealCard(mealNow(), !rest.length);
  $('yest').style.order = rest.length ? 0 : 1;
  $('ask').hidden = !(cur === 'e' && (cnt(d, 'e') || !q.core.length)) || (d.feel && !askOpen);
  $('stage').hidden = page !== 'today';
  $('prog').hidden = page !== 'garden';
  $('shelf').hidden = page !== 'shelf';
  $('nut').hidden = page !== 'nut';
  $('me').hidden = page !== 'me';
  $('ob').hidden = page !== 'ob';
  $('scan').hidden = page !== 'scan';
  $('med').hidden = page !== 'med';
  $('add').hidden = page !== 'add';
  $('own').hidden = page !== 'own';
  $('inst').hidden = page !== 'inst';
  if (page !== 'today') $('inb').hidden = true;
  upView();
  document.body.classList.toggle('ob', ['ob', 'scan', 'med', 'own', 'add', 'inst'].includes(page));
  if (page === 'scan') scanView();
  if (page === 'me') {
    me();
    bellView();
  }
  $('nav').style.setProperty(
    '--pg',
    page === 'today'
      ? { m: '#a5e3d3', l: '#b9e4a6', n: '#74d0f5', e: '#ffab8a' }[cur]
      : { garden: '#d8f1fb', nut: '#f3f6fc', shelf: '#fff', me: '#e6f5ef' }[page] || '#fff',
  );
  for (const b of $('nav').firstElementChild.children)
    b.dataset.p === page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  if (page === 'nut') nutri();
  progress();
  if (!document.activeElement?.matches?.('#stock input')) stock();
  askK();
  askSop();
  {
    const y = key(ago(1)),
      yd = day(y),
      n = total(yd),
      g = gap(),
      b = $('yest');
    b.hidden = !(y >= s.start && s.oky !== y && (g > 1 || (cur === 'm' && !isFull(yd) && !yd.off)));
    b.firstElementChild.textContent =
      g > 1 ? `ไม่ได้จดมา ${g} วัน ช่วงนั้นกินไหม` : n ? `เมื่อวานจดไว้ ${n}/${goalOf(yd)}` : 'เมื่อวานยังไม่ได้จด';
    $('y1').textContent = g > 1 ? 'กินตามปกติ' : 'กินครบแล้ว';
    $('y0').textContent = n && g < 2 ? 'แค่นั้น' : 'ไม่ได้กิน';
    $('y2').hidden = g < 2;
    $('y1').hidden = $('y0').hidden = !!yAck;
    if (yAck) {
      b.hidden = false;
      b.firstElementChild.textContent = yAck;
      $('y2').hidden = true;
    }
  }
  pet();
}
const qty = (i, l) =>
  i === 'p'
    ? `${(l * 20).toLocaleString('th-TH')}\u00a0กรัม (${l}\u00a0ช้อน)`
    : `${l.toLocaleString('th-TH')}\u00a0${I[i].unit}`;
const amt = (i, l) => (i === 'p' ? l * 20 : l).toLocaleString('th-TH'),
  un = (i) => (i === 'p' ? 'กรัม' : I[i].unit);
const remain = (i, l) => {
  const b = I[i].box;
  return b && l <= b ? `${amt(i, l)}/${amt(i, b)}\u00a0${un(i)}` : `${amt(i, l)}\u00a0${un(i)}`;
};
const parts = (i, l, q, op) => {
  const x = I[i],
    n = q.sealed;
  return x.box && (l > x.box || op)
    ? `<span class="stkp"><i>เปิดอยู่ ${amt(i, l - n * x.box)}</i>${n ? '<u>+</u>' : ''}${n ? `<i class="snw">ใหม่ ${n} ${x.pk} (${amt(i, n * x.box)})</i>` : ''}</span>`
    : '';
};
let openI = '',
  all = false,
  seq = [],
  ordQ = {},
  toast = '';
const jar = (id, f) => {
  const c =
      {
        p: '#d3b08f',
        dx: '#8dbb4e',
        c: '#a5cf4c',
        b: '#b39af0',
        o: '#f08a1d',
        q: '#63b7d8',
        z: '#a9b8c9',
        k: '#ef6f8f',
      }[id] || '#2f9c8f',
    y = 56 - 40 * f;
  return `<svg class="jar" viewBox="0 0 54 62" aria-hidden="true"><rect x="8" y="12" width="38" height="47" rx="9" fill="#fff" stroke="#17293b" stroke-width="2.500"/>${f > 0 ? `<path d="M11 ${y}h32v${Math.max(0, 50 - y)}a6 6 0 0 1-6 6H17a6 6 0 0 1-6-6z" fill="${c}"/>` : ''}<rect x="13" y="3" width="28" height="9" rx="3" fill="#17293b"/><path d="M15 20v26" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/></svg>`;
};
const mealPic = (id) => `<svg class="jar" viewBox="-4 -7 46 54" aria-hidden="true">${artOf(id)}</svg>`;
const split = (id) => {
  const l = left(id),
    b = I[id].box;
  if (!l || !b) return { sealed: 0, f: 0 };
  const x = Math.ceil(l / b) - 1;
  return { sealed: x, f: (l - x * b) / b };
};
const LV = [
  [1, 'เต็ม'],
  [0.75, '¾'],
  [0.5, 'ครึ่ง'],
  [0.25, '¼'],
  [0.1, 'ก้นขวด'],
];
const th = (d, o = { day: 'numeric', month: 'short' }) => d.toLocaleDateString('th-TH', o).replace(/ /g, '\u00a0');
const plus = (n) => {
  const d = new Date();
  d.setHours(12);
  d.setDate(d.getDate() + n);
  return d;
};
const daysLeft = (id) => (I[id].per && left(id) != null ? Math.floor(left(id) / I[id].per) : null);
// รอบสั่งตามเดือนของ SOP: ตัวที่สมัครไว้สั่งเดือนละ 1 เพิ่มเฉพาะเดือนที่ไม่พอกิน
function plan() {
  const R = roundOf(today, s.ord),
    items = Object.entries(I)
      .filter(([i, x]) => x.box && uses(i) && !x.f)
      .map(([i, x]) => ({ i, box: x.box, per: x.per, left: left(i) })),
    { q, need } = roundNeed(items, { m: R.m, today, wait: waitDays(), sop: s.sop });
  if (R.sent) for (const { i } of items) q[i] = s.ord.q[i] || 0;
  const first = Object.keys(q)
    .filter((i) => q[i] && I[i].per)
    .sort((x, y) => daysLeft(x) - daysLeft(y))[0];
  return { ...R, q, need, first, due: first ? daysLeft(first) : Infinity, nth: (i) => turn(s.sop?.[i], R.m) };
}
// กินบ่อยแค่ไหน เป็นคำสั้น ๆ
const DAYS = [1, 2, 3, 4, 5, 6, 0];
const often = (i) => {
  const r = ruleOf(i);
  return !r.w.length
    ? 'ไม่อยู่ในแผน'
    : r.q === 2
      ? 'วันเว้นวัน'
      : r.q === 'l'
        ? 'วันเวท'
        : r.q === 'd' && r.d.length < 7
          ? DAYS.filter((x) => r.d.includes(x))
              .map((x) => DN[x])
              .join(' ')
          : 'ทุกวัน';
};
// หน้าของมีสองมุมมอง: กินเมื่อไร (ตาราง) กับ เหลือเท่าไร จำอันที่เลือกล่าสุดไว้
const VKEY = 'imm1-shelf';
let shelfV = 'plan';
try {
  if (localStorage.getItem(VKEY) === 'stock') shelfV = 'stock';
} catch {}
const setShelf = (v) => {
  shelfV = v;
  // จัดเมนูเป็นหน้าชั่วคราว เปิดหน้าของครั้งหน้าต้องเจอตารางหรือของเหลือเหมือนเดิม
  if (v === 'menu') return;
  try {
    localStorage.setItem(VKEY, v);
  } catch {}
};
// เลือกวันด้านบน แล้วเห็นของทุกอย่างของวันนั้น แตะวงกลมเพื่อจด แตะซ้ำเพื่อเอาออก
let planN = 0,
  warned = '';
const dosesFor = (n) => {
  const date = key(ago(n)),
    d = s.days[date];
  if (date < s.start && n) return [];
  if (n < 0) return [...CORE(date), ...dosesOn(s.meds, date)];
  if (!n) return [...coreOf(day()), ...medsOf(day())];
  return d
    ? [...coreOf(d), ...(d.mc || (Object.keys(d.t).length ? [] : dosesOn(s.meds, date)))]
    : [...CORE(date), ...dosesOn(s.meds, date)];
};
function week() {
  const n = planN,
    date = key(ago(n)),
    keys = dosesFor(n),
    done = (k) => n >= 0 && doneOn(n, k),
    items = Object.keys(I).filter((i) => (uses(i) && !isMeal(i)) || keys.some((k) => k.slice(1) === i)),
    meds = medsSorted(),
    slots = ['m', 'l', 'n', 'e', 'z'].filter((k) =>
      k === 'z'
        ? meds.some(([, m]) => m.w.includes('z'))
        : k !== 'l' ||
          keys.some((q) => !q.includes(':') && q[0] === 'l') ||
          items.some((i) => ruleOf(i).q === 'l' && ruleOf(i).w.includes('l')) ||
          (n >= 0 && extras(day(date)).some(([, x]) => x.s === 'l')),
    ),
    NAME = { ...WHEN, l: 'สาย', n: 'บ่าย', a: '' },
    NUM = (m) => m.d.match(/^[\d./½¼]{1,4}/)?.[0] || '•',
    btn = (k, num, name, time) => {
      const on = done(k),
        t = `${name} ${NAME[k.includes(':') ? k.slice(-1) : k[0]]}`.trim();
      return `<button id="p-${k.replace(':', '-')}" class="ds d-${k.includes(':') ? k.slice(-1) : k[0]}" data-dose="${k}" ${n < 0 ? 'disabled' : `aria-pressed="${on}"`} aria-label="${t}">${on ? '✓' : num}</button>${time ? `<small>${time}</small>` : ''}`;
    },
    row = (id, pic, name, sub, cells, dim, more = '') =>
      `<tr class="${dim ? 'dim' : ''}"><th scope="row"><button id="wb-${id}" data-w="${id}">${pic}<span><b>${name}</b><small>${sub}</small>${more}</span></button></th>${typeof cells === 'string' ? `<td class="any" colspan="${slots.length}">${cells}<small>${cells.includes('data-off') ? 'ไม่ใช่รอบ กดถ้ากิน' : 'เวลาไหนก็ได้'}</small></td>` : slots.map((k) => `<td>${cells(k)}</td>`).join('')}</tr>`,
    end = (m) =>
      m.s > date
        ? `เริ่ม ${th(new Date(m.s + 'T12:00'))}`
        : m.e
          ? m.e < date
            ? 'ครบแล้ว'
            : `ถึง ${th(new Date(m.e + 'T12:00'))}`
          : 'ทุกวัน',
    must = [],
    lift = [],
    rest = [];
  for (const [id, m] of meds) {
    const mine = keys.filter((k) => k.startsWith(id + ':'));
    if (!mine.length && m.e && m.e < today) continue;
    (mine.length ? must : rest).push(
      row(
        id,
        MEDI,
        esc(m.n),
        `<em>${end(m)}</em> ${esc(m.d)}`,
        (w) => (mine.includes(`${id}:${w}`) ? btn(`${id}:${w}`, NUM(m), esc(m.n), hhmm(timeOf(m, w))) : ''),
        !mine.length,
      ),
    );
  }
  for (const i of items) {
    const x = I[i],
      r = ruleOf(i),
      mine = keys.filter((k) => !k.includes(':') && k.slice(1) === i),
      opt = r.q === 'l' && uses(i) && !mine.length,
      ks = opt ? r.w.map((k) => k + i) : mine,
      any = ks.includes('a' + i),
      // ไม่ใช่รอบของวันนี้ แต่ถ้ากินก็ยังกดจดจากตารางได้
      off = !ks.length && n >= 0 && uses(i) && r.w.length > 0 && [2, 'd'].includes(r.q);
    (opt ? lift : ks.length ? must : rest).push(
      row(
        i,
        icon(i),
        x.n,
        `<em>${often(i)}</em> ครั้งละ ${x.u} ${x.unit}`,
        // ไม่กำหนดเวลา: ช่องเดียวยาวทุกช่วง
        any
          ? btn('a' + i, x.u, x.n)
          : off
            ? `<button id="po-${i}" class="ds d-a" data-off="${i}" aria-label="จดว่ากิน${x.n}">+</button>`
            : (w) => (ks.includes(w + i) ? btn(w + i, x.u, x.n) : ''),
        !ks.length,
        mixLine(x) + eatTag(x),
      ),
    );
  }
  const xs = (n >= 0 ? extras(day(date)) : []).map(
    ([id, x]) =>
      `<tr><th scope="row"><div class="xn">${x.i ? icon(x.i) : FD.rice}<span><b>${extraName(x)}</b><small>${extraSub(x)}</small></span></div></th>${slots.map((k) => `<td>${k === x.s ? `<button id="px-${id}" class="ds d-${k}" data-x="${id}" aria-pressed="true" aria-label="เอา${extraName(x)} ออก">✓</button>` : ''}</td>`).join('')}</tr>`,
  );
  const c = keys.filter(done).length,
    a = keys.length,
    label =
      n === 0
        ? 'วันนี้'
        : n === 1
          ? 'เมื่อวาน'
          : n === -1
            ? 'พรุ่งนี้'
            : ago(n).toLocaleDateString('th-TH', { weekday: 'long' }),
    group = (t, rows) =>
      rows.length
        ? `<tbody>${t ? `<tr class="gp"><th colspan="${slots.length + 1}">${t}</th></tr>` : ''}${rows.join('')}</tbody>`
        : '';
  $('wk').innerHTML =
    `<div id="pd">${[2, 1, 0, -1, -2, -3, -4]
      .map((q) => {
        const D = ago(q),
          l = dosesFor(q),
          g = q < 0 ? 0 : l.filter((k) => doneOn(q, k)).length;
        return `<button id="pd-${q}" data-day="${q}" aria-pressed="${q === n}" ${q > 0 && key(D) < s.start ? 'disabled' : ''}><span>${q ? DN[D.getDay()] : 'วันนี้'}</span><b>${D.getDate()}</b><i style="--p:${l.length ? (g / l.length) * 100 : 0}%"></i></button>`;
      })
      .join('')}</div>` +
    (must.length + lift.length + rest.length
      ? `<div id="pt"><h2>${label}</h2><p>${!a ? 'ไม่มีอะไรต้องกิน' : n < 0 ? `ต้องกิน ${a} ครั้ง` : c === a ? 'กินครบแล้ว' : `กินแล้ว <b>${c}</b> จาก ${a} ครั้ง`}</p></div>` +
        eatSum(items.filter(uses)) +
        `<table><thead><tr><td></td>${slots.map((k) => `<th scope="col" class="d-${k}">${NAME[k]}</th>`).join('')}</tr></thead>` +
        group('', must) +
        group('กินเพิ่มจากแผน', xs) +
        group('เฉพาะวันที่เล่นเวท ไม่กินก็ได้', lift) +
        group(`${label}ไม่ต้องกิน`, rest) +
        `</table>${n < 0 ? '' : '<button class="more" id="wk-add" data-add="1">+ จดที่กินเพิ่ม</button>'}<p>${n < 0 ? 'ดูล่วงหน้าได้ แต่จดได้เมื่อถึงวัน' : 'แตะวงกลมเมื่อกินแล้ว แตะซ้ำเพื่อยกเลิก'} ตัวเลขคือจำนวนต่อครั้ง</p>`
      : '<p>ยังไม่มีของในรายการ กดเพิ่มของด้านล่างได้เลย</p>');
}
// เตือนครั้งเดียวถ้ายังไม่ถึงเวลาที่ตั้งให้เว้นไว้ แตะซ้ำคือยืนยัน
const tooSoon = (k) => {
  if (k.includes(':')) {
    const g = s.meds[k.split(':')[0]]?.g || 0,
      last = Math.max(0, ...supTimes(day()).filter((t) => t > 1));
    return g && Date.now() - last < g * HR ? `เพิ่งกินอาหารเสริมไป ตั้งไว้ให้เว้น ${g} ชม.` : '';
  }
  const w = medWait();
  if (w) return `เพิ่งกิน${w.med.n} ตั้งไว้ให้รอถึง ${clockOf(w.until)}`;
  return k.slice(1) === 'dx' && cofWait() ? `เพิ่งดื่มกาแฟ/ชา รออีก ${cofWait()} นาที` : '';
};
function shelfView() {
  const plan = shelfV === 'plan' && !all,
    edits = shelfV === 'menu' && !all;
  $('vs').hidden = all;
  for (const b of $('vs').children) b.setAttribute('aria-pressed', b.dataset.v === shelfV);
  $('wk').hidden = !plan;
  $('menu').hidden = !edits;
  $('sh').hidden = $('stock').hidden = plan || edits;
  $('snap').hidden = all || edits;
  if (!plan && !edits) return;
  $('ord').hidden = $('mysop').hidden = $('hist').hidden = $('fresh').hidden = true;
  if (edits) menuView();
  else week();
}
// ทุกครั้งที่จดของตัวนี้ ใหม่สุดก่อน เพื่อตรวจว่าของลดเพราะอะไร และเอาอันที่จดผิดออกได้
const usedLog = (i) =>
  Object.keys(s.days)
    .sort()
    .reverse()
    .flatMap((k) => {
      const d = s.days[k],
        n = Math.round((new Date(today + 'T12:00') - new Date(k + 'T12:00')) / 864e5);
      return [
        ...Object.keys(d.t)
          .filter((q) => q.slice(1) === i)
          .map((q) => ({ ref: q, s: slotOf(q, d.t[q]), u: I[i].u })),
        ...extras(d)
          .filter(([, x]) => x.i === i)
          .map(([id, x]) => ({ ref: '+' + id, s: x.s, u: x.n })),
      ]
        .sort((x, y) => ORDER.indexOf(y.s) - ORDER.indexOf(x.s))
        .map((x) => ({ ...x, k, n }));
    });
const usedList = (i) => {
  const L = usedLog(i),
    when = (x) => (x.n === 0 ? 'วันนี้' : x.n === 1 ? 'เมื่อวาน' : th(new Date(x.k + 'T12:00')));
  if (!L.length) return '';
  return `<div class="ul"><p>จดล่าสุด ถ้าจดเกินกด ✕ แล้วของจะคืนให้</p>${L.slice(0, 8)
    .map(
      (x) =>
        `<div><span>${when(x)} ${S[x.s].n}<small>${half(x.u)} ${I[i].unit}${x.ref[0] === '+' ? ' (กินเพิ่ม)' : ''}</small></span><button id="ul-${x.n}-${x.ref.replace('+', '')}" data-un="${x.n}" data-ref="${x.ref}" aria-label="เอา${I[i].n} ${when(x)} ${S[x.s].n} ออก">✕</button></div>`,
    )
    .join('')}</div>`;
};
// ของกิน: ไม่มีวันหมดหรือระดับขวด มีแค่เหลือกี่หน่วยกับโปรตีนต่อครั้ง
const mealRow = ({ i, x, l }, op) =>
  `<div class="r"><button class="hd" id="h-${i}" data-o="${i}" aria-expanded="${op}">${mealPic(i)}<span><b>${x.n}</b>${l ? `<strong>เหลือ ${half(l)} ${x.unit}</strong>` : ''}<small>${l === 0 ? 'หมดแล้ว' : l == null ? 'ยังไม่ได้นับจำนวน' : 'ของกิน จดเมื่อกิน'}</small>${x.pro || x.nu?.kc ? `<small class="pg">${x.d}${x.nu?.kc ? ` ${nf(x.nu.kc)} กิโลแคลอรี` : ''}${x.pro ? ` โปรตีน ${half(x.pro)} กรัม` : ''}</small>` : ''}</span><span class="n">${l == null ? '' : `${half(l)}<small>${x.unit}</small>`}</span></button>${
    op
      ? `<div class="ed">${usedList(i)}<div class="ln"><button class="pill" id="eat-${i}" data-eat="${i}">กินแล้ว ${x.d}</button></div><div class="ln">มีอยู่ <span class="st"><button id="m-${i}" data-s="${i}" data-v="-1" aria-label="ลด${x.n}">−</button><b>${half(l || 0)}</b><button id="a-${i}" data-s="${i}" data-v="1" aria-label="เพิ่ม${x.n}">+</button></span> ${x.unit}</div>
   <div class="ln"><label>หรือใส่เลขตรง ๆ <input id="st-${i}" data-i="${i}" type="number" min="0" max="9999" step="any" inputmode="decimal" value="${l ?? ''}"> ${x.unit}</label></div><div class="ln"><button class="pill" id="ow-${i}" data-own="${i}">${x.nu ? 'แก้ไขหรือเลิกกิน' : 'เติมสารอาหาร แก้ไข หรือเลิกกิน'}</button></div></div>`
      : ''
  }</div>`;
function orderCard() {
  const P = plan(),
    Q = P.sent ? P.q : { ...P.q, ...ordQ },
    on = Object.keys(Q).filter((i) => Q[i] > 0),
    sum = on.reduce((a, i) => a + costOf(I[i].pr, Q[i], s.sop?.[i], P.m), 0),
    noPrice = on.filter((i) => !I[i].pr),
    d = new Date(P.m + '-01T12:00'),
    mon = d.toLocaleDateString('th-TH', { month: 'long' }),
    end = th(new Date(lastDay(P.m) + 'T12:00')),
    subs = Object.keys(Q).filter((i) => P.nth(i)),
    due = P.first && `${I[P.first].n}หมด ${th(plus(P.due + waitDays()))}`,
    lead = P.sent
      ? 'สั่งแล้ว รอของมาถึง'
      : !P.open
        ? `เปิดให้สั่ง ${th(d)} ถึง ${end}`
        : `สั่งภายใน ${end}${subs.length ? ' ถ้าข้ามเดือนนี้ SOP จะหยุด' : ''}`,
    note = (i) => {
      const g = progOf(s.sop?.[i], P.m);
      if (!g) return '';
      if (g.over) return `SOP ครบ ${g.times} ครั้งแล้ว`;
      if (!g.k) return `SOP ครั้งหน้า${monthOf(g.next)}`;
      const more = Q[i] - unitsOf(s.sop[i], P.m);
      if (more < 0) return 'สั่งไม่ครบสิทธิ์ SOP จะหยุด';
      return `SOP ครั้งที่ ${g.k} จาก ${g.times}${g.k === g.times ? (g.type === '11' ? ' ซื้อ 1 ฟรี 1' : ' ลด 40%') : ''}${more ? ` และซื้อเพิ่ม ${more}` : !P.sent && I[i].per && !P.need[i] ? ' ของยังพอ สั่งเพื่อรักษาสิทธิ์' : ''}`;
    };
  $('jo').hidden = all;
  $('jo').textContent = P.sent ? `รอบ${mon} รอของมาถึง` : `รอบ${mon}สั่ง ${on.length} อย่าง`;
  $('ord').innerHTML =
    `<div><h3>รอบ${mon}${P.sent ? '' : 'ควรสั่ง'}</h3><p>${lead}${P.sent || !due ? '' : `<br>${P.due > 5 ? due : `${due} สั่งได้เลย`}`}</p>${Object.keys(
      Q,
    )
      .filter((i) => Q[i] > 0 || (!P.sent && (i in ordQ || P.nth(i))))
      .map(
        (i) =>
          `<div class="o">${icon(i)}<span>${I[i].n}<small>${I[i].pg}</small>${note(i) ? `<small class="sn">${note(i)}</small>` : ''}</span>${P.sent ? `<b>${Q[i]} ${I[i].pk}</b>` : `<span class="st"><button id="om-${i}" data-q="${i}" data-v="-1" aria-label="ลด ${I[i].n}">−</button><b>${Q[i]}</b><button id="oa-${i}" data-q="${i}" data-v="1" aria-label="เพิ่ม ${I[i].n}">+</button></span>`}</div>`,
      )
      .join('')}${
      P.sent
        ? ''
        : `<div class="ln">${Object.keys(Q)
            .filter((i) => !Q[i] && !(i in ordQ) && !P.nth(i))
            .map(
              (i) =>
                `<button class="pill" style="background:#ffffff90" id="oa-${i}" data-q="${i}" data-v="1">+ ${I[i].n}</button>`,
            )
            .join('')}</div>`
    }</div>
  <div style="align-self:end"><p>${sum || !noPrice.length ? `ราว ${sum.toLocaleString('th-TH')} บาท ตามราคา Amway 30 ธ.ค. 2569${noPrice.length ? ` ไม่รวม ${names(noPrice)}` : ''}` : 'ยังไม่มีราคาของรอบนี้'}</p>${
    P.sent
      ? `<button class="go" id="got">ของมาถึงแล้ว เติมให้เลย</button>${P.m === today.slice(0, 7) ? '<button class="pill" id="unsent">ยังไม่ได้สั่ง แก้รายการ</button>' : ''}`
      : P.open
        ? `<button class="go" id="sent" ${on.length ? '' : 'disabled'}>สั่งแล้ว</button><button class="pill" id="got" ${on.length ? '' : 'disabled'}>ของมาถึงแล้ว เติมให้เลย</button>`
        : ''
  }</div>`;
  sopCard(P);
}
// SOP ของฉัน: แบบโปรแกรม เดือนที่เริ่ม และครั้งที่ แก้ได้ที่นี่ การสมัครจริงทำในเว็บ Amway
const monthOf = (m, o = { month: 'short' }) => new Date(m + '-01T12:00').toLocaleDateString('th-TH', o),
  MY = { month: 'short', year: '2-digit' };
let sopI = '';
function sopCard(P) {
  const box = Object.keys(P.q),
    mine = box.filter((i) => s.sop?.[i]),
    rest = box.filter((i) => !s.sop?.[i]),
    // รอบก่อนไม่เคยกดสั่งแล้ว อาจลืมซื้อจริง ครั้งที่ที่นับอยู่จึงอาจผิด
    prev = addMonth(P.m, -1),
    miss =
      prev >= '2027-01' && s.start.slice(0, 7) <= prev && !(s.ord?.m >= prev) && mine.some((i) => turn(s.sop[i], prev));
  $('mysop').hidden = all;
  $('mysop').innerHTML =
    `<h3>SOP ของฉัน</h3><p>${mine.length ? `สมัครไว้ ${mine.length} ตัว แตะเพื่อแก้` : 'ยังไม่มี ถ้าสมัครใน Amway แล้ว แตะเพิ่มด้านล่าง'}</p>${miss ? `<p><b>รอบ${monthOf(prev)} ไม่ได้กดสั่งแล้ว</b> ถ้าเดือนนั้นไม่ได้ซื้อ SOP จะหยุด ให้สมัครใหม่แล้วแก้เดือนที่เริ่ม</p>` : ''}${mine
      .map((i) => {
        const g = progOf(s.sop[i], P.m),
          op = sopI === i,
          got = g.done + (P.sent && g.k ? 1 : 0),
          unit = g.type === '60' ? PAIR : I[i].pr,
          gift =
            g.type === '11'
              ? `ครั้งที่ 11 ${monthOf(g.last, MY)} ซื้อ 1 ฟรี 1`
              : `ครั้งที่ ${g.times} ${monthOf(g.last, MY)} ลด 40% เหลือ ${Math.round(unit * (1 - OFF)).toLocaleString('th-TH')} บาท`;
        return `<div class="sopr"><button id="so-${i}" data-so="${i}" aria-expanded="${op}">${icon(i)}<span><b>${I[i].n}</b><small>${g.over ? `ครบ ${g.times} ครั้งแล้ว` : P.sent && g.k ? `สั่งครั้งที่ ${g.k} จาก ${g.times} แล้ว` : `ครั้งต่อไป ${monthOf(g.next)} ครั้งที่ ${g.done + 1} จาก ${g.times}`}</small><i aria-hidden="true">${Array.from({ length: g.times }, (_, x) => `<u class="${x < got ? 'y' : x === got ? 'c' : ''}">${x < got ? '✓' : x === g.times - 1 ? '★' : ''}</u>`).join('')}</i></span></button>${
          op
            ? `<div class="sope"><div class="ln">${Object.keys(PROG)
                .filter((t) => t !== '60' || i === 'dx')
                .map(
                  (t) =>
                    `<button class="pill" id="sk-${i}-${t}" data-sk="${t}" aria-pressed="${g.type === t}">${PROG[t].n}</button>`,
                )
                .join(
                  '',
                )}</div><div class="ln">เดือนที่เริ่ม <span class="st"><button id="sm-${i}" data-sm="-1" aria-label="เริ่มเร็วขึ้นหนึ่งเดือน" ${g.start <= addMonth(P.m, -24) ? 'disabled' : ''}>−</button><b>${monthOf(g.start, MY)}</b><button id="sa-${i}" data-sm="1" aria-label="เริ่มช้าลงหนึ่งเดือน" ${g.start >= P.m ? 'disabled' : ''}>+</button></span></div><p>${gift}</p><button class="pill" id="sx-${i}" data-sx="1">เลิก SOP ตัวนี้</button></div>`
            : ''
        }</div>`;
      })
      .join('')}${
      rest.length
        ? `<p>เพิ่มตัวที่สมัครแล้ว</p><div class="ln">${rest.map((i) => `<button class="pill" id="sp-${i}" data-sp="${i}">+ ${I[i].n}</button>`).join('')}</div>`
        : ''
    }<a class="pill" id="sopgo" href="https://amway.co.th/my-subscriptions" target="_blank" rel="noopener noreferrer">เปิดหน้า SOP ใน Amway</a><p>สมัคร สั่งซื้อ หรือยกเลิกจริง ต้องทำใน Amway ที่นี่ไว้จดและคำนวณ</p>`;
}
// 7 วันสุดท้ายของเดือน ถ้ายังไม่ได้สั่ง เตือนในหน้าวันนี้ด้วย
const sopDue = () => {
  const R = roundOf(today, s.ord);
  return !R.sent && Object.keys(s.sop || {}).some((i) => uses(i) && turn(s.sop[i], R.m)) ? R : null;
};
const askSop = () => {
  const R = sopDue(),
    left = R?.open ? +lastDay(R.m).slice(8) - +today.slice(8) : 99;
  $('sopn').hidden = left > 6;
  if (left <= 6)
    $('sopn').firstElementChild.textContent =
      `${left ? `เหลืออีก ${left} วัน` : 'วันนี้วันสุดท้าย'} ยังไม่ได้สั่ง SOP รอบ${monthOf(R.m, { month: 'long' })}`;
};
function stock() {
  const L = Object.entries(I)
    .map(([i, x]) => ({ i, x, l: left(i), dl: daysLeft(i) }))
    .filter((o) => uses(o.i) && !(o.i === 'z' && o.l === 0))
    .sort((a, b) => !!a.x.f - !!b.x.f || (a.dl ?? (a.i === 'k' ? 900 : 999)) - (b.dl ?? (b.i === 'k' ? 900 : 999)));
  if (seq.length) L.sort((a, b) => ((seq.indexOf(a.i) + 99) % 99) - ((seq.indexOf(b.i) + 99) % 99));
  else if (page === 'shelf') seq = L.map((o) => o.i);
  const low = (o) => !o.x.f && o.l != null && (o.dl != null ? o.dl <= 7 : o.l <= 3);
  $('ord').hidden = $('hist').hidden = $('snap').hidden = all;
  $('fresh').hidden = !!s.okf || s.log.length > 0 || Object.keys(s.stock).length > 0;
  $('fresh').firstElementChild.textContent = `นับจากของเต็มทุกกล่อง เริ่ม ${th(new Date(s.start + 'T12:00'))}`;
  snack();
  $('stock').innerHTML =
    (all ? '<p style="margin-bottom:8px">แตะระดับให้ใกล้เคียงของจริง ตัวที่เป็นของใหม่ข้ามได้</p>' : '') +
    L.map((o) => {
      const { i, x, l, dl } = o,
        q = split(i),
        e = s.stock[i]?.e,
        op = openI === i;
      if (all && (!x.box || x.f)) return '';
      if (x.f) return mealRow(o, op);
      const t =
        isOwn(i) && l == null
          ? `${x.d} ${ruleOf(i)
              .w.map((k) => S[k].n)
              .join(' ')} ยังไม่ได้นับจำนวน`
          : i === 'z' && l == null
            ? 'ของเดิม กินจนหมดแล้วค่อยกดหมดแล้ว'
            : l === 0
              ? 'หมดแล้ว'
              : (low(o) ? 'ใกล้' : '') +
                (dl != null
                  ? `หมด ${th(plus(dl + waitDays()))}`
                  : low(o)
                    ? 'หมด'
                    : ruleOf(i).w.length
                      ? 'กินเฉพาะวันเวท'
                      : 'ไม่อยู่ในแผน');
      const near = LV.reduce((a, v) => (Math.abs(v[0] - q.f) < Math.abs(a - q.f) ? v[0] : a), 1);
      const lv = x.box
          ? `<div class="lv">${LV.map(([v, n], k) => `<button id="l-${i}-${k}" data-l="${i}" data-v="${v}" aria-pressed="${l > 0 && near === v}">${jar(i, v)}${n}</button>`).join('')}<button id="z-${i}" data-z="${i}" aria-pressed="${l === 0}">${jar(i, 0)}หมด</button></div>`
          : '',
        st = `<span class="st"><button id="m-${i}" data-s="${i}" data-v="-1" aria-label="ลด${x.pk}">−</button><b>${q.sealed}</b><button id="a-${i}" data-s="${i}" data-v="1" aria-label="เพิ่ม${x.pk}">+</button></span>`;
      if (all)
        return `<div class="qk"><div class="t"><b>${x.n}<small style="display:block;font:14px 'Noto Sans Thai',sans-serif">${l ? qty(i, l) : 'หมด'}</small></b>ยังไม่เปิด ${st}</div>${lv}</div>`;
      return (
        `<div class="r ${low(o) ? 'low' : ''}"><button class="hd" id="h-${i}" data-o="${i}" aria-expanded="${op}">${jar(i, l == null ? 0.5 : q.f)}<span><b>${x.n}</b>${l || (op && l != null) ? `<strong>เหลือ${e ? 'ราว' : ''} ${remain(i, l)}</strong>${parts(i, l, q, op)}` : ''}<small>${t}</small>${x.box ? `<small class="pg">1 ${x.pk} มี ${qty(i, x.box)}</small>` : ''}</span><span class="n">${l == null ? '' : (dl ?? l) + `<small>${dl != null ? 'วัน' : 'ครั้ง'}</small>`}</span></button>` +
        (op
          ? `<div class="ed">${eatFull(x)}${usedList(i)}${mixFull(x)}${i === 'dx' ? `<p>${l ? `ถ้ากินครบชุดเสมอ จะเหลือฟอยล์สีละ ${Math.round(l / 3)} เม็ด ` : ''}ฉลากแนะนำเก็บในตู้เย็นหลังเปิด</p>` : i === 'c' ? '<p>กินวันละ 1 เม็ดตามฉลาก</p>' : ''}${x.box ? `<p>${x.pk}ที่เปิดอยู่เหลือประมาณไหน${x.per ? (ruleOf(i).q === 1 ? ` (กินวันละ ${qty(i, x.per)})` : ` (กิน${often(i)} ครั้งละ ${qty(i, x.u)})`) : ''}</p>${lv}<div class="ln">ยังไม่เปิด ${st} ${x.pk}</div>` : ''}
   <div class="ln">${x.box ? '' : `<button class="pill" id="z-${i}" data-z="${i}">หมดแล้ว</button>`}<label>หรือใส่เลขตรง ๆ <input id="st-${i}" data-i="${i}" type="number" min="0" max="9999" inputmode="numeric" value="${l ?? ''}"> ${x.unit}</label></div>${isOwn(i) ? `<div class="ln"><button class="pill" id="ow-${i}" data-own="${i}">แก้ไขหรือเลิกกิน</button></div>` : ''}</div>`
          : '') +
        `</div>`
      );
    }).join('') +
    (all ? '<button class="go" id="done">เสร็จแล้ว</button>' : '');
  orderCard();
  $('hl').innerHTML = s.log.length
    ? s.log
        .map((x, n) => ({ x, n }))
        .reverse()
        .map(
          ({ x }) =>
            `<li>${th(new Date(x.d + 'T12:00'), { day: 'numeric', month: 'short', year: '2-digit' })} ${x.auto ? 'เปิดกล่องใหม่ (นับให้เอง)' : 'ของเข้า'}: ${Object.entries(
              x.q,
            )
              .filter(([i]) => I[i])
              .map(([i, n]) => I[i].n + ' ' + (+n || 0))
              .join(', ')}</li>`,
        )
        .join('')
    : `<li>${th(new Date(s.start + 'T12:00'))} ชุดแรก</li>`;
  const c = L.filter(low).length;
  $('nsl').innerHTML = c ? `<i aria-label="ใกล้หมด ${c} อย่าง">${c}</i>` : '';
  shelfView();
}
// ต่อ 1 มื้อที่กิน อ่านจากฉลากหน้าเว็บ Amway ไทย (Double X = ครบ 3 สี)
// ชื่อ หน่วย เป้าต่อวัน เพดานต่อวัน หมายเหตุ
const NT = {
  mg: ['แมกนีเซียม', 'มก.', 420, 350, 'เพดานนี้นับเฉพาะจากอาหารเสริม ถ้าเกินอาจท้องเสีย ยุโรปใช้เกณฑ์ต่ำกว่าคือ 250'],
  vc: ['วิตามินซี', 'มก.', 90, 2000, ''],
  ca: ['แคลเซียม', 'มก.', 1000, 2500, ''],
  zn: ['สังกะสี', 'มก.', 11, 40, ''],
  fe: ['ธาตุเหล็ก', 'มก.', 8, 45, ''],
  va: ['วิตามินเอ', 'มคก.', 900, 0, 'ส่วนใหญ่เป็นเบต้าแคโรทีน เพดาน 3,000 นับเฉพาะวิตามินเอสำเร็จรูป ซึ่ง Double X มีชุดละ 90'],
  vd: ['วิตามินดี', 'มคก.', 15, 100, 'ได้เพิ่มจากแดดอ่อน ปลา และไข่'],
  ve: ['วิตามินอี', 'มก.', 15, 1000, 'ได้เพิ่มจากถั่วและน้ำมันพืช'],
  b1: ['วิตามินบี 1', 'มก.', 1.2, 0, ''],
  b2: ['วิตามินบี 2', 'มก.', 1.3, 0, ''],
  ni: ['ไนอะซิน (บี 3)', 'มก.', 16, 0, 'เป็นไนอะซินาไมด์ เกณฑ์สหรัฐ 35 มก. รวมทุกชนิด แต่ยุโรปให้ชนิดนี้ได้ถึง 900'],
  pa: ['แพนโทธินิค (บี 5)', 'มก.', 5, 0, ''],
  b6: ['วิตามินบี 6', 'มก.', 1.3, 100, ''],
  fo: ['กรดโฟลิค', 'มคก.', 400, 1000, ''],
  b12: ['วิตามินบี 12', 'มคก.', 2.4, 0, ''],
  bi: ['ไบโอติน', 'มคก.', 30, 0, ''],
  io: ['ไอโอดีน', 'มคก.', 150, 1100, ''],
  se: ['ซีลีเนียม', 'มคก.', 55, 400, ''],
  cu: ['ทองแดง', 'มก.', 0.9, 10, ''],
  mn: ['แมงกานีส', 'มก.', 2.3, 11, ''],
  mo: ['โมลิบดีนัม', 'มคก.', 45, 2000, ''],
  cr: ['โครเมียม', 'มคก.', 35, 0, ''],
  om: ['โอเมก้า 3 (EPA+DHA)', 'มก.', 250, 0, 'เป้านี้เป็นเกณฑ์ยุโรป'],
};
const SY = {
  mg: 'Mg',
  vc: 'C',
  ca: 'Ca',
  zn: 'Zn',
  fe: 'Fe',
  va: 'A',
  vd: 'D',
  ve: 'E',
  b1: 'B1',
  b2: 'B2',
  ni: 'B3',
  pa: 'B5',
  b6: 'B6',
  bi: 'B7',
  fo: 'B9',
  b12: 'B12',
  io: 'I',
  se: 'Se',
  cu: 'Cu',
  mn: 'Mn',
  mo: 'Mo',
  cr: 'Cr',
  om: 'Ω3',
};
let nv = '',
  nk = '';
const nf = (v) => (v >= 100 ? Math.round(v).toLocaleString('th-TH') : String(+v.toFixed(v < 10 ? 1 : 0)));
const ZF = {
  lo: `<svg viewBox="0 0 70 70" aria-hidden="true"><path d="M35 16V9" stroke="#3c8f45" stroke-width="3" stroke-linecap="round"/><path d="M35 10c1-6 6-8 12-6-1 6-6 8-12 6z" fill="#58b957"/><path d="M35 14c10 0 15 14 15 28S45 62 35 62 20 56 20 42s5-28 15-28z" fill="#8fb0f3"/><circle cx="29" cy="34" r="2.800" fill="#17293b"/><circle cx="41" cy="34" r="2.800" fill="#17293b"/><path d="M31 44q4-4 8 0" stroke="#17293b" stroke-width="2.600" fill="none" stroke-linecap="round"/><ellipse cx="35" cy="62" rx="24" ry="5" fill="#fff"/><ellipse cx="35" cy="61" rx="14" ry="2.500" fill="#d3dcea"/></svg>`,
  ok: `<svg viewBox="0 0 70 70" aria-hidden="true"><path d="M35 15V9" stroke="#3c8f45" stroke-width="3" stroke-linecap="round"/><path d="M35 10c1-6 6-8 12-6-1 6-6 8-12 6zM35 10c-1-6-6-8-12-6 1 6 6 8 12 6z" fill="#3c9a4a"/><path d="M35 14c15 0 23 12 23 26S50 64 35 64 12 54 12 40s8-26 23-26z" fill="#6fd0a8"/><path d="M22 36q5-6 10 0M38 36q5-6 10 0" stroke="#17293b" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M26 44q9 12 18 0z" fill="#a82f3c"/><circle cx="19" cy="44" r="3.500" fill="#f2607c" opacity=".5"/><circle cx="51" cy="44" r="3.500" fill="#f2607c" opacity=".5"/></svg>`,
  hi: `<svg viewBox="0 0 70 70" aria-hidden="true"><path d="M35 17v-6" stroke="#3c8f45" stroke-width="3" stroke-linecap="round"/><path d="M35 12c1-6 6-8 12-6-1 6-6 8-12 6z" fill="#58b957"/><path d="M35 17c20 0 33 11 33 26S56 65 35 65 2 58 2 43s13-26 33-26z" fill="#ff927d"/><path d="M21 33l8 4-8 4M49 33l-8 4 8 4" stroke="#17293b" stroke-width="2.800" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M27 50q4-4 8 0t8 0" stroke="#17293b" stroke-width="2.800" fill="none" stroke-linecap="round"/><circle cx="14" cy="47" r="6" fill="#ffb8a8"/><circle cx="56" cy="47" r="6" fill="#ffb8a8"/><path d="M59 17q6 8 0 11-6-3 0-11z" fill="#fff"/></svg>`,
};
const EGG =
    '<svg viewBox="0 0 48 48" role="img" aria-label="ไข่"><path d="M24 7c9 0 15 13 15 21a15 14 0 0 1-30 0C9 20 15 7 24 7z" fill="#f3d6c4"/><path d="M34 16c5 12 2 24-14 26 14 3 22-6 19-17-1-4-3-7-5-9z" fill="#dfb9a3"/><path d="M16 22q2-6 6-8" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/></svg>',
  HEN =
    '<svg viewBox="0 0 48 48" role="img" aria-label="อกไก่ 100 กรัม"><path d="M8 27C6 15 17 8 28 10c10 2 15 9 12 18-3 10-13 13-21 11C12 37 9 33 8 27z" fill="#e9a27f"/><path d="M12 28c0-9 8-14 17-13 7 1 10 6 8 12-3 7-10 9-16 8-5-1-9-3-9-7z" fill="#f7c3a6"/><path d="M19 20l8 10M26 18l7 9" stroke="#b96b48" stroke-width="2.500" stroke-linecap="round"/></svg>';
const FD = {
  rice: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 24C8 8 40 8 40 24z" fill="#fff" stroke="#c9d3df" stroke-width="1.500"/><path d="M16 17l3 2M24 13l2 3M31 18l-3 2" stroke="#c9d3df" stroke-width="2" stroke-linecap="round"/><path d="M5 24h38c0 11-7 17-19 17S5 35 5 24z" fill="#5b86e5"/><path d="M34 24h9c0 11-7 17-19 17 8-3 11-9 10-17z" fill="#3d66c4"/></svg>',
  veg: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M21 26h6l2 16H19z" fill="#8fce8a"/><circle cx="14" cy="21" r="8" fill="#3f9d4a"/><circle cx="34" cy="21" r="8" fill="#2f8a3f"/><circle cx="24" cy="14" r="10" fill="#55b457"/><circle cx="24" cy="24" r="8" fill="#3f9d4a"/></svg>',
  fruit:
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 14v-6" stroke="#7d4f33" stroke-width="3" stroke-linecap="round"/><path d="M25 10c3-6 9-6 13-4-3 6-8 7-13 4z" fill="#58b957"/><circle cx="24" cy="28" r="15" fill="#ff8f5e"/><path d="M33 16c9 10 3 26-14 26 14 4 23-6 20-17-1-4-3-7-6-9z" fill="#e8703f"/><path d="M15 24q2-6 7-7" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".8"/></svg>',
  ban: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 8c-3 18 8 32 28 30 3 0 3-4 0-5C27 31 19 22 18 8z" fill="#a9cf6a"/><path d="M12 8c-3 18 8 32 28 30-16-1-25-12-25-30z" fill="#7fae45"/><path d="M12 9l1-5 4 1 1 4z" fill="#7d4f33"/></svg>',
  milk: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 8h22l-3 34H16z" fill="#e4edf7" stroke="#9db0c6" stroke-width="2"/><path d="M14.500 18h19l-2 22h-15z" fill="#fff"/><path d="M27 18h6.500l-2 22H26z" fill="#e3e9f1"/></svg>',
  oni: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 7c4 0 6 3 8 7l9 17c3 6 0 10-6 10H13c-6 0-9-4-6-10l9-17c2-4 4-7 8-7z" fill="#fff" stroke="#c9d3df" stroke-width="2"/><rect x="16" y="26" width="16" height="15" rx="2" fill="#24423a"/></svg>',
  bag: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M9 16h30l-3 26H12z" fill="#74d0f5"/><path d="M29 16h10l-3 26h-8z" fill="#4fb1da"/><path d="M17 20v-6a7 7 0 0 1 14 0v6" stroke="#17293b" stroke-width="2.500" fill="none" stroke-linecap="round"/></svg>',
  egg: EGG,
  hen: HEN,
};
const SP = [32, 28, 18, 31, 14, 26, 26],
  FN = { m: 'มื้อเช้า', n: 'มื้อบ่าย', x: 'ก่อนเวท', e: 'มื้อเย็น' },
  FS = ['', 'ไม่ค่อยอิ่ม', 'พอดี', 'จุก'];
const PL = () => (s.goal === 'grow' ? 1.6 : 1.4);
const need = () => 10 * (s.kg || 60) + 6.25 * (s.cm || 172) - 165;
// ข้าวต่อมื้อหลัก: 3 ทัพพีที่ 60 กก. ปรับตามตัว และลดเองถ้ามื้อนั้นจุก 2 ครั้งติด
const heavy = (k) => {
  const a = [];
  for (let n = 1; n <= 14 && a.length < 2; n++) {
    const z = day(key(ago(n))).f?.[k]?.[0];
    if (z) a.push(z);
  }
  return a.length === 2 && a.every((z) => z === 3);
};
const rice = (k) =>
  Math.max(
    1,
    Math.min(5, Math.round(3 + ((need() - 1510) * 1.45) / 240)) + (s.goal === 'grow' ? 1 : 0) - (heavy(k) ? 1 : 0),
  );
// รายการที่ผู้ใช้แก้เอง: ของวันนั้นก่อน แล้วค่อยเมนูประจำ
// วันที่ผ่านมาไม่ใช้เมนูประจำ เพราะเพิ่งตั้งทีหลัง ตอนจดมื้อจะเก็บรายการของวันนั้นไว้แล้ว
const dishOf = (k, old) => (old || day()).fm?.[k] || (old ? null : s.menu?.[k]) || null;
const startDish = (k) => baseDish(k, { rice: rice(k), wd: new Date().getDay(), more: heavy('m') || heavy('e') });
const meal = (k, wd = new Date().getDay(), old = null) => {
  const mine = dishOf(k, old);
  if (mine)
    return {
      i: mine.map((x) => [picOf(x.n), esc(x.n), `${half(x.q)} ${esc(x.u)}`]),
      p: sumDish(mine, 'p'),
      c: sumDish(mine, 'c'),
      own: 1,
    };
  const q = rice(k),
    mv = heavy('m') || heavy('e');
  return k === 'm'
    ? {
        i: [
          ['rice', 'ข้าว', q + ' ทัพพี'],
          ['egg', 'ไข่', '2 ฟอง'],
          ['veg', 'ผัก', '2 ทัพพี'],
          ['fruit', 'ผลไม้', '1 ลูก'],
        ],
        p: 15 + q * 1.7,
        c: 360 + q * 80,
        sc: 1,
      }
    : k === 'n'
      ? {
          i: [
            ['bag', 'เมนูวันนี้', '1 ชุด'],
            ['oni', 'ข้าวปั้น', '1 ก้อน'],
            ['fruit', 'ผลไม้', '1 ลูก'],
          ],
          p: SP[wd] + 3,
          c: 600,
          t: SN[wd],
        }
      : k === 'x'
        ? {
            i: [
              ['ban', 'กล้วย', '1 ลูก'],
              ['egg', 'ไข่ต้ม', '1 ฟอง'],
              ['milk', 'นม/นมถั่วเหลือง', '1 แก้ว'],
              ...(mv ? [['oni', 'ข้าวปั้นเล็ก', '1 ก้อน']] : []),
            ],
            p: 14 + (mv ? 3 : 0),
            c: 310 + (mv ? 100 : 0),
          }
        : {
            i: [
              ['rice', 'ข้าว', q + ' ทัพพี'],
              ['hen', 'อกไก่/ปลา', '2 ช้อน'],
              ['veg', 'ผัก', '2 ทัพพี'],
              ['fruit', 'ผลไม้', '1 ลูก'],
            ],
            p: 11 + q * 1.7,
            c: 275 + q * 80,
            sc: 1,
            t: 'ไม่อยากกินข้าวเย็น เปลี่ยนเป็น BodyKey 1 ซอง ไข่ต้ม 2 ฟอง และกล้วย 1 ลูก',
          };
};
const foodP = (d, wd) =>
  xFood(d) +
  Object.entries(d.f || {}).reduce(
    (a, [k, z]) => (FT[k] ? a + meal(k, wd, wd === undefined ? null : d).p * (FF[z?.[0]] || 0) : a),
    0,
  );
// โปรตีนผงนับเฉพาะเมื่ออยู่ในชุดของมื้อนั้นจริง
const whey = (k) => (coreOf(day()).includes(k + 'p') ? 17.5 : 0);
const MEALS = ['m', 'n', 'x', 'e'];
const planP = () =>
  MEALS.reduce((a, k) => a + meal(k).p, 0) + coreOf(day()).reduce((a, k) => a + (NU[k.slice(1)]?.pro || 0), 0);
// โปรตีนวันนี้ ชุดเดียวกันทุกหน้า: ได้แล้วจากอะไร ยังขาดเท่าไร และที่เหลือตามแผนพอไหม
function proteinToday() {
  const d = day(),
    now = new Date(),
    from = [],
    q = proteinDay({
      d,
      core: coreOf(d),
      meals: Object.fromEntries(MEALS.map((k) => [k, meal(k).p])),
      hour: now.getHours() + now.getMinutes() / 60,
      kg: s.kg || 60,
      rate: PL(),
    });
  // ชื่อเดียวกันรวมเป็นรายการเดียว
  for (const { i, meal: k, x, g } of q.parts) {
    const n = i ? I[i].n : k ? FN[k] : extraName(x),
      old = from.find((y) => y.n === n);
    if (old) old.g += g;
    else if (g) from.push({ n, g, pic: i || x?.i ? icon(i || x.i) : FD.rice });
  }
  return { ...q, from };
}
const addFood = (g) => {
  let hen = Math.floor(g / 31),
    egg = Math.ceil((g - hen * 31) / 6.3);
  if (egg > 4) {
    hen++;
    egg = 0;
  }
  return {
    pic: `<div class="food">${HEN.repeat(hen)}${hen && egg ? '<span class="plus">+</span>' : ''}${EGG.repeat(egg)}</div>`,
    t: `${hen ? `อกไก่ ${hen * 100} กรัม` : ''}${hen && egg ? ' กับ' : ''}${egg ? `ไข่ ${egg} ฟอง` : ''}`,
  };
};
const proteinCard = (q) => {
  const g = Math.round(q.got),
    full = Math.max(q.low, q.got),
    late = q.late.filter((k) => !q.edited?.includes(k)),
    later = Math.min(q.soon, Math.max(0, full - q.got)),
    list = (a) => a.map((k) => FN[k]).join(' '),
    rest = [
      q.next.length && list(q.next),
      q.dose.length && `${[...new Set(q.dose.map((k) => I[k.slice(1)].n))].join(' ')} ${q.dose.length} ครั้ง`,
    ]
      .filter(Boolean)
      .join(' และ'),
    more = q.short ? addFood(q.short) : null,
    // กินครบแผนแล้วจะเกินช่วง และงดโปรตีนผงได้โดยยังถึงเป้า
    spare =
      q.got + q.soon > q.high && q.dose.length && q.got + q.soon - 17.5 >= q.low
        ? ` ถ้ากินครบทั้งหมดจะเป็น ${Math.round(q.got + q.soon)} กรัม เกินที่ต้องใช้ ข้ามโปรตีนผงได้ 1 ครั้ง`
        : '';
  const [head, text] =
    q.got > q.high * 1.1
      ? ['มากเกินช่วงที่แนะนำแล้ว', `วันนี้ไม่ต้องเพิ่มโปรตีนแล้ว`]
      : !q.lack
        ? ['ถึงเป้าแล้ว', `ไม่ต้องเพิ่มแล้ว ถ้าจะกินอีก รวมทั้งวันไม่ควรเกิน ${q.high} กรัม`]
        : !q.short
          ? [
              `ยังขาดอีก ${q.lack} กรัม`,
              `กินที่เหลือตามแผน (${rest}) จะได้อีกราว ${Math.round(q.soon)} กรัม${spare ? ' ถึงเป้า' : ` รวมเป็นราว ${Math.round(q.got + q.soon)} กรัม ถึงเป้า ไม่ต้องหาเพิ่ม`}${spare}`,
            ]
          : [
              `ยังขาดอีก ${q.lack} กรัม`,
              `${rest ? `ที่เหลือตามแผน (${rest}) ให้ราว ${Math.round(q.soon)} กรัม ยังไม่พอ ` : ''}เพิ่ม${more.t}`,
            ];
  // ตอบให้ชัดก่อนว่าต้องกินเท่าไร เลขเดียว แล้วค่อยบอกว่าได้เท่าไรแล้ว
  const goal = `<div class="pgo"><span>เป้าโปรตีนของคุณ</span><b>วันละ ${q.low} กรัม</b><small>${s.kg ? `น้ำหนัก ${s.kg} กก.` : 'ยังไม่ได้ใส่น้ำหนัก ใช้ 60 กก.'} × ${PL()} กรัม</small><small>กินมากกว่านี้ได้ แต่ไม่ต้องเกิน ${q.high} กรัม</small></div>`;
  return `${goal}<div class="prt"><span>${q.now || 'ได้แล้ว'} <strong>${g}</strong> กรัม</span><b class="${q.lack ? '' : q.got > q.high * 1.1 ? 'much' : 'ok'}">${head}</b></div><div class="bar2" role="img" aria-label="ได้โปรตีนแล้ว ${g} กรัม จากเป้า ${q.low} กรัม"><div class="s2" style="width:${(q.got / full) * 100}%"></div>${later ? `<div class="fd" style="width:${(later / full) * 100}%"></div>` : ''}</div>${q.lack && q.soon ? '<div class="pk"><span><i class="a"></i>ได้แล้ว</span><span><i class="b"></i>จะได้จากที่เหลือตามแผน</span></div>' : ''}<p>${text}</p>${more ? more.pic : ''}${q.lack && late.length ? `<p class="lt">${list(late)} ยังไม่ได้จด ถ้ากินแล้ว จดไว้ตัวเลขจะตรงขึ้น</p>` : ''}${q.edited?.length ? `<p class="lt">แก้อาหาร${list(q.edited)}ไว้แล้ว แต่ยังไม่นับ จนกว่าจะกดว่ากินแล้ว ที่การ์ดของมื้อนั้น</p>` : ''}`;
};
const mealNow = () => {
  const f = day().f || {},
    H = new Date().getHours();
  return cur === 'm' ? 'm' : cur === 'n' ? (f.n && H >= 15 ? 'x' : 'n') : !f.x && H < 18 && !f.e ? 'x' : 'e';
};
const clock = (t) => `${String(Math.floor(t)).padStart(2, '0')}:${t % 1 ? '30' : '00'}`;
const mealCard = (k, up) => {
  const M = meal(k),
    z = day().f?.[k]?.[0] || 0,
    ask = `<div style="margin-top:${up ? 4 : 8}px">${z ? 'กินแล้ว รู้สึก' : 'กินแล้วกดความรู้สึก เพื่อนับโปรตีน'}</div><div class="sz">${[1, 2, 3].map((v) => `<button data-f="${k}" data-v="${v}" aria-pressed="${z === v}" style="--b:${['', '#cfdefb', '#bfe8d6', '#ffc9bd'][v]}">${FS[v]}</button>`).join('')}</div>`;
  return `<div class="mt"><b>${FN[k]} ${clock(FT[k])}</b><span>โปรตีนราว ${Math.round(M.p + whey(k))} ก.</span></div>${up ? ask : ''}<div class="fi${M.i.length + !!whey(k) > 4 ? ' many' : ''}">${whey(k) ? `<div>${icon('p').replace('class="i"', '')}<b>1 ช้อน</b>โปรตีนผง</div>` : ''}${M.i.map(([i, n, q]) => `<div>${FD[i]}<b>${q}</b>${n}</div>`).join('')}${M.i.length ? '' : '<div>ยังไม่มีอาหารในมื้อนี้</div>'}</div>${M.t ? `<p>${M.t}</p>` : ''}${(k === 'm' || k === 'e') && !M.own && heavy(k) ? '<p><b>ลดข้าวให้ 1 ทัพพีแล้ว</b> เพราะมื้อนี้จุก 2 ครั้งติด ย้ายไปของว่างแทน</p>' : ''}<button class="fb" id="${up === undefined ? 'fb' : 'ft'}-${k}" data-e="open" data-k="${k}">แก้อาหารมื้อนี้</button>${up ? '' : ask}`;
};
// แก้อาหารในมื้อ: อยู่ในการ์ดเดิม ไม่เปิดหน้าใหม่ทับ
let fe = { k: '', n: '', p: '', c: '' };
const js = JSON.stringify;
const dishNow = () => structuredClone(dishOf(fe.k) || startDish(fe.k));
const pickList = () => {
  const q = plainName(fe.n),
    have = dishNow().map((x) => x.n);
  return PICKS.map((x, i) => [x, i])
    .filter(([x]) => !have.includes(x.n) && (!q || x.n.includes(q)))
    .map(([x, i]) => `<button id="fe-a-${i}" data-e="pick" data-i="${i}">+ ${x.n}</button>`)
    .join('');
};
const dishEdit = (k) => {
  const list = dishNow(),
    M = meal(k),
    std = s.menu?.[k],
    all = !!std && js(std) === js(list),
    un = list.filter((x) => x.p === undefined || x.c === undefined);
  return `<div class="mt"><b>แก้${FN[k]}</b><button class="pill" id="fe-x" data-e="done">เสร็จ</button></div><p>โปรตีนราว ${Math.round(M.p)} ก. พลังงานราว ${Math.round(M.c)} กิโลแคลอรี${whey(k) ? ' ไม่รวมโปรตีนผง' : ''}</p><ul class="fe">${list
    .map(
      (x, i) =>
        `<li>${FD[picOf(x.n)]}<span><b>${esc(x.n)}</b><small>${half(x.q)} ${esc(x.u)}</small></span><button id="fe-d-${i}" data-e="dn" data-i="${i}" aria-label="ลด${esc(x.n)}" ${stepDish(x) === x.q ? 'disabled' : ''}>−</button><button id="fe-u-${i}" data-e="up" data-i="${i}" aria-label="เพิ่ม${esc(x.n)}">+</button><button id="fe-r-${i}" data-e="rm" data-i="${i}" aria-label="เอา${esc(x.n)}ออก">✕</button></li>`,
    )
    .join(
      '',
    )}</ul>${list.length ? '' : '<p>ยังไม่มีอาหารในมื้อนี้</p>'}${un.length ? `<p>${un.map((x) => esc(x.n)).join(', ')} ใส่ตัวเลขไม่ครบ ส่วนที่ไม่รู้ยังไม่นับรวม</p>` : ''}${
    list.length < MOST
      ? `<h4>เพิ่มอาหาร</h4><div class="fa"><input id="fe-n" maxlength="30" placeholder="พิมพ์ชื่ออาหาร" aria-label="ชื่ออาหาร" value="${esc(fe.n)}" autocomplete="off" enterkeyhint="done"></div><div class="fpk" id="fe-c">${pickList()}</div><div class="fa" id="fe-o" ${plainName(fe.n) ? '' : 'hidden'}><input id="fe-p" type="number" inputmode="decimal" min="0" max="200" step="any" placeholder="โปรตีน กรัม" aria-label="โปรตีน กรัม ไม่รู้เว้นว่างได้" value="${fe.p}"><input id="fe-q" type="number" inputmode="decimal" min="0" max="5000" step="any" placeholder="กิโลแคลอรี" aria-label="กิโลแคลอรี ไม่รู้เว้นว่างได้" value="${fe.c}"><button id="fe-add" data-e="add">เพิ่ม</button><small>ตัวเลขไม่รู้ เว้นว่างได้</small></div>`
      : `<p>ใส่ได้มื้อละ ${MOST} อย่าง</p>`
  }<div class="ff"><button id="fe-all" data-e="all" aria-pressed="${all}">${all ? '✓ ใช้เมนูนี้ทุกวัน' : 'ใช้เมนูนี้ทุกวัน'}</button>${
    std && !all
      ? '<button id="fe-std" data-e="std">กลับเป็นเมนูประจำ</button>'
      : dishOf(k)
        ? '<button id="fe-base" data-e="base">กลับเป็นเมนูแนะนำ</button>'
        : ''
  }</div><p class="fn">${all ? 'ใช้กับทุกวันตั้งแต่วันนี้' : dishOf(k) ? `แก้เฉพาะวันนี้ พรุ่งนี้กลับเป็นเมนู${std ? 'ประจำ' : 'แนะนำ'}` : 'นี่คือเมนูแนะนำ แก้แล้วมีผลเฉพาะวันนี้'}</p>`;
};
const setDish = (list, m, id) => {
  push();
  const d = edit();
  if (list) (d.fm ??= {})[fe.k] = cleanDish(list);
  else if (d.fm) {
    delete d.fm[fe.k];
    if (!Object.keys(d.fm).length) delete d.fm;
  }
  put(m, id);
};
const dishTap = (b) => {
  const { e, k, i } = b.dataset;
  document.activeElement?.matches?.('#ms input') && document.activeElement.blur();
  if (e === 'open') {
    // show() ปิดการแก้ไขที่ค้างอยู่ จึงต้องตั้งหลังเปลี่ยนหน้า
    if (page !== 'nut') {
      ev = 'e';
      show('nut');
    }
    fe = { k, n: '', p: '', c: '' };
    openM = k;
    eat();
    $('fe-x').focus({ preventScroll: true });
    return $('ms').querySelector('.mc').scrollIntoView({ block: 'start', behavior: SM });
  }
  if (e === 'done') {
    openM = fe.k;
    const id = 'fb-' + fe.k;
    fe.k = '';
    eat();
    return $(id)?.focus({ preventScroll: true });
  }
  openM = fe.k;
  const list = dishNow(),
    x = list[i],
    at = FN[fe.k];
  if (e === 'up' || e === 'dn') {
    x.q = stepDish(x, e === 'up');
    return setDish(list, `${at}วันนี้ ${x.n} ${half(x.q)} ${x.u}`, b.id);
  }
  if (e === 'rm') {
    list.splice(i, 1);
    return setDish(list, `เอา${x.n}ออกจาก${at}วันนี้แล้ว`, 'fe-x');
  }
  if (e === 'pick' || e === 'add') {
    const num = (v) => (v === '' ? undefined : +v),
      n = plainName(fe.n),
      y = e === 'pick' ? { ...PICKS[i] } : { n, q: 1, u: 'ที่', p: num(fe.p), c: num(fe.c) };
    if (!y.n) return snackNow('พิมพ์ชื่ออาหารก่อน');
    if (e === 'add' && !['fe-p', 'fe-q'].every((q) => $(q).validity.valid))
      return snackNow('ตัวเลขไม่ถูกต้อง โปรตีนไม่เกิน 200 กรัม พลังงานไม่เกิน 5,000');
    if (list.some((q) => q.n === y.n)) return snackNow(`มี${y.n}ในมื้อนี้แล้ว กด + เพื่อเพิ่มจำนวน`);
    fe = { k: fe.k, n: '', p: '', c: '' };
    return setDish([...list, y], `เพิ่ม${y.n}ใน${at}วันนี้แล้ว`, 'fe-x');
  }
  if (e === 'std') return setDish(s.menu[fe.k], `${at}กลับเป็นเมนูประจำแล้ว`, 'fe-x');
  // เมนูประจำกับของวันนี้เปลี่ยนพร้อมกัน ยกเลิกครั้งเดียวได้ทั้งคู่
  push();
  const d = edit(),
    menu = { ...s.menu },
    on = e === 'all' && b.getAttribute('aria-pressed') !== 'true';
  if (on) {
    menu[fe.k] = cleanDish(list);
    (d.fm ??= {})[fe.k] = cleanDish(list);
  } else {
    delete menu[fe.k];
    if (e === 'all') (d.fm ??= {})[fe.k] = cleanDish(list);
    else if (d.fm) delete d.fm[fe.k];
  }
  s.menu = menu;
  put(
    on ? `ใช้เมนูนี้เป็น${at}ทุกวันแล้ว` : e === 'all' ? `ใช้เมนูนี้เฉพาะวันนี้` : `${at}กลับเป็นเมนูแนะนำแล้ว`,
    e === 'all' ? 'fe-all' : 'fe-x',
  );
};
// จดว่ากินมื้อนี้แล้ว เก็บเมนูประจำของวันนั้นไว้ด้วย แก้เมนูทีหลังจะไม่เปลี่ยนวันที่ผ่านมา
const eatMeal = (d, k, v) => {
  (d.f ??= {})[k] = [v, Date.now()];
  if (s.menu?.[k] && !d.fm?.[k]) (d.fm ??= {})[k] = structuredClone(s.menu[k]);
};
const logFood = (k, v) => {
  push();
  const d = edit();
  d.f ??= {};
  if (d.f[k]?.[0] === v) {
    delete d.f[k];
    return go('เอามื้อนี้ออกแล้ว');
  }
  eatMeal(d, k, v);
  go(
    v === 3
      ? 'จุกไปหน่อย มื้อหน้าลดข้าว 1 ทัพพี'
      : v === 1
        ? 'ยังไม่อิ่ม ของว่างรอบหน้าอย่าข้าม'
        : k === 'e'
          ? 'พอดีเลย วันนี้กินดีแล้ว'
          : 'พอดีเลย มื้อหน้าอีก 3–4 ชั่วโมง',
  );
};
let ev = 'e',
  openM = '';
function eat() {
  const f = day().f || {},
    ks = ['m', 'n', 'x', 'e'],
    v = $('cv'),
    W = v.clientWidth || 340,
    H = v.clientHeight || 230,
    X = (t) => 30 + ((W - 40) * (t - 8)) / 15,
    Y = (q) => 8 + (H - 40) * (1 - q);
  const pk = ks.map((k) => [FT[k], { 0: k === 'x' ? 0.6 : 0.66, 1: 0.5, 2: 0.66, 3: 0.93 }[f[k]?.[0] || 0]]);
  let p = `M${X(8)} ${Y(0.33)}`,
    px = 8,
    py = 0.33;
  pk.forEach(([t, q], i) => {
    const nx = i < 3 ? pk[i + 1][0] : 23,
      lo = i < 3 ? 0.4 : 0.36,
      a = t + 0.7;
    p += `C${X((px + t) / 2)} ${Y(py)} ${X(t - 0.2)} ${Y(py)} ${X(t)} ${Y(py)}C${X(t + 0.3)} ${Y(py)} ${X(t + 0.3)} ${Y(q)} ${X(a)} ${Y(q)}C${X(a + (nx - a) * 0.4)} ${Y(q)} ${X(a + (nx - a) * 0.5)} ${Y(lo)} ${X(nx)} ${Y(lo)}`;
    px = nx;
    py = lo;
  });
  const bad = `M${X(8)} ${Y(0.12)}L${X(10)} ${Y(0.08)}C${X(10.4)} ${Y(0.1)} ${X(10.3)} ${Y(0.96)} ${X(11)} ${Y(0.96)}C${X(13)} ${Y(0.96)} ${X(14)} ${Y(0.1)} ${X(19)} ${Y(0.05)}C${X(19.5)} ${Y(0.06)} ${X(19.4)} ${Y(0.97)} ${X(20)} ${Y(0.97)}C${X(21)} ${Y(0.97)} ${X(22)} ${Y(0.75)} ${X(23)} ${Y(0.6)}`;
  const now = new Date(),
    nt = now.getHours() + now.getMinutes() / 60,
    T = (x, y, t, o = '') => `<text x="${x}" y="${y}" font-size="14" fill="#17293b" ${o}>${t}</text>`;
  v.setAttribute('viewBox', `0 0 ${W} ${H}`);
  v.innerHTML = `<rect x="0" y="${Y(1)}" width="${W}" height="${Y(0.78) - Y(1)}" rx="12" fill="#ffd9d0"/><rect x="0" y="${Y(0.78)}" width="${W}" height="${Y(0.28) - Y(0.78)}" fill="#c9ecdd"/><rect x="0" y="${Y(0.28)}" width="${W}" height="${Y(0) - Y(0.28)}" rx="12" fill="#d6e2fb"/>${T(8, Y(0.86), 'จุก', 'font-weight="600"')}${T(8, Y(0.7), 'สบาย', 'font-weight="600"')}${T(8, Y(0.1), 'หิว', 'font-weight="600"')}
 <path d="${bad}" fill="none" stroke="#c93f2a" stroke-width="2.500" stroke-dasharray="6 6" opacity=".75"/>${nt > 8 && nt < 23 ? `<path d="M${X(nt)} ${Y(1)}V${Y(0)}" stroke="#17293b" stroke-width="2" stroke-dasharray="2 4"/>` : ''}<path d="${p}" fill="none" stroke="#17293b" stroke-width="5" stroke-linecap="round"/>
 ${pk
   .map(([t, q], i) => {
     const z = f[ks[i]]?.[0] || 0;
     return `<circle cx="${X(t + 0.7)}" cy="${Y(q)}" r="10" fill="${['#fff', '#5b86e5', '#2f9e78', '#f0644a'][z]}" stroke="#17293b" stroke-width="4"/>${T(X(t + 0.3), H - 8, clock(t), 'text-anchor="middle"')}`;
   })
   .join('')}`;
  const M = ks.map((k) => meal(k)),
    C = Math.round(M.reduce((a, m) => a + m.c, 0) / 50) * 50;
  // ของที่จดเพิ่มกินไปแล้วจริง จึงรวมในยอดทั้งวันด้วย
  const dx = Object.values(day().x || {}),
    xk = Math.round(foodNu(day()).kc || 0),
    xp = dx.reduce((a, x) => a + proOf(x), 0);
  $('ept').innerHTML = proteinCard(proteinToday());
  $('et').textContent =
    `ถ้ากินครบทุกมื้อ ได้โปรตีนราว ${Math.round(planP() + xp)} ก. พลังงานราว ${(C + xk).toLocaleString('th-TH')} kcal${dx.length ? ' รวมของที่จดเพิ่มแล้ว' : ''}`;
  const nx = ks.find((k) => !f[k] && nt < FT[k] + 2.5) || ks.find((k) => !f[k]) || 'e',
    op = openM || nx;
  // กำลังพิมพ์อยู่ อย่าวาดช่องพิมพ์ใหม่ทับ
  if ($('ms').querySelector('input:focus')) return;
  $('ms').innerHTML = ks
    .map((k, i) => {
      const z = f[k]?.[0] || 0;
      return k === op
        ? `<div class="mc">${fe.k === k ? dishEdit(k) : mealCard(k)}</div>`
        : `<button class="mr" id="mr-${k}" data-o="${k}" aria-expanded="false"><b>${clock(FT[k])}</b><span>${FN[k]}<small>${z ? FS[z] : 'โปรตีนราว ' + Math.round(M[i].p + whey(k)) + ' ก.'}</small></span><i>${M[
            i
          ].i
            .slice(0, 3)
            .map((x) => FD[x[0]])
            .join('')}</i><em style="background:${['#fff', '#5b86e5', '#2f9e78', '#f0644a'][z]}"></em></button>`;
    })
    .join('');
}
// ของชนิดเดียวกันที่จดหลายครั้ง รวมเป็นรายการเดียว
const group = (eaten) => {
  const m = new Map();
  for (const { x, nu } of eaten) {
    const id = x.i || x.o,
      old = m.get(id);
    if (old) old.nu = sum([old.nu, nu]);
    else m.set(id, { i: x.i, n: extraName(x), pic: x.i ? icon(x.i) : FD.rice, nu });
  }
  return [...m.values()];
};
$('mac').onclick = (e) => {
  const i = e.target.closest('button')?.dataset.own;
  if (i) openOwn(i);
};
function nutri() {
  for (const b of $('eh').children) b.setAttribute('aria-pressed', b.dataset.v === ev);
  $('eat').hidden = ev !== 'e';
  $('nuw').hidden = ev !== 'n';
  if (ev === 'e') return eat();
  const mode = nv || 't',
    kg = s.kg || 60,
    cm = s.cm || 172;
  for (const b of $('ns').children) b.setAttribute('aria-pressed', b.dataset.v === mode);
  const c = {},
    eaten = [];
  let none = false,
    nDays = 0,
    fo = 0;
  if (mode === 'p') fo = ['m', 'n', 'x', 'e'].reduce((a, k) => a + meal(k).p, 0);
  if (mode === 'p')
    coreOf(day()).forEach((k) => {
      const i = k.slice(1);
      c[i] = (c[i] || 0) + 1;
    });
  else {
    const ds = [],
      wds = [];
    if (mode === 't') ds.push(day());
    else
      for (let n = 1; n <= 7; n++) {
        const k = key(ago(n));
        const d = s.days[k];
        // วันที่ไม่ได้จดอะไรเลย ไม่รู้ว่ากินอะไร จึงไม่เอามาหาร
        if (k >= s.start && d && !d.off && (Object.keys(d.t).length || d.x || Object.keys(d.f || {}).length)) {
          ds.push(day(k));
          // เมนูบ่ายเปลี่ยนตามวัน ต้องคิดตามวันนั้น ไม่ใช่วันนี้
          wds.push(ago(n).getDay());
        }
      }
    none = !ds.length;
    nDays = ds.length;
    fo = ds.length ? ds.reduce((a, d, n) => a + foodP(d, wds[n]), 0) / ds.length : 0;
    ds.forEach((d) =>
      Object.keys(d.t).forEach((k) => {
        const i = k.slice(1);
        if (I[i]) c[i] = (c[i] || 0) + 1 / ds.length;
      }),
    );
    for (const d of ds)
      for (const x of Object.values(d.x || {})) {
        if (!x.i || isMeal(x.i)) eaten.push({ x, nu: times(nuOf(x), 1 / ds.length), pro: mealP(x) / ds.length });
        else c[x.i] = (c[x.i] || 0) + x.n / I[x.i].u / ds.length;
      }
  }
  $('nm').hidden = !none;
  $('nb').hidden = none;
  if (none) return;
  const v = {};
  for (const [i, n] of Object.entries(c)) for (const [k, x] of Object.entries(NU[i] || {})) v[k] = (v[k] || 0) + x * n;
  const supp = { ...v },
    ate = sum(eaten.map((e) => e.nu));
  for (const k of Object.keys(NT)) if (ate[k]) v[k] = (v[k] || 0) + ate[k];
  // เกจเดียวกันทุกตัว: 0-40 ยังน้อย, 40-80 พอดี, 80-100 ระวัง (90 = เพดาน)
  const R = Object.entries(NT).map(([k, [n, u, g, m, t]]) => {
    const x = v[k] || 0,
      lab = k === 'vc' && (c.c || 0) > 1.05,
      // เพดานของแมกนีเซียมกับโฟลิคนับเฉพาะที่มาจากอาหารเสริม
      y = k === 'mg' || k === 'fo' ? supp[k] || 0 : x,
      near = m && y >= m * 0.8,
      z = near || lab ? 'hi' : x >= g * 0.95 ? 'ok' : 'lo',
      top = m ? m * 0.8 : g * 12;
    const at = near
      ? y < m
        ? 80 + (y / m - 0.8) * 50
        : 90 + Math.min(8, (y / m - 1) * 20)
      : lab
        ? 82
        : z === 'lo'
          ? (40 * x) / g
          : 41 + Math.max(0, Math.min(37, (38 * Math.log(x / g)) / Math.log(Math.max(top / g, 1.5))));
    const w =
      m && y > m ? 'เกินเพดาน' : near ? 'ใกล้เพดาน' : lab ? 'เกินฉลาก' : z === 'ok' ? 'พอดี' : 'อีก ' + nf(g - x) + ' ' + u;
    return {
      k,
      n,
      u,
      g,
      m,
      t: lab ? 'ยังห่างเพดาน แต่ฉลาก Bio C Plus แนะนำวันละ 1 เม็ด ลดเหลือ 1 ก็ยังเกินที่ควรได้' : t,
      x,
      z,
      at: Math.max(3, Math.min(97, at)),
      w,
    };
  });
  const by = (z) => R.filter((o) => o.z === z),
    bb = (o) =>
      `<button class="bb ${o.z}" id="n-${o.k}" data-k="${o.k}" aria-pressed="${o.k === cur1.k}" aria-label="${o.n} ${o.w}" style="--p:${o.z === 'lo' ? Math.round((o.x / o.g) * 100) : 100}%">${SY[o.k]}</button>`;
  const lo = by('lo').sort((a, b) => a.x / a.g - b.x / b.g),
    cur1 = R.find((o) => o.k === nk) || by('hi')[0] || lo[0] || R[0];
  $('bk').innerHTML = [
    ['lo', 'ยังน้อย', lo],
    ['ok', 'พอดี', by('ok')],
    ['hi', 'ระวังเยอะ', by('hi')],
  ]
    .map(
      ([z, n, a]) =>
        `<div class="bk1 ${z}" style="flex-grow:${Math.max(1, a.length ** 1.5)}">${ZF[z]}<b>${a.length}</b><span>${n}</span><div class="bs">${a.map(bb).join('')}</div></div>`,
    )
    .join('');
  const o = cur1,
    gs = Object.entries(c).filter(([i]) => NU[i]?.[o.k]),
    hiM = o.k === 'mg';
  $('one').innerHTML =
    `<div class="t"><b>${o.n}</b><span class="vd ${o.z}">${o.w}</span></div><div class="g"><em style="left:${Math.max(16, Math.min(84, o.at))}%">${nf(o.x)} ${o.u}</em><i style="left:${o.at}%"></i></div><div class="tk"><span style="left:40%">${hiM ? '' : `ควรได้<br><b>${nf(o.g)}</b>`}</span>${o.m ? `<span>ไม่ควรเกิน<br><b>${nf(o.m)}</b></span>` : '<span></span>'}</div>
  <div class="src">${
    gs.map(([i, n]) => `<span>${icon(i)}${I[i].n} <b>${nf(NU[i][o.k] * n)}</b></span>`).join('') +
      group(eaten)
        .filter((e) => e.nu[o.k])
        .map((e) => `<span>${e.pic}${e.n} <b>${nf(e.nu[o.k])}</b></span>`)
        .join('') || 'ยังไม่ได้จากที่จดไว้'
  }</div>${hiM ? '<p>ควรได้ 420 นับรวมอาหาร ส่วน 350 นับเฉพาะอาหารเสริม ถ้าเกินอาจท้องเสีย เกณฑ์ยุโรปต่ำกว่าคือ 250</p>' : o.t ? `<p>${o.t}</p>` : ''}`;
  $('macw').hidden = mode === 'p';
  const foods = group(eaten),
    some = Object.keys(MAC).some((k) => ate[k] != null),
    miss = foods.filter((e) => ['kc', 'fat', 'carb', 'na'].some((k) => e.nu[k] == null));
  $('mac').innerHTML = !foods.length
    ? '<p>ยังไม่มีของกินที่จดเพิ่ม จดเมื่อไร ตัวเลขจะขึ้นตรงนี้</p>'
    : Object.entries(some ? MAC : {})
        .map(([k, [n, u, , top]]) =>
          ate[k] == null
            ? `<div class="mac"><b>${n}</b><span>ไม่มีข้อมูล</span><i></i></div>`
            : `<div class="mac ${ate[k] > top ? 'over' : ''}"><b>${n}</b><span><strong>${nf(ate[k])}</strong> / ${nf(top)} ${u}</span><i><em style="width:${Math.min(100, (ate[k] / top) * 100)}%"></em></i></div>`,
        )
        .join('') +
      `<div class="src">${foods.map((e) => `<span>${e.pic}${e.n}${e.nu.kc ? ` <b>${nf(e.nu.kc)} kcal</b>` : ''}</span>`).join('')}</div>` +
      (miss.length
        ? `<p>${miss.map((e) => e.n).join(', ')} ยังมีข้อมูลไม่ครบ ตัวเลขจึงต่ำกว่าจริง</p>${miss
            .filter((e) => e.i)
            .map((e) => `<button class="pill" id="mf-${e.i}" data-own="${e.i}">เติมข้อมูล ${e.n}</button>`)
            .join('')}`
        : '');
  // อาหารเสริม: วันนี้ยังกินไม่ครบแผน "ยังน้อย" จึงเป็นแค่ถึงตอนนี้
  const wait = mode === 't' && !day().off ? coreOf(day()).filter((k) => !day().t[k]).length : 0;
  $('nw').hidden = !wait;
  $('nw').textContent = `นับเท่าที่จดถึงตอนนี้ ยังเหลืออาหารเสริมตามแผนอีก ${wait} รายการ`;
  const bmi = kg / (cm / 100) ** 2,
    low = Math.round(kg * PL()),
    high = Math.round(kg * 2);
  const q =
    mode === 't'
      ? proteinToday()
      : {
          low,
          high,
          got: (v.pro || 0) + fo,
          from: [],
          next: [],
          late: [],
          dose: [],
          soon: 0,
          now: mode === 'a' ? 'เฉลี่ยได้' : 'จะได้',
        };
  if (mode !== 't') q.short = q.lack = Math.max(0, Math.ceil(low - q.got));
  $('proh').textContent = { t: 'โปรตีนวันนี้', a: 'โปรตีนเฉลี่ยวันละ', p: 'โปรตีนถ้ากินครบแผน' }[mode];
  $('pro').innerHTML =
    `${proteinCard(q)}${q.from.length ? `<div class="src">${q.from.map((x) => `<span>${x.pic}${x.n} <b>${nf(x.g)} ก.</b></span>`).join('')}</div>` : ''}${mode === 'a' ? `<p class="lt">เฉลี่ยจาก ${nDays} วันที่จดไว้ ไม่รวมวันนี้ มื้อที่ลืมจดจะทำให้ตัวเลขต่ำกว่าจริง</p>` : ''}
  <div class="bd"><span>หนัก ${kg} กก. สูง ${cm} ซม.</span><button class="pill" id="tome">แก้ในหน้าฉัน</button><span>ส่วนสูงใช้คิด BMI ไม่มีผลกับโปรตีน BMI ${bmi.toFixed(1)}${bmi >= 18.5 && bmi < 23 ? ' ปกติ' : bmi < 18.5 ? ' ต่ำกว่าเกณฑ์' : ' สูงกว่าเกณฑ์เอเชีย'}</span></div>`;
  const give = {
    p: 'โปรตีน 17.5 กรัมต่อช้อน',
    dx: 'วิตามิน แร่ธาตุ และสารสกัดพืช',
    c: 'วิตามินซีราว 550 มก. ต่อเม็ด',
    b: 'วิตามินบี 8 ชนิด',
    o: 'EPA 286 + DHA 214 มก. ต่อแคปซูล',
    q: 'จุลินทรีย์ดี ไม่นับเป็นวิตามินหรือแร่ธาตุ',
    z: 'สังกะสี 15 มก.',
    k: 'โปรตีน 17 ใยอาหาร 5 น้ำตาล 6 กรัม มีแร่ธาตุอื่นที่ยังไม่ได้นับ เพราะหน้าเว็บไม่บอกปริมาณ',
  };
  $('np').innerHTML = Object.keys(I)
    .filter((i) => (I[i].per && uses(i)) || c[i])
    .map(
      (i) =>
        `<div class="pd">${icon(i)}<div><b>${I[i].n}</b><small>${give[i] || 'กรอกเอง ยังไม่นับวิตามินของตัวนี้ในหน้านี้'}</small></div><span>${nf((c[i] || 0) * I[i].u)}${I[i].per && Number.isInteger(I[i].per) ? '/' + I[i].per : ''}<small>${I[i].unit}</small></span></div>`,
    )
    .join('');
  $('nn').innerHTML = [...by('hi'), ...lo, ...by('ok')]
    .map(
      (o) =>
        `<div class="nr"><span class="bb ${o.z}" style="--p:${o.z === 'lo' ? Math.round((o.x / o.g) * 100) : 100}%;display:grid;place-items:center">${SY[o.k]}</span><div><div class="a"><b>${o.n}</b><span>${nf(o.x)} / ${nf(o.g)} ${o.u}</span></div><div class="g"><i style="left:${o.at}%"></i></div></div></div>`,
    )
    .join('');
}
let tt = 0;
function snack() {
  const t = $('toast');
  t.hidden = !toast;
  t.firstElementChild.textContent = toast;
  $('tu').hidden = offer !== 'undo' || !hist.length;
  $('tr').hidden = offer !== 'redo' || !redo.length;
  clearTimeout(tt);
  if (toast)
    tt = setTimeout(() => {
      toast = '';
      t.hidden = true;
    }, 6e3);
}
// หลังแตะอะไรก็ตามที่เปลี่ยนข้อมูล ให้เห็นว่าเปลี่ยนอะไร พร้อมปุ่มยกเลิก
const settle = (m, only) => {
  const text = acted ? whatChanged(JSON.parse(hist.at(-1))) : '';
  if (acted) offer = 'undo';
  toast = only && !acted ? '' : (only ? text : '') || m || text;
  acted = false;
};
const put = (m, id) => {
  settle(m);
  save();
  render();
  if (id) $(id)?.focus({ preventScroll: true });
};
const go = (m = '') => {
  if (opened) {
    m = (m ? m + ' ' : '') + `เริ่มนับ ${opened} กล่องใหม่ให้แล้ว`;
    opened = '';
  }
  msg = m;
  settle(m, true);
  save();
  render();
  if (page === 'today' && !toast && msg && $('say').getBoundingClientRect().bottom < 20) {
    offer = '';
    toast = msg;
    snack();
  }
};

// ยาและลำดับการกินของช่วงที่เปิดอยู่
const waitDays = () =>
  today < s.start ? Math.round((new Date(s.start + 'T12:00') - new Date(today + 'T12:00')) / 864e5) : 0;
const clockOf = (ts) => {
  const t = new Date(ts);
  return hhmm(t.getHours() + t.getMinutes() / 60);
};
const medName = (k) => esc(s.meds?.[k.split(':')[0]]?.n || 'ยาที่ลบแล้ว');
const tabCount = (d, k) => {
  const mine = medsOf(d).filter((x) => tabOf(x.slice(-1)) === k);
  return { c: cnt(d, k) + mine.filter((x) => d.r?.[x]).length, a: coreIn(k, d).length + mine.length };
};
const stepsNow = () => {
  const d = day();
  return planDay(
    s.meds,
    today,
    Object.keys(S).filter((k) => coreIn(k).length),
  )
    .filter((x) => x.tab === cur)
    .map((x) => ({ ...x, done: x.kind === 'med' ? d.r?.[x.key] : coreIn(cur).every((i) => has(cur, i)) }));
};
const nextStep = () => stepsNow().find((x) => !x.done);
const medWait = () => waitUntil(s.meds, { ...day(key(ago(1))).r, ...day().r }, Date.now());
const askWait = () => {
  const w = medWait();
  if (!w || forced) {
    forced = false;
    return false;
  }
  forced = true;
  go(`เพิ่งกิน${w.med.n} ตั้งไว้ให้เว้น ${w.med.g} ชม. รอถึง ${clockOf(w.until)} ถ้ากินไปแล้วแตะอีกครั้ง`);
  return true;
};
const fillDay = (d, ts) => {
  coreOf(d).forEach((c) => (d.t[c] ??= ts));
  d.r ??= {};
  medsOf(d).forEach((k) => (d.r[k] ??= ts));
};
const PILL =
  '<svg class="i" viewBox="0 0 38 40" aria-hidden="true"><g transform="rotate(-35 19 20)"><rect x="4" y="12" width="30" height="15" rx="7.5" fill="#fff" stroke="#17293b" stroke-width="2"/><path d="M19 12h7.500a7.500 7.500 0 0 1 0 15H19z" fill="#4b5fc4" stroke="#17293b" stroke-width="2"/></g></svg>';
function stepView(plan, todo) {
  const now = new Date(),
    H = now.getHours() + now.getMinutes() / 60,
    next = todo[0],
    w = medWait();
  $('steps').innerHTML = plan
    .map((x, n) => {
      const isMed = x.kind === 'med',
        left = coreIn(cur).filter((i) => !has(cur, i)).length,
        late = isMed && !x.done && cur === slotNow() && H > x.t + 3;
      const name = isMed ? esc(x.med.n) : `อาหารเสริม ${coreIn(cur).length} อย่าง`;
      const sub = x.done
        ? isMed
          ? `กินแล้ว${x.done > 1 ? ' ' + clockOf(x.done) : ''}`
          : 'กินครบแล้ว'
        : late
          ? 'เลยเวลาแล้ว ดูฉลากก่อน อย่ากินเบิ้ล'
          : isMed
            ? [esc(x.med.d), x.slot === 'z' ? WHEN.z : FOOD[x.med.r]].filter(Boolean).join(' ')
            : x.clash
              ? 'หาเวลาเว้นจากยาไม่ได้ ถามเภสัชกรก่อน'
              : x.moved
                ? 'เลื่อนให้ห่างจากยาแล้ว'
                : left < coreIn(cur).length
                  ? `เหลืออีก ${left} อย่าง`
                  : 'พร้อมอาหาร';
      const at = !isMed && !x.done && w ? clockOf(w.until) : hhmm(x.t);
      return `<button class="stp ${x.done ? 'ok' : ''} ${x === next ? 'nx' : ''}" id="st-${x.key.replace(':', '-')}" data-step="${x.key}" ${isMed ? `aria-pressed="${!!x.done}"` : ''}><em>${x.done ? '✓' : n + 1}</em><time>${at}</time>${isMed ? PILL : icon(coreIn(cur)[0])}<span><b>${name}</b><small>${sub}</small></span></button>`;
    })
    .join('');
  if (next?.kind === 'med')
    $('all').innerHTML =
      `<span class="nxt">${plan.indexOf(next) + 1}. กิน${esc(next.med.n)}แล้ว<small>${esc(next.med.d)}</small></span>`;
  else if (next && w)
    $('all').innerHTML =
      `<span class="nxt">รอถึง ${clockOf(w.until)}<small>แล้วค่อยกินอาหารเสริม ห่างจาก${esc(w.med.n)}</small></span>`;
  else if (!next)
    $('all').innerHTML = `ช่วง${S[cur].n}เรียบร้อย ${coreIn(cur).length ? `<u>${seeI ? 'ซ่อน' : 'ดูหรือแก้'}</u>` : ''}`;
}
function takeMed(x) {
  const d = day();
  if (d.r?.[x.key]) {
    push();
    delete edit().r[x.key];
    return go(`เอา${x.med.n} ออกแล้ว`);
  }
  // ยาที่ต้องเว้นช่วง ถ้าเพิ่งกินอาหารเสริมไป ให้ผู้ใช้ตัดสินใจก่อน
  const lastSup = Math.max(0, ...supTimes(d).filter((t) => t > 1));
  if (x.med.g > 0 && !forced && Date.now() - lastSup < x.med.g * HR) {
    forced = true;
    return go(`เพิ่งกินอาหารเสริมไป ตั้งไว้ให้เว้น ${x.med.g} ชม. ถามเภสัชกรก่อน ถ้ากินไปแล้วแตะอีกครั้ง`);
  }
  forced = false;
  push();
  const e = edit();
  (e.r ??= {})[x.key] = Date.now();
  go(
    x.med.g > 0
      ? `จดแล้ว กินอาหารเสริมได้ตั้งแต่ ${clockOf(Date.now() + x.med.g * HR)}`
      : `จดแล้ว กิน${x.med.n} ${clockOf(Date.now())}`,
  );
}
$('steps').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const x = stepsNow().find((q) => q.key === b.dataset.step);
  if (x?.kind === 'med') takeMed(x);
  else if (x?.done) {
    seeI = !seeI;
    render();
  } else batch();
  $(b.id)?.focus({ preventScroll: true });
};
function batch() {
  const rest = coreIn(cur).filter((i) => !has(cur, i));
  if (!rest.length || askWait()) return;
  const w = cofWait(),
    hold = w && rest.includes('dx');
  if (hold && rest.length === 1) return go(`รอ Double X อีก ${w} นาทีนะ ถ้ากินไปแล้วแตะที่ Double X`);
  push();
  rest.forEach((i) => {
    if (!(hold && i === 'dx')) take(cur, i);
  });
  go(hold ? `จดแล้ว เหลือ Double X รออีก ${w} นาที` : '');
}
function tap(i) {
  if (has(cur, i)) {
    push();
    untake(cur + i);
    return go(`เอา ${I[i].n} ออกแล้ว`);
  }
  if (i === 'dx' && cofWait() && !forced) {
    forced = true;
    return go(`เพิ่งดื่มกาแฟ/ชา รออีก ${cofWait()} นาที ถ้ากินไปแล้วแตะอีกครั้ง`);
  }
  if (!forced && askWait()) return;
  forced = false;
  push();
  take(cur, i);
  go();
}
// จดจากประโยค คืน { ok, text } โดย ok = false แปลว่ายังไม่ได้จดอะไร
function note(raw) {
  const r = parse(
      raw,
      Object.entries(s.meds || {}).map(([id, m]) => ({ id, n: m.n })),
    ),
    fail = (text) => ({ ok: false, text });
  if (r.undo) {
    if (!hist.length) return fail('ยังไม่มีอะไรให้ย้อนกลับ');
    undo();
    return { ok: true, text: 'ย้อนกลับให้แล้ว' };
  }
  if (r.ask) return fail('จดให้เฉพาะสิ่งที่กินแล้วนะ กินแล้วค่อยบอกอีกที');
  const some = r.yes.length || r.no.length || r.all;
  if (r.yesterday) {
    if (!r.all) return fail('เรื่องของเมื่อวาน แก้ได้ที่หน้าสวน แตะวันนั้นแล้วเลือกได้เลย');
    if (key(ago(1)) < s.start) return fail(`เมื่อวานอยู่ก่อนวันเริ่ม (${th(new Date(s.start + 'T12:00'))})`);
    push();
    const d = editN(1);
    coreOf(d).forEach((c) => (d.t[c] ??= 1));
    return { ok: true, text: 'เติมอาหารเสริมของเมื่อวานครบแล้ว' };
  }
  const tab = r.slot || cur,
    mine = medsOf(day()),
    open = mine.filter((k) => !day().r?.[k]),
    here = open.filter((k) => (r.bed ? k.endsWith(':z') : tabOf(k.slice(-1)) === tab)),
    title = (k) => s.meds[k.split(':')[0]].n;
  // ยา: จดเฉพาะเมื่อรู้แน่ว่าเป็นตัวไหน มื้อไหน ไม่เดา
  const doses = [],
    already = [];
  for (const id of r.med) {
    const all = open.filter((k) => k.startsWith(id + ':')),
      k = here.find((x) => x.startsWith(id + ':')) || (all.length === 1 ? all[0] : null);
    if (k) doses.push(k);
    else if (all.length) return fail(`${s.meds[id].n} มื้อไหน ลองบอกด้วย เช่น เช้า หรือก่อนนอน`);
    else already.push(s.meds[id].n);
  }
  if (r.medAny) {
    if (!here.length) return fail(mine.length ? 'ยาช่วงนี้จดครบแล้ว' : 'ยังไม่มียาในรายการ กดเพิ่มยาก่อนนะ');
    if (here.length > 1 && !r.medAll) return fail(`ยาตัวไหน ${here.map(title).join(' หรือ ')}`);
    doses.push(...here);
  }
  if (!some && !r.cof && r.lift === null && !doses.length && !r.medNo.length && !r.meal && !r.feel)
    return fail(
      already.length
        ? `${already.join(', ')} จดไปแล้ว หรือวันนี้ไม่ต้องกิน`
        : 'ยังไม่เข้าใจ ลองแบบนี้ กินครบแล้ว, กินโปรตีนแล้ว, กินยาแล้ว, มื้อเย็นจุก, วันนี้สดชื่น',
    );
  push();
  if (r.slot && (some || doses.length)) cur = r.slot;
  const d = edit(),
    out = [],
    wait = some && medWait();
  if (r.lift !== null) {
    d.lift = r.lift;
    out.push(r.lift ? 'วันนี้วันเวท ลุยเลย' : 'รับทราบ วันนี้พัก');
  }
  if (doses.length) {
    d.r ??= {};
    doses.forEach((k) => (d.r[k] = Date.now()));
    out.push(`จดแล้ว ${doses.map(title).join(', ')} ${clockOf(Date.now())}`);
    const g = Math.max(...doses.map((k) => s.meds[k.split(':')[0]].g || 0));
    if (g) out.push(`กินอาหารเสริมได้ตั้งแต่ ${clockOf(Date.now() + g * HR)}`);
  }
  if (already.length) out.push(`${already.join(', ')} จดไปแล้ว`);
  for (const id of r.medNo) {
    const k = mine.find((x) => x.startsWith(id + ':') && tabOf(x.slice(-1)) === tab);
    if (k && d.r) delete d.r[k];
    out.push(`${s.meds[id].n} ยังไม่ได้กิน`);
  }
  if (some) {
    const inPlan = (k, i) => coreIn(k).includes(i) || S[k].opt.includes(i),
      home = (i) => [cur, 'a', ...Object.keys(S)].find((k) => inPlan(k, i));
    if (r.all)
      coreIn(cur)
        .filter((i) => !r.no.includes(i))
        .forEach((i) => take(cur, i));
    let zn = false;
    const more = /เพิ่ม|อีก/.test(raw);
    // นอกชุดหลักทั้งหมด: บอกชื่อที่จด ไม่ต้องสรุปความคืบหน้าของชุด
    const added = [];
    let side = 0;
    r.yes.forEach((i) => {
      if (i === 'z' && zinc() >= 3) zn = true;
      const at = inPlan(cur, i) ? cur : inPlan('a', i) ? 'a' : '',
        k = at + i,
        plan = !!at;
      // ของนอกแผนของช่วงนี้ หรือบอกว่ากินเพิ่ม ให้จดเป็นรายการเพิ่ม
      const old = more || !loose(i) ? [] : loggedOf(d, i);
      if (!more && at === 'a' && d.t[k]) old.push({ s: slotOf(k, d.t[k]) });
      if (old.length) {
        out.push(`${I[i].n} วันนี้จดไว้แล้ว ช่วง${S[old[0].s].n} ไม่นับซ้ำ ถ้ากินอีกพิมพ์ว่า กิน ${I[i].n} เพิ่ม`);
        side++;
        return;
      }
      // อยู่ในแผนของช่วงอื่น: ช่วงก่อนหน้าคือเพิ่งนึกได้ ช่วงหลังจากนี้คือกินก่อนเวลา
      if (!more && !plan && !loose(i) && coreOf(d).some((q) => q.slice(1) === i)) {
        const open = coreOf(d).find((q) => q.slice(1) === i && !d.t[q]);
        side++;
        if (!open) return void out.push(`${I[i].n} วันนี้จดครบแล้ว ไม่นับซ้ำ ถ้ากินอีกพิมพ์ว่า กิน ${I[i].n} เพิ่ม`);
        if (ORDER.indexOf(open[0]) < ORDER.indexOf(cur)) {
          take(open[0], i);
          return void out.push(`จดแล้ว ${nameIn(open)}`);
        }
        shiftDose(0, open, cur);
        return void out.push(`จดแล้ว ${I[i].n} ${S[cur].n} แทนช่วง${S[open[0]].n}`);
      }
      if ((more && (!plan || d.t[k])) || (!plan && loose(i)) || !home(i)) {
        addExtra(0, { i, n: I[i].u, s: cur });
        added.push(i);
        side++;
      } else {
        take(home(i), i);
        if (at === 'a') {
          out.push(`จดแล้ว ${I[i].n} ${S[cur].n}`);
          side++;
        }
      }
    });
    r.no.forEach((i) => d.t[home(i) + i] && untake(home(i) + i));
    const q = { n: S[cur].n, core: coreIn(cur) },
      rest = q.core.filter((i) => !d.t[cur + i]);
    if (added.length) out.push(`จดแล้ว ${names(added)} ${q.n} (กินเพิ่ม)`);
    if (r.all || r.no.length || side < r.yes.length)
      out.push(
        q.core.length
          ? `จดแล้ว ชุด${q.n} ${q.core.length - rest.length}/${q.core.length}${rest.length ? ' เหลือ ' + names(rest) : ' ครบ'}`
          : 'จดแล้ว',
      );
    if (r.all && anyLeft(d).length) out.push(`เหลือ ${names(anyLeft(d))} กินเวลาไหนก็ได้`);
    if (zn) out.push('Zinc ครบ 3 ครั้งใน 7 วันแล้ว พักก่อนนะ');
    if (wait) out.push(`ระวัง ${wait.med.n} ตั้งไว้ให้เว้นถึง ${clockOf(wait.until)}`);
    // บอกว่ากินครบ ไม่ได้แปลว่ากินยาด้วย
    const left = medsOf(d).filter((k) => tabOf(k.slice(-1)) === cur && !d.r?.[k]);
    if (r.all && left.length) out.push(`ยังไม่ได้จดยา ${left.map(title).join(', ')}`);
  }
  if (r.cof) {
    const last = Math.max(0, ...Object.keys(d.t).map((k) => (k.slice(1) === 'dx' ? d.t[k] : 0)));
    d.cof = Date.now();
    out.push(
      last && Date.now() - last < HR
        ? 'จดกาแฟ/ชาแล้ว ครั้งหน้าเว้นจาก Double X 1–2 ชม.นะ'
        : 'จดกาแฟ/ชาแล้ว เว้น Double X 1–2 ชม.',
    );
  }
  if (r.meal) {
    const k = r.meal.k || mealNow();
    eatMeal(d, k, r.meal.size);
    out.push(`${FN[k]} ${FS[r.meal.size]}${r.meal.guess ? ' ถ้าจุกหรือไม่อิ่ม บอกได้' : ''}`);
  }
  if (r.feel) {
    d.feel = r.feel;
    out.push(`วันนี้${FL[r.feel]}`);
  }
  return { ok: true, text: out.join(' · ') };
}
const EX = ['กินครบแล้ว', 'กินครบแล้ว ข้ามโปรตีน', 'กินยาแล้ว', 'มื้อนี้พอดี', 'เพิ่งดื่มกาแฟ', 'วันนี้สดชื่น'];
$('ex').innerHTML = EX.map((t, i) => `<button id="ex-${i}">${t}</button>`).join('');
$('ex').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) tell(b.textContent);
};
$('tabs').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    cur = b.dataset.k;
    seeI = askOpen = false;
    yAck = '';
    forced = false;
    go();
    $('tab-' + cur).focus({ preventScroll: true });
  }
};
$('items').onclick = (e) => {
  const b = e.target.closest('button');
  if (b?.dataset.x) {
    push();
    dropExtra(0, b.dataset.x);
    return go();
  }
  if (b?.dataset.any) {
    const i = b.dataset.any;
    if (!day().t['a' + i] && !forced && askWait()) return;
    forced = false;
    push();
    if (day().t['a' + i]) untake('a' + i);
    else take('a', i);
    go();
    return $('it-a-' + i)?.focus({ preventScroll: true });
  }
  if (b) {
    const i = b.dataset.i;
    tap(i);
    $('it-' + i)?.focus({ preventScroll: true });
  }
};
$('all').onclick = (e) => {
  const x = nextStep();
  if (!x) {
    seeI = !seeI;
    return render();
  }
  if (x.kind === 'med') takeMed(x);
  else batch();
  // ปุ่มเปลี่ยนเป็นขั้นถัดไปทันที กันแตะเบิ้ลแล้วจดยาตัวถัดไปโดยไม่ตั้งใจ (แต่ให้แตะยืนยันได้)
  block = e.timeStamp + (forced ? 300 : 900);
  bEl = $('all');
};
$('lift').onclick = () => {
  push();
  const d = edit();
  d.lift = !d.lift;
  go(
    d.lift
      ? S[cur].opt.includes('z')
        ? zinc() < 3
          ? 'วันเวท เพิ่ม Zinc ได้ถ้าเหงื่อออกมาก'
          : 'Zinc ครบ 3 ครั้งใน 7 วันแล้ว วันนี้พัก'
        : ruleOf('k').q === 'l' && uses('k') && ruleOf('k').w.length
          ? `วันเวท ${ruleOf('k').w[0] === 'e' ? 'เย็นนี้' : ''}เพิ่ม BodyKey ได้`
          : 'วันนี้วันเวท ลุยเลย'
      : 'รับทราบ วันนี้พัก',
  );
};
$('cof').onclick = () => {
  // note() เก็บสภาพก่อนแก้ให้เองแล้ว แต่ไม่บันทึกและไม่วาดหน้าใหม่
  if (!cofWait()) return go(note('เพิ่งดื่มกาแฟ').text);
  push();
  edit().cof = 0;
  go('เอากาแฟ/ชาออกแล้ว');
};
$('rng').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    view = b.dataset.v;
    pick = null;
    progress();
  }
};
$('row').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    pick = pick === +b.dataset.n ? null : +b.dataset.n;
    progress();
    $('d-' + b.dataset.n)?.focus({ preventScroll: true });
  }
};
$('src').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    demo = b.dataset.v === '1';
    view = '';
    pick = null;
    progress();
  }
};
const setFeel = (n, v) => {
  push();
  const d = editN(n);
  d.feel = d.feel === v ? 0 : v;
};
$('feel').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    const v = +b.dataset.v;
    if (isDemo()) {
      demo = false;
      pick = null;
      view = 'd';
    }
    setFeel(pick ?? 0, v);
    go();
    $('fe-' + v).focus({ preventScroll: true });
  }
};
$('feel0').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    askOpen = true;
    setFeel(0, +b.dataset.v);
    go('จดแล้ว ดูย้อนหลังได้ที่สวน');
  }
};
$('tg').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const k = b.dataset.k;
  push();
  if (b.dataset.x) {
    dropExtra(pick ?? 0, b.dataset.x);
    return go();
  }
  const n = pick ?? 0,
    d = editN(n);
  if (k === 'off') d.off = !d.off;
  else if (k === 'all') [...coreOf(d), ...medsOf(d)].forEach((q) => setDose(n, q, true));
  else setDose(n, k, !doneOn(n, k));
  go();
  ($('g-' + k) || $('g-off')).focus({ preventScroll: true });
};
const SM = matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
  NAMES = ['today', 'garden', 'nut', 'shelf', 'me', 'ob', 'scan', 'med', 'own', 'add', 'inst'],
  PG = ['stage', 'prog', 'nut', 'shelf', 'me', 'ob', 'scan', 'med', 'own', 'add', 'inst'];
const show = (p) => {
  page = p;
  planN = 0;
  warned = '';
  pick = null;
  openM = fe.k = '';
  oneSeen = seeI = false;
  openI = '';
  all = askOpen = false;
  yAck = '';
  seq = [];
  ordQ = {};
  // เปลี่ยนหน้าแล้วปุ่มยกเลิกยังอยู่จนครบเวลา
  if (!offer) toast = '';
  msg = bellNote = '';
  $('nr').hidden = true;
  for (const i of PG) $(i).style.minHeight = '';
  render();
  free = true;
  scrollTo(0, 0);
};
$('eh').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    ev = b.dataset.v;
    nutri();
    $(b.id).focus({ preventScroll: true });
  }
};
for (const i of ['meal', 'ms'])
  $(i).onclick = (e) => {
    const x = e.target.closest('[data-e]');
    if (x) return dishTap(x);
    const o = e.target.closest('[data-o]');
    if (o) {
      fe.k = '';
      openM = o.dataset.o;
      eat();
      return;
    }
    const b = e.target.closest('[data-f]');
    if (b) {
      const { f, v } = b.dataset;
      if (i === 'ms') openM = f;
      logFood(f, +v);
      $(i).querySelector(`[data-f="${f}"][data-v="${v}"]`)?.focus({ preventScroll: true });
    }
  };
$('ms').oninput = (e) => {
  const g = { 'fe-n': 'n', 'fe-p': 'p', 'fe-q': 'c' }[e.target.id];
  if (!g) return;
  fe[g] = e.target.value;
  if (g !== 'n') return;
  $('fe-c').innerHTML = pickList();
  $('fe-o').hidden = !plainName(fe.n);
};
$('ms').onkeydown = (e) => {
  if (e.key !== 'Enter' || e.isComposing || !e.target.matches('input')) return;
  e.preventDefault();
  if (plainName(fe.n)) $('fe-add').click();
};
{
  let w = 0;
  new ResizeObserver(() => {
    const x = $('nut').clientWidth;
    if (x && x !== w) {
      w = x;
      if (ev === 'e') eat();
    }
  }).observe($('nut'));
}
$('ns').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    nv = b.dataset.v;
    nutri();
  }
};
$('bk').onclick = (e) => {
  const b = e.target.closest('.bb');
  if (b) {
    nk = b.dataset.k;
    nutri();
    $('n-' + nk).focus({ preventScroll: true });
    free = true;
    const need = $('one').getBoundingClientRect().bottom + 104 - innerHeight,
      room = $('n-' + nk).getBoundingClientRect().top - 70;
    if (need > 0 && room > 0 && !oneSeen) scrollBy({ top: Math.min(need, room), behavior: SM });
    oneSeen = true;
  }
};
$('pro').onclick = (e) => {
  if (e.target.closest('#tome')) show('me');
};
$('nav').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (shelfV === 'menu') setShelf('plan');
  show(b.dataset.p);
};
let ct = 0;
$('stock').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  clearTimeout(ct);
  const d = b.dataset;
  if (b.id === 'done') {
    all = false;
    seq = [];
    s.okf = 1;
    free = true;
    put('ปรับจำนวนแล้ว');
    return scrollTo(0, 0);
  }
  if (d.o) {
    if (all) return;
    openI = openI === d.o ? '' : d.o;
    toast = '';
    stock();
    return $(b.id).focus({ preventScroll: true });
  }
  if (d.ref) {
    push();
    if (d.ref[0] === '+') dropExtra(+d.un, d.ref.slice(1));
    else setDose(+d.un, d.ref, false);
    return go();
  }
  if (d.own) return openOwn(d.own);
  if (d.eat) {
    push();
    cur = slotNow();
    addExtra(0, { i: d.eat, n: I[d.eat].u, s: cur });
    return go();
  }
  const i = d.l || d.s || d.z;
  if (!i) return;
  push();
  s.okf = 1;
  const q = split(i),
    x = I[i];
  if (d.l) setLeft(i, q.sealed * x.box + Math.max(x.u, Math.round((d.v * x.box) / x.u) * x.u), +d.v < 1);
  else if (d.s && x.f) setLeft(i, (left(i) || 0) + d.v * (x.box || stepOf(x.unit, x.u)));
  else if (d.s) {
    const n = Math.max(0, q.sealed + +d.v);
    setLeft(i, left(i) + (n - q.sealed) * x.box, s.stock[i]?.e);
  } else setLeft(i, 0);
  put(
    d.z
      ? `${x.n} หมดแล้ว กินครั้งหน้าจะเริ่มนับกล่องใหม่ให้`
      : all
        ? ''
        : `${x.n} เหลือ${s.stock[i].e ? 'ราว ' : ' '}${qty(i, left(i))}`,
    b.id,
  );
};
$('mysop').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const { so, sp, sk, sm, sx } = b.dataset;
  if (so) {
    sopI = sopI === so ? '' : so;
    stock();
    return $(b.id).focus({ preventScroll: true });
  }
  const i = sp || sopI,
    sop = { ...s.sop },
    P = plan();
  if (!i) return;
  push();
  delete ordQ[i];
  if (sx) {
    delete sop[i];
    sopI = '';
  } else if (sp) {
    sop[i] = P.sent ? addMonth(P.m, 1) : P.m;
    sopI = i;
  } else {
    const g = progOf(sop[i], P.m),
      t = sk || g.type;
    sop[i] = (sm ? addMonth(g.start, +sm) : g.start) + (t === '6' ? '' : '/' + t);
  }
  s.sop = sop;
  put(
    sx
      ? `เลิกนับ ${I[i].n} เป็น SOP แล้ว`
      : sp
        ? `${I[i].n} นับเป็น SOP แล้ว`
        : sk
          ? `${I[i].n} เป็นแบบ ${PROG[sk].n}แล้ว`
          : `${I[i].n} เริ่มนับ ${monthOf(sop[i].slice(0, 7), MY)}`,
    sx || sp ? 'so-' + i : b.id,
  );
};
$('sopn').onclick = (e) => {
  if (!e.target.closest('button')) return;
  setShelf('stock');
  show('shelf');
  $('ord').scrollIntoView({ block: 'start' });
};
$('ord').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const R = plan(),
    P = R.q;
  if (b.id === 'unsent') {
    push();
    ordQ = Object.fromEntries(Object.keys(P).map((i) => [i, P[i]]));
    s.ord = null;
    return put('แก้รายการได้เลย', 'sent');
  }
  if (b.dataset.q) {
    const i = b.dataset.q;
    ordQ[i] = Math.max(0, Math.min(9, (ordQ[i] ?? P[i]) + +b.dataset.v));
    stock();
    return $(b.id)?.focus({ preventScroll: true });
  }
  const q = Object.fromEntries(Object.entries(R.sent ? P : { ...P, ...ordQ }).filter((x) => x[1] > 0));
  push();
  s.ord = b.id === 'sent' ? { m: R.m, q } : { m: R.m, q, in: 1 };
  if (b.id === 'sent') {
    ordQ = {};
    block = e.timeStamp + 1200;
    put('จดว่าสั่งแล้ว ของมาถึงเมื่อไหร่ค่อยกดเติม', 'got');
    bEl = $('got');
    return;
  }
  Object.entries(q).forEach(([i, n]) => addLeft(i, n * I[i].box));
  s.log.push({ d: today, q });
  s.okf = 1;
  ordQ = {};
  put(
    'เติมของแล้ว ' +
      Object.entries(q)
        .map(([i, n]) => I[i].n + ' ' + n)
        .join(', '),
  );
  block = e.timeStamp + 1200;
  bEl = $('got');
};
$('vs').onclick = (e) => {
  const v = e.target.closest('button')?.dataset.v;
  if (!v) return;
  setShelf(v);
  openI = '';
  stock();
};
$('wk').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.day) {
    planN = +b.dataset.day;
    warned = '';
    week();
    return $(b.id)?.focus({ preventScroll: true });
  }
  if (b.dataset.add) return openAdd(planN);
  if (b.dataset.off) {
    const i = b.dataset.off,
      w = ruleOf(i).w[0];
    push();
    addExtra(planN, { i, n: I[i].u, s: w !== 'a' ? w : planN ? 'm' : slotNow() });
    return go();
  }
  if (b.dataset.x) {
    push();
    dropExtra(planN, b.dataset.x);
    return go();
  }
  if (b.dataset.dose) {
    const k = b.dataset.dose,
      on = !doneOn(planN, k),
      w = on && !planN && warned !== k ? tooSoon(k) : '';
    if (w) {
      warned = k;
      return snackNow(`${w} ถ้ากินไปแล้วแตะอีกครั้ง`);
    }
    warned = '';
    push();
    setDose(planN, k, on);
    go();
    return $(b.id)?.focus({ preventScroll: true });
  }
  const id = b.dataset.w;
  if (s.meds?.[id]) return openMed(id);
  // ไปดูรายละเอียดของตัวนั้น เลื่อนให้เห็นทันที
  setShelf('stock');
  openI = id;
  free = true;
  stock();
  const h = $('h-' + id);
  h?.scrollIntoView({ block: 'center' });
  h?.focus({ preventScroll: true });
};
$('jo').onclick = () => {
  free = true;
  $('ord').scrollIntoView({ behavior: SM });
  ($('sent') || $('got'))?.focus({ preventScroll: true });
};
$('f1').onclick = () => {
  push();
  s.okf = 1;
  put('เริ่มนับจากของใหม่ทุกอย่าง');
};
$('fo').onclick = () => {
  all = true;
  openI = '';
  s.okf = 1;
  free = true;
  put('');
  scrollTo(0, 0);
};
$('bc1').onclick = async () => {
  const t = JSON.stringify({ ...s, draft: '' });
  $('bt').value = t;
  try {
    await navigator.clipboard.writeText(t);
    $('bm').textContent = 'คัดลอกแล้ว';
  } catch {
    $('bt').select();
    $('bm').textContent = 'เลือกข้อความไว้ให้แล้ว กดคัดลอกเอง';
  }
};
$('br').onclick = () => {
  let o;
  try {
    o = JSON.parse($('bt').value);
  } catch {}
  const c = clean(o);
  if (!c) {
    $('bm').textContent = 'ข้อมูลไม่ครบ ลองคัดลอกใหม่';
    return;
  }
  push();
  s = { ...s, use: null, meds: {}, own: {}, plan: {}, menu: {}, sop: {}, ord: null, ...c, okf: 1 };
  $('bt').value = '';
  $('bm').textContent = '';
  seq = [];
  free = true;
  put('นำข้อมูลกลับมาแล้ว');
};
$('tu').onclick = () => undo();
$('tr').onclick = () => undo(true);
$('y1').onclick = () => {
  push();
  const g = Math.max(1, gap());
  for (let n = 1; n <= g; n++) {
    const d = editN(n);
    fillDay(d, 1);
  }
  yAck = g > 1 ? `เติมให้ ${g} วันแล้ว` : 'เติมเมื่อวานให้แล้ว';
  go(yAck);
};
$('y2').onclick = () => {
  push();
  for (let n = gap(); n > 0; n--) editN(n).off = true;
  go((yAck = 'พักไว้ให้แล้ว ไม่นับในค่าเฉลี่ย'));
};
$('y0').onclick = () => {
  push();
  s.oky = key(ago(1));
  yAck = 'เก็บของเมื่อวานตามเดิม';
  go();
};
function undo(again = false) {
  const [from, to] = again ? [redo, hist] : [hist, redo];
  if (!from.length) return;
  to.push(snap());
  const before = JSON.parse(snap());
  Object.assign(s, JSON.parse(from.pop()));
  useOwn();
  setUsed(s.use);
  yAck = '';
  acted = forced = false;
  const what = whatChanged(before);
  offer = again ? 'undo' : 'redo';
  const text = what
    ? what.replace(/^จดแล้ว/, 'กลับเป็นกินแล้ว').replace(/^เอาออกแล้ว/, 'กลับเป็นยังไม่กิน')
    : again
      ? 'ทำใหม่แล้ว'
      : 'ยกเลิกแล้ว';
  msg = '';
  toast = text;
  save();
  render();
}
$('undo').onclick = () => undo();
$('redo').onclick = () => undo(true);
$('note').value = s.draft || '';
$('note').oninput = () => {
  s.draft = $('note').value;
  save();
};
// คำตอบขึ้นใต้ช่องพิมพ์ ตรงที่สายตาอยู่
const answer = (text, ok) => {
  $('nr').hidden = false;
  $('nr').className = ok ? 'ok' : '';
  $('nr').firstElementChild.textContent = text;
  $('nu').hidden = !ok || !hist.length;
};
function tell(text) {
  const v = text.trim();
  if (!v) {
    answer('พิมพ์ว่ากินอะไรแล้ว หรือแตะตัวอย่างด้านล่าง', false);
    return $('note').focus();
  }
  const { ok, text: reply } = note(v);
  if (ok) {
    $('note').value = s.draft = '';
    go(reply);
    toast = '';
    snack();
    $('note').blur();
  }
  answer(reply, ok);
}
$('nf').onsubmit = (e) => {
  e.preventDefault();
  tell($('note').value);
};
$('nu').onclick = () => {
  undo();
  answer('ย้อนกลับให้แล้ว', false);
};
$('stock').onchange = (e) => {
  const i = e.target.dataset.i,
    v = e.target.value;
  if (!i || v === '') return;
  push();
  s.okf = 1;
  setLeft(i, Math.min(9999, Math.max(0, +v || 0)));
  save();
  clearTimeout(ct);
  ct = setTimeout(() => put(`${I[i].n} เหลือ ${qty(i, left(i))}`), 260);
};
$('stock').onkeydown = (e) => {
  if (e.key === 'Enter' && e.target.matches('input')) e.target.blur();
};
addEventListener('keydown', (e) => {
  if (
    page === 'ob' ||
    page === 'scan' ||
    page === 'med' ||
    page === 'add' ||
    page === 'own' ||
    page === 'inst' ||
    e.target.matches('input') ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey
  )
    return;
  const k = e.code;
  if (/^(Digit[1234]|Key[GN])$/.test(k) && page !== 'today') show('today');
  if (k === 'Digit1' || k === 'Digit2' || k === 'Digit3' || k === 'Digit4') {
    cur = tabsNow()[+k[5] - 1] || cur;
    go();
  } else if (k === 'KeyG') batch();
  else if (k === 'KeyN') {
    e.preventDefault();
    $('note').focus();
  } else if (k === 'KeyZ') undo(e.shiftKey);
});
// เข้าแอปเมื่อไร แท็บจะไปช่วงเวลานั้นเอง ถ้าเปิดค้างไว้จะเปลี่ยนเมื่อข้ามช่วง
let clockSlot = slotAt();
const roll = (back) => {
  const now = slotNow(),
    turn = back ? cur !== now : now !== clockSlot;
  clockSlot = now;
  if (key() !== today) {
    today = key();
    cur = now;
    hist = [];
    redo = [];
    go();
  } else if (turn) {
    cur = now;
    seeI = askOpen = forced = false;
    yAck = msg = '';
    render();
  } else if (day().cof) render();
};
setInterval(() => roll(false), 6e4);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopCam();
  else roll(true);
});
addEventListener('pageshow', (e) => {
  if (e.persisted) roll(true);
});
const mini = (n) =>
  `<ellipse cx="180" cy="300" rx="104" ry="9" fill="#17293b" opacity=".18"/><circle cx="180" cy="180" r="128" fill="#fff" opacity=".28"/><path d="M88 196Q58 214 62 206M272 196Q302 214 298 206" stroke="#fff" stroke-width="20" stroke-linecap="round" fill="none"/><g transform="translate(103 -83) scale(.77)"><g class="grow">${n < 0 ? '' : tree(n)}</g></g><path d="M180 70c66 0 104 52 104 124 0 68-42 106-104 106S76 262 76 194C76 122 114 70 180 70z" fill="#fff"/><ellipse cx="112" cy="142" rx="13" ry="8" fill="#ffb3a0"/><ellipse cx="248" cy="142" rx="13" ry="8" fill="#ffa48f"/>${n > 7 ? '<path d="M128 124q10-12 20 0M212 124q10-12 20 0" fill="none" stroke="#17293b" stroke-width="5" stroke-linecap="round"/><path d="M158 131q22 30 44 0z" fill="#b83a2b"/>' : '<circle cx="138" cy="122" r="8" fill="#17293b"/><circle cx="222" cy="122" r="8" fill="#17293b"/><circle cx="141" cy="119" r="2.600" fill="#fff"/><circle cx="225" cy="119" r="2.600" fill="#fff"/><path d="M166 132q14 13 28 0" fill="none" stroke="#17293b" stroke-width="4.500" stroke-linecap="round"/>'}<ellipse cx="180" cy="212" rx="80" ry="57" fill="#d8f1fb"/><path d="M116 196q8-26 34-34" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" opacity=".85"/>`;
const pro = () => {
  const k = s.kg || 60;
  return `${Math.round(k * PL())} กรัม`;
};
// sync ระหว่างเครื่อง เปิดเมื่อผู้ใช้เลือกเอง
const SKEY = 'imm1-sync';
let syOpen = '',
  syState = '',
  syTimer = 0;
const sync = createSync(
  SYNC || {},
  {
    load: () => {
      try {
        return JSON.parse(store.getItem(SKEY));
      } catch {
        return null;
      }
    },
    store: (v) => {
      try {
        if (v) store.setItem(SKEY, JSON.stringify(v));
        else store.removeItem(SKEY);
      } catch {}
    },
  },
  {
    get: () => shared(s),
    set: (v) => {
      const old = shared(s);
      const {
        start,
        days,
        stock,
        log,
        use,
        name,
        goal,
        kg,
        cm,
        okf,
        oky,
        meds,
        own,
        plan,
        menu,
        sop,
        ord,
        kept: keptAt,
      } = v;
      s = {
        ...s,
        start,
        days,
        stock,
        log,
        use: use ?? null,
        name,
        goal,
        kg,
        cm,
        okf,
        oky,
        meds: meds || {},
        own: own || {},
        plan: plan || {},
        menu: menu || {},
        sop: sop || {},
        ord: ord || null,
        kept: keptAt || {},
      };
      // ย้อนกลับข้ามการ sync จะลบของที่อีกเครื่องจดไว้ จึงเริ่มประวัติใหม่
      rebase(old, shared(s));
      lastN = lastOk = null;
      try {
        store.setItem('imm1', JSON.stringify(s));
      } catch {}
      render();
      bellSoon();
    },
  },
  (x) => {
    syState = x;
    if (page === 'me') syncView();
  },
);
// save() ถูกเรียกก่อนส่วนนี้ได้ จึงประกาศเป็น function
function syncSoon() {
  if (!SYNC || !sync.on) return;
  clearTimeout(syTimer);
  syTimer = setTimeout(() => sync.now(), 1500);
}
// ที่เก็บรหัสไว้แล้ว จำคู่กับรหัส ถ้าเปลี่ยนรหัสต้องเก็บใหม่
const GKEY = 'imm1-kept';
let gOn = false,
  gBusy = '',
  gFile = null;
// s.kept = { ที่เก็บ: { c: ป้ายของรหัส, d: วันที่ } } sync ไปทุกเครื่อง ป้ายบอกได้แค่ว่ารหัสเดิมหรือไม่ ย้อนเป็นรหัสไม่ได้
const tagOf = (t = '') => {
  let h = 2166136261;
  for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return ((h ^ (h >>> 16)) & 65535).toString(16).padStart(4, '0');
};
const keptHere = (k) => {
  try {
    return JSON.parse(store.getItem(GKEY))?.[k] === sync.code;
  } catch {
    return false;
  }
};
const kept = (k) => !!sync.code && (s.kept?.[k]?.c === tagOf(sync.code) || keptHere(k));
const keepMark = (k) => {
  try {
    const o = JSON.parse(store.getItem(GKEY)) || {};
    store.setItem(GKEY, JSON.stringify({ ...o, [k]: sync.code }));
  } catch {}
  s.kept = { ...s.kept, [k]: { c: tagOf(sync.code), d: today } };
  save();
  sync.markSeen();
};
// รหัสอยู่ที่ไหนแล้วบ้าง แอปเปิดดูใน 1Password ไม่ได้ จึงเชื่อตามที่เคยกดยืนยัน
function keptView() {
  const row = (ok, name, text) =>
      `<li class="${ok ? 'y' : ''}"><i aria-hidden="true">${ok ? '✓' : '!'}</i><span><b>${name}</b><small>${text}</small></span></li>`,
    at = (k) => {
      const x = s.kept?.[k];
      return kept(k)
        ? `เก็บแล้ว${x?.d ? ' ' + th(new Date(x.d + 'T12:00')) : ''}`
        : x
          ? 'รหัสเปลี่ยนแล้ว ต้องเก็บใหม่'
          : 'ยังไม่ได้เก็บ';
    };
  $('syk').hidden = !sync.on;
  $('syk').innerHTML = !sync.on
    ? ''
    : '<h4>รหัสนี้เก็บไว้ที่ไหนแล้ว</h4><ul>' +
      row(true, 'เครื่องนี้', lock.on ? 'เก็บแบบเข้ารหัส เปิดด้วย passkey' : 'อยู่ในแอป ถ้าลบแอปหรือเครื่องหายจะหายไปด้วย') +
      row(kept('p'), '1Password หรือรหัสผ่าน iPhone', at('p')) +
      (gOn || s.kept?.g ? row(kept('g'), 'Google Drive', at('g')) : '') +
      '</ul><p>เซิร์ฟเวอร์ไม่มีรหัสนี้ มีแค่ข้อมูลที่เข้ารหัสแล้ว</p>';
}
const btn = (k, t, go = '') => `<button class="${go || 'pill'}" id="sy-${k}" data-sy="${k}">${t}</button>`;
// ยังไม่ได้เก็บรหัสไว้ที่ไหนเลย เตือนด้วยจุดที่เมนูเท่านั้น
function codeDot() {
  $('nme').innerHTML =
    sync.on && !sync.seen && Object.keys(s.days).length > 1 ? '<i aria-label="ยังไม่ได้เก็บรหัสสำรอง">!</i>' : '';
}
function syncView() {
  if (!SYNC) return;
  if (!lkBusy) lockView();
  codeDot();
  const on = sync.on,
    joining = syOpen === 'join',
    when = sync.at ? new Date(sync.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) : '';
  $('sys').textContent = on
    ? {
        busy: 'กำลัง sync',
        offline: 'ออฟไลน์อยู่ จะ sync ให้เมื่อกลับมาต่อเน็ต',
        error: 'ยัง sync ไม่ได้ ข้อมูลในเครื่องยังอยู่ครบ จะลองใหม่ให้เอง',
        unreadable: 'อ่านข้อมูลใน sync ไม่ได้ อาจมาจากแอปรุ่นใหม่กว่า ลองรีเฟรชหน้า',
      }[syState] ||
      (when
        ? `เก็บขึ้นเซิร์ฟเวอร์ล่าสุด ${when} แบบเข้ารหัส${sync.seen ? '' : ' จดรหัสไว้ด้วย ถ้าเครื่องหายต้องใช้รหัสนี้กู้ข้อมูล'}`
        : 'เปิด sync แล้ว')
    : syState === 'gone'
      ? 'ข้อมูล sync ถูกลบหรือเปลี่ยนรหัสจากอีกเครื่อง จึงหยุด sync ข้อมูลในเครื่องนี้ยังอยู่'
      : 'ให้ iPhone กับ Mac เห็นข้อมูลเดียวกัน ไม่ต้องสมัคร ข้อมูลถูกเข้ารหัสในเครื่องก่อนส่ง เราเปิดอ่านไม่ได้';
  if (gBusy) $('sys').textContent = gBusy;
  $('syq').hidden = !(on && syOpen === 'share');
  keptView();
  $('pwf').hidden = !(on && syOpen === 'pass');
  $('syj').hidden = !joining;
  const focus = document.activeElement?.id;
  $('syb').innerHTML = joining
    ? btn('join2', 'เชื่อมเครื่องนี้') + (gOn ? btn('google', 'เอารหัสจาก Google') : '') + btn('back', 'ยกเลิก')
    : on
      ? syOpen === 'erase'
        ? '<p>ลบข้อมูล sync บนเซิร์ฟเวอร์และหยุด sync ทุกเครื่อง ข้อมูลในแต่ละเครื่องยังอยู่</p>' +
          btn('erase2', 'ลบเลย', 'pill bad') +
          btn('back', 'ไม่ลบ')
        : syOpen === 'gask'
          ? '<p>ใน Google Drive มีรหัสของ Meehaeng อีกชุดอยู่แล้ว อยากทำแบบไหน</p>' +
            btn('gjoin', 'รวมกับข้อมูลชุดนั้น') +
            btn('gover', 'เก็บของเครื่องนี้แทน', 'pill bad') +
            btn('back', 'ยกเลิก')
          : syOpen === 'rotate'
            ? '<p>ใช้เมื่อรหัสหลุดไปถึงคนอื่น รหัสเก่าจะเปิดไม่ได้ทันที เครื่องอื่นต้องใส่รหัสใหม่ และต้องเก็บรหัสใหม่อีกครั้ง</p>' +
              btn('rotate2', 'เปลี่ยนรหัสเลย', 'pill bad') +
              btn('back', 'ไม่เปลี่ยน')
            : syOpen === 'passed'
              ? '<p>เปิด 1Password หรือแอปรหัสผ่านดูว่ามีรายการ Meehaeng แล้วหรือยัง ถ้าไม่มี ให้คัดลอกรหัสไปวางเอง</p>' +
                btn('passok', 'มีแล้ว') +
                btn('copy', 'คัดลอกรหัส')
              : syOpen === 'pass'
                ? btn('passok', 'เก็บไว้แล้ว ไปต่อ') + btn('back', 'ปิด')
                : syOpen === 'share'
                  ? btn('copy', 'คัดลอกรหัส') + btn('back', 'ซ่อนรหัส')
                  : btn('pass', 'เก็บใน 1Password / รหัสผ่าน iPhone') +
                    (gOn ? btn('google', kept('g') ? 'อัปเดตใน Google Drive' : 'เก็บใน Google Drive') : '') +
                    btn('share', sync.seen ? 'เชื่อมอีกเครื่อง' : 'ดูรหัสและเชื่อมอีกเครื่อง') +
                    btn('join', 'ใส่รหัสที่เก็บไว้') +
                    btn('rotate', 'เปลี่ยนรหัส') +
                    btn('stop', 'หยุด sync เครื่องนี้') +
                    btn('erase', 'ลบข้อมูลบนเซิร์ฟเวอร์')
      : btn('create', 'เปิด sync') + btn('join', 'ใส่รหัสที่เก็บไว้');
  if (focus?.startsWith('sy-')) $(focus)?.focus({ preventScroll: true });
}
const markSaved = () => (keepMark('g'), snackNow('เก็บรหัสไว้ใน Google Drive ของคุณแล้ว'));
async function saveDrive(f) {
  try {
    await writeDrive(f.token, f.id, { v: 1, code: sync.code, at: new Date().toISOString(), data: await sync.copy() });
    markSaved();
  } catch {
    snackNow('เก็บใน Google Drive ไม่สำเร็จ ลองใหม่อีกครั้ง');
  }
}
async function useDrive(f) {
  try {
    if (await sync.join(f.code)) snackNow('กู้ข้อมูลจากรหัสใน Google แล้ว');
    else {
      // บนเซิร์ฟเวอร์ไม่มีแล้ว ใช้สำเนาที่เก็บคู่กับรหัส
      const c = f.data && (await sync.open(f.code, f.data).catch(() => null));
      if (!c) return snackNow('รหัสใน Google เปิดข้อมูลไม่ได้แล้ว');
      const now = merge(null, shared(s), c);
      s = { ...s, use: null, meds: {}, own: {}, plan: {}, menu: {}, sop: {}, ord: null, ...now };
      if (!sync.on) await sync.create();
      snackNow('กู้ข้อมูลจากสำเนาใน Google แล้ว');
    }
    s.ob = 1;
    save();
    keepMark('g');
    render();
  } catch {
    snackNow('กู้ข้อมูลไม่สำเร็จ ตรวจเน็ตแล้วลองใหม่');
  }
}
// ล็อกแอปด้วย passkey: เปลี่ยนรหัส > เก็บรหัส > สร้าง passkey > ทดสอบ แล้วจึงเข้ารหัสข้อมูลในเครื่อง
let lkStep = '',
  lkCan = null,
  lkSaid = '',
  lkBusy = false;
const LKS = 'imm1-lockset';
const lkGo = (step) => {
  lkStep = step;
  // เก็บรหัสใน 1Password แล้วหน้าจะโหลดใหม่ ให้กลับมาทำต่อได้
  try {
    if (step) sessionStorage.setItem(LKS, step);
    else sessionStorage.removeItem(LKS);
  } catch {}
};
const lkb = (k, t, go = '') =>
  `<button class="${go || 'pill'}" id="lk-${k}" data-lk="${k}" ${lkBusy ? 'disabled' : ''}>${t}</button>`;
function lockView() {
  const saved = kept('p') || kept('g');
  if (lkStep === 'save' && saved) lkGo('key');
  const no = lkb('back', 'ยกเลิก');
  const [t, b] = lock.on
    ? [
        'เปิดใช้อยู่ ข้อมูลและรหัส sync ในเครื่องนี้ถูกเข้ารหัส ล็อกเองเมื่อปิดแอปหรือไม่ได้ใช้ 5 นาที',
        lkb('now', 'ล็อกตอนนี้') + lkb('off', 'ปิดการล็อก'),
      ]
    : lkCan === false
      ? ['เบราว์เซอร์นี้ยังใช้ passkey ล็อกข้อมูลไม่ได้ ต้องเป็น iOS 18.4, macOS 15 หรือ Chrome บน Android ขึ้นไป', '']
      : !sync.on
        ? ['ต้องเปิด sync ก่อน เพราะถ้า passkey หาย จะใช้รหัส sync เปิดแทน', '']
        : {
            code: [
              'ขั้น 1 จาก 4: เปลี่ยนรหัส sync เผื่อรหัสเดิมเคยหลุด เครื่องอื่นต้องใส่รหัสใหม่หนึ่งครั้ง',
              lkb('rotate', 'เปลี่ยนรหัสแล้วไปต่อ', 'go') + lkb('same', 'ใช้รหัสเดิม') + no,
            ],
            save: [
              'ขั้น 2 จาก 4: เก็บรหัส sync ไว้ในแอปรหัสผ่านก่อน ถ้า passkey หาย รหัสนี้คือทางเดียวที่เปิดข้อมูลในเครื่องได้',
              lkb('pass', 'เก็บในแอปรหัสผ่าน', 'go') + lkb('copy', 'คัดลอกรหัส') + lkb('saved', 'เก็บไว้แล้ว') + no,
            ],
            key: [
              'ขั้น 3 จาก 4: สร้าง passkey ด้วย Face ID, Touch ID หรือลายนิ้วมือ ยังไม่มีอะไรเปลี่ยนในขั้นนี้',
              lkb('key', 'สร้าง passkey', 'go') + no,
            ],
            check: [
              'ขั้น 4 จาก 4: ใช้ passkey อีกครั้ง เพื่อพิสูจน์ว่าเปิดกลับได้จริงก่อนล็อก',
              lkb('check', 'ทดสอบแล้วเปิดล็อก', 'go') + no,
            ],
          }[lkStep] || [
            'คนที่หยิบเครื่องที่เปิดค้างไว้ หรือคัดลอกไฟล์ของเบราว์เซอร์ไป จะเปิดข้อมูลไม่ได้',
            lkb('start', 'ตั้งล็อกด้วย Face ID หรือลายนิ้วมือ'),
          ];
  $('lkt').textContent = t;
  $('lks2').textContent = lkSaid;
  $('lkd').innerHTML = b;
}
const lkFail = (e) =>
  e.message === 'noprf'
    ? 'แอปรหัสผ่านที่เลือกยังใช้ล็อกข้อมูลไม่ได้ ลบ passkey ที่เพิ่งสร้างได้เลย แล้วลองเก็บที่อื่น เช่น Apple Passwords หรือ Google Password Manager'
    : e.name === 'NotAllowedError'
      ? 'ยกเลิกแล้ว ยังไม่มีอะไรเปลี่ยน'
      : 'ทำไม่สำเร็จ ข้อมูลยังอยู่ครบ ลองใหม่อีกครั้ง';
$('lkd').onclick = async (e) => {
  const k = e.target.closest('button')?.dataset.lk;
  if (!k || lkBusy) return;
  lkSaid = '';
  const run = async (fn, next) => {
    lkBusy = true;
    lockView();
    try {
      await fn();
      if (next != null) lkGo(next);
      return true;
    } catch (x) {
      lkSaid = lkFail(x);
      // passkey ที่ใช้ไม่ได้ ต้องสร้างใหม่
      if (x.message === 'noprf' || x.message === 'not ready') lkGo('key');
    } finally {
      lkBusy = false;
    }
  };
  if (k === 'start') lkGo('code');
  if (k === 'back') lkGo('');
  if (k === 'same') lkGo('save');
  if (k === 'rotate') await run(() => sync.rotate(), 'save');
  if (k === 'copy') return syncDo('copy');
  if (k === 'pass') {
    await syncDo('pass');
    return $('sy').scrollIntoView({ block: 'center' });
  }
  if (k === 'saved') {
    keepMark('p');
    lkGo('key');
  }
  if (k === 'key') {
    const d = new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
    await run(() => lock.create(`Meehaeng ${s.name || 'ล็อกแอป'} ${d}`), 'check');
  }
  if (k === 'check' && (await run(() => lock.enable(), ''))) snackNow('ล็อกแล้ว ครั้งหน้าที่เปิดแอปจะถามก่อน');
  if (k === 'now') return lock.now();
  if (k === 'off' && (await run(() => lock.disable()))) snackNow('ปิดการล็อกแล้ว ข้อมูลยังอยู่ครบ');
  lockView();
  syncView();
};
lock.can().then((ok) => {
  lkCan = ok;
  if (page === 'me') lockView();
});
// กลับมาจากหน้า Google
async function backFromGoogle() {
  show('me');
  gBusy = 'กำลังเช็กใน Google Drive';
  syncView();
  $('sy').scrollIntoView({ block: 'center' });
  const { token, error } = await finishGoogle();
  let file = null,
    bad = error;
  if (token) {
    try {
      const r = await readDrive(token);
      const code = r && (await readCode(r.code));
      file = { token, id: r?.id, code, data: r?.data };
    } catch {
      bad = 'drive';
    }
  }
  gBusy = '';
  if (bad)
    snackNow(
      {
        cancel: 'ยกเลิกการเข้า Google แล้ว',
        scope: 'ต้องติ๊กอนุญาตให้เก็บข้อมูลของแอปใน Drive ก่อน ลองอีกครั้ง',
        state: 'การเข้า Google หมดเวลาหรือเปิดจากคนละหน้าต่าง ลองอีกครั้ง',
      }[bad] || 'ติดต่อ Google ไม่ได้ ลองใหม่อีกครั้ง',
    );
  // เครื่องใหม่ที่ยังไม่ได้เริ่มใช้: มีรหัสก็กู้เลย
  else if (!s.ob) {
    if (file.code) await useDrive(file);
    else {
      snackNow('ยังไม่มีรหัส Meehaeng ในบัญชี Google นี้');
      return start();
    }
  } else if (file.code && file.code !== sync.code) {
    gFile = file;
    syOpen = 'gask';
  } else {
    if (!sync.on) await sync.create();
    await saveDrive(file);
  }
  if (page === 'me') me();
}
async function syncDo(k) {
  const say = (t) => ($('sye').textContent = t);
  if (k === 'back') {
    syOpen = '';
    gFile = null;
    $('pwc').value = $('syi').value = '';
  }
  if (k === 'join' || k === 'erase' || k === 'rotate') syOpen = k;
  if (k === 'passok') {
    keepMark('p');
    syOpen = '';
    snackNow('เยี่ยม เครื่องหายก็กู้ข้อมูลได้แล้ว');
    if (lkStep) $('lkb').scrollIntoView({ block: 'center' });
  }
  if (k === 'pass') {
    syOpen = k;
    $('pwu').value = `Meehaeng${s.name ? ` (${s.name})` : ''}`;
    $('pwc').value = pretty(sync.code);
  }
  if (k === 'google') {
    gBusy = 'กำลังไปหน้า Google';
    syncView();
    return goGoogle().catch(() => {
      gBusy = '';
      snackNow('เปิดหน้า Google ไม่ได้');
    });
  }
  if (k === 'gjoin' || k === 'gover') {
    const f = gFile;
    gFile = null;
    syOpen = '';
    if (f) await (k === 'gjoin' ? useDrive(f) : saveDrive(f));
  }
  if (k === 'rotate2') {
    try {
      await sync.rotate();
      syOpen = '';
      snackNow('เปลี่ยนรหัสแล้ว รหัสเก่าใช้ไม่ได้อีก อย่าลืมเก็บรหัสใหม่');
    } catch {
      snackNow('เปลี่ยนไม่สำเร็จ ยังใช้รหัสเดิมอยู่ ตรวจเน็ตแล้วลองใหม่');
    }
  }
  if (k === 'create') await sync.create();
  if (k === 'stop') {
    // รหัสอาจอยู่ที่เครื่องนี้เครื่องเดียว จึงให้เห็นรหัสก่อนหยุด
    if (syOpen !== 'stop') {
      syOpen = 'stop';
      snackNow('หยุดแล้วต้องใช้รหัสเพื่อเชื่อมใหม่ คัดลอกรหัสไว้ก่อน แล้วกดหยุดอีกครั้ง');
      return;
    }
    sync.forget();
    syOpen = syState = '';
  }
  if (k === 'erase2') {
    try {
      await sync.erase();
      syOpen = syState = '';
      snackNow('ลบข้อมูลบนเซิร์ฟเวอร์แล้ว');
    } catch {
      snackNow('ลบไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่');
    }
  }
  if (k === 'copy') {
    try {
      await navigator.clipboard.writeText(pretty(sync.code));
      snackNow('คัดลอกรหัสแล้ว');
    } catch {
      snackNow('คัดลอกไม่ได้ จดรหัสจากหน้าจอแทน');
    }
  }
  if (k === 'share') {
    syOpen = k;
    sync.markSeen();
    $('syc').textContent = pretty(sync.code);
    $('syqr').innerHTML = '';
    try {
      const { default: qrcode } = await import('../vendor/qrcode/qrcode.js');
      const q = qrcode(0, 'M');
      q.addData(`${location.origin}${location.pathname}#sync=${sync.code}`);
      q.make();
      if (sync.on)
        $('syqr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true, alt: 'QR สำหรับเชื่อมอีกเครื่อง' });
    } catch {}
  }
  if (k === 'join2') {
    const code = await readCode($('syi').value);
    if (!code) return say('รหัสไม่ถูกต้อง ลองตรวจอีกครั้ง');
    say('กำลังเชื่อม');
    try {
      if (!(await sync.join(code))) return say('ไม่พบข้อมูลของรหัสนี้ อาจถูกลบไปแล้ว');
      $('syi').value = '';
      say('');
      syOpen = '';
      s.ob = 1;
      save();
      snackNow('เชื่อมแล้ว ข้อมูลสองเครื่องรวมกันแล้ว');
    } catch {
      return say('เชื่อมไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่');
    }
  }
  if (page === 'me') me();
}
const snackNow = (t) => {
  toast = t;
  offer = '';
  acted = false;
  snack();
};
const openJoin = (code = '') => {
  show('me');
  syOpen = 'join';
  $('syi').value = code ? pretty(code) : '';
  $('sye').textContent = code ? 'ถ้าคุณเป็นคนเปิดรหัสนี้จากเครื่องของคุณเอง กดเชื่อมเครื่องนี้ ถ้าไม่ใช่ ให้กดยกเลิก' : '';
  syncView();
  free = true;
  $('sy').scrollIntoView({ block: 'center' });
};
$('syj').onsubmit = (e) => {
  e.preventDefault();
  syncDo('join2');
};
$('sye0').onclick = () => {
  const on = $('syi').type === 'password';
  $('syi').type = on ? 'text' : 'password';
  $('sye0').textContent = on ? 'ซ่อนรหัส' : 'แสดงรหัส';
  $('sye0').setAttribute('aria-pressed', on);
};
// ให้ตัวจัดการรหัสผ่านถามบันทึก: Chrome มีคำสั่งตรง ตัวอื่นจะถามเมื่อส่งฟอร์มแล้วหน้าเปลี่ยน
$('pwf').onsubmit = async (e) => {
  e.preventDefault();
  const id = $('pwu').value.trim() || 'Meehaeng',
    password = $('pwc').value;
  // ตัวจัดการรหัสผ่านบางตัวเติมรหัสที่สุ่มใหม่ทับ
  if ((await readCode(password)) !== sync.code) {
    $('pwc').value = pretty(sync.code);
    return snackNow('รหัสในช่องถูกเปลี่ยน ใส่รหัสจริงกลับให้แล้ว กดบันทึกอีกครั้ง');
  }
  $('pwb').disabled = true;
  $('pwb').textContent = 'กำลังบันทึก';
  // ส่วนเสริมของเบราว์เซอร์อาจไม่ตอบกลับเลย จึงรอได้ไม่เกิน 3 วินาที
  if (window.PasswordCredential) {
    try {
      await Promise.race([
        navigator.credentials.store(new PasswordCredential({ id, name: 'Meehaeng', password })),
        new Promise((ok) => setTimeout(ok, 3000)),
      ]);
    } catch {}
  }
  const next = () => {
    $('pwb').disabled = false;
    $('pwb').textContent = 'บันทึกในตัวจัดการรหัสผ่าน';
    if (syOpen !== 'pass') return;
    syOpen = 'passed';
    syncView();
  };
  try {
    sessionStorage.setItem('imm1-pass', '1');
  } catch {
    return next();
  }
  // ถ้าหน้าไม่ยอมโหลดใหม่ ก็ไปขั้นต่อไปในหน้าเดิม
  setTimeout(() => {
    sessionStorage.removeItem('imm1-pass');
    next();
  }, 4000);
  location.replace('./');
};
// ช่องข้อมูลใช้ร่วมกันทั้งหน้าต้อนรับและหน้าฉัน
const fillin = () => {
  for (const e of document.querySelectorAll('[data-start]')) {
    e.min = key(ago(365));
    e.max = key(ago(-60));
    if (e !== document.activeElement) e.value = s.start;
  }
  for (const e of document.querySelectorAll('[data-in]'))
    if (e !== document.activeElement) e.value = { name: s.name || '', kg: s.kg || 60, cm: s.cm || 172 }[e.dataset.in];
  for (const b of document.querySelectorAll('[data-g]')) b.setAttribute('aria-pressed', s.goal === b.dataset.g);
  const p = $('obv');
  if (p) p.textContent = `โปรตีนที่ควรได้วันละ ${pro()}`;
};
const LIM = { kg: [30, 200], cm: [120, 220] };
const setStart = (v) => {
  if (!/^\d{4}-\d\d-\d\d$/.test(v) || v < key(ago(365)) || v > key(ago(-60))) return false;
  push();
  // ของที่เหลือตอนนี้ถูกต้องอยู่แล้ว การเติมวันย้อนหลังไม่ควรหักซ้ำ
  for (const i of Object.keys(I)) if (uses(i) && left(i) != null) setLeft(i, left(i), s.stock[i]?.e);
  s.start = v;
  s.oky = '';
  save();
  return true;
};
const typed = (e) => {
  if ('start' in e.target.dataset) {
    if (!setStart(e.target.value)) snackNow('เลือกได้ตั้งแต่ 1 ปีก่อน ถึง 60 วันข้างหน้า');
    return page === 'me' ? me() : fillin();
  }
  const k = e.target.dataset.in;
  if (!k) return;
  const v = e.target.value.trim();
  if (k === 'name') s.name = v.slice(0, 20);
  else if (v !== '' && +v >= LIM[k][0] && +v <= LIM[k][1]) s[k] = Math.round(+v * 10) / 10;
  save();
  if (page === 'me') me();
  else fillin();
};
const nudge = (b) => {
  const k = b.dataset.b;
  s[k] = Math.min(
    LIM[k][1],
    Math.max(LIM[k][0], Math.round(((s[k] || (k === 'kg' ? 60 : 172)) + +b.dataset.v) * 10) / 10),
  );
  save();
  page === 'me' ? me() : fillin();
};
function me() {
  const own = Object.entries(s.days).filter(([k, d]) => k >= s.start && k <= today),
    lg = own.filter(([, d]) => total(d)).length,
    bl = own.filter(([, d]) => isFull(d)).length;
  let a = 0,
    c = 0;
  for (let n = 1; n <= 7; n++) {
    const k = key(ago(n));
    if (k < s.start) break;
    const d = day(k);
    if (!d.off) {
      a += total(d);
      c += goalOf(d);
    }
  }
  $('mf').innerHTML = face(4);
  $('mn').textContent = s.name || 'โปรไฟล์ของคุณ';
  $('ms2').textContent = waitDays()
    ? `เริ่ม ${th(new Date(s.start + 'T12:00'))} อีก ${waitDays()} วัน`
    : `ดูแลน้องอิ่มมา ${Math.round((new Date(today + 'T12:00') - new Date(s.start + 'T12:00')) / 864e5) + 1} วัน`;
  medList();
  $('mt').innerHTML =
    `<div><b>${lg}</b>วันที่จด</div><div><b>${bl}</b>ต้นออกดอก</div><div><b>${c ? Math.round((a / c) * 100) + '%' : '–'}</b>กินครบ 7 วันก่อน</div>`;
  const k = s.kg || 60,
    m = (s.cm || 172) / 100,
    b = k / m / m,
    q = [rice('m'), rice('e')];
  $('mr2').innerHTML =
    `<div class="rs"><span>โปรตีนต่อวัน</span><b>${pro()}</b></div><div class="rs"><span>ข้าวต่อมื้อหลัก</span><b>${q[0] === q[1] ? q[0] + ' ทัพพี' : `เช้า ${q[0]} เย็น ${q[1]} ทัพพี`}</b></div><div class="rs"><span>BMI</span><b>${b.toFixed(1)} ${b < 18.5 ? 'ต่ำกว่าเกณฑ์' : b < 23 ? 'ปกติ' : 'สูงกว่าเกณฑ์เอเชีย'}</b></div>`;
  fillin();
  syncView();
}
$('me').addEventListener('change', typed);
$('ob').addEventListener('change', typed);
$('me').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input') && !e.target.form) e.target.blur();
});
$('me').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.b) nudge(b);
  else if (b.dataset.g) {
    s.goal = b.dataset.g;
    save();
    me();
  } else if (b.dataset.sy) syncDo(b.dataset.sy);
  else if (b.id === 'me-inst') openInstall();
  else if (b.dataset.bell) bellDo(b.dataset.bell);
  else if (b.id === 'me-med') openMed();
  else if (b.dataset.med) openMed(b.dataset.med);
  else if (b.dataset.up) raiseMed(b.dataset.up);
  else if (b.id === 'again') start();
};
// ยา: รายการและฟอร์ม
const medsSorted = () => Object.entries(s.meds || {}).sort(([a, x], [b, y]) => x.o - y.o || (a < b ? -1 : 1));
function medList() {
  const L = medsSorted();
  $('ml').innerHTML =
    L.map(([id, m], n) => {
      const over = !activeOn(m, today);
      return `<div class="sr"><button class="mdr" id="mm-${id}" data-med="${id}">${PILL}<span><b>${esc(m.n)}</b><small>${esc([m.d, m.w.map((w) => WHEN[w]).join(' '), m.w.some((w) => w !== 'z') ? FOOD[m.r] : ''].filter(Boolean).join(' · '))}</small><small>${over ? 'ครบกำหนดแล้ว' : m.e ? `ถึง ${th(new Date(m.e + 'T12:00'))}` : ''}${!over && m.g === undefined ? ' ยังไม่ได้ถามเรื่องเว้นช่วงกับอาหารเสริม' : m.g ? ` เว้นจากอาหารเสริม ${m.g} ชม.` : ''}</small></span></button>${n ? `<button class="up" id="mu-${id}" data-up="${id}" aria-label="เลื่อน ${esc(m.n)} ขึ้นก่อน">↑</button>` : ''}</div>`;
    }).join('') || '<p style="padding:14px 0">ยังไม่มียา ถ้าเพิ่มแล้ว หน้าวันนี้จะบอกลำดับให้ว่าควรกินอะไรก่อน</p>';
}
const medsChanged = () => {
  setDoses(dosesOn(s.meds, today));
  const d = s.days[today];
  if (d) d.mc = dosesOn(s.meds, today);
  save();
};
function raiseMed(id) {
  const L = medsSorted(),
    i = L.findIndex(([x]) => x === id);
  if (i < 1) return;
  [L[i - 1], L[i]] = [L[i], L[i - 1]];
  push();
  L.forEach(([x], n) => (s.meds[x] = { ...s.meds[x], o: n }));
  medsChanged();
  me();
}
let mf = null;
function openMed(id = '') {
  const m = s.meds?.[id];
  mf = { id, back: page, w: m ? [...m.w] : [], r: m?.r || 'a', g: m?.g, long: !m?.e, sure: false };
  $('md-n').value = m?.n || '';
  $('md-d').value = m?.d || '';
  $('md-l').value = m?.e
    ? Math.max(1, Math.round((new Date(m.e + 'T12:00') - new Date(today + 'T12:00')) / 864e5) + 1)
    : 7;
  show('med');
  medForm();
}
const readMed = () => {
  const n = $('md-n').value.trim(),
    old = s.meds?.[mf.id],
    days = Math.round(+$('md-l').value);
  if (!n || !mf.w.length || (!mf.long && !(days >= 1 && days <= 365))) return null;
  const m = {
    n: n.slice(0, 30),
    d: $('md-d').value.trim().slice(0, 20),
    w: Object.keys(WHEN).filter((w) => mf.w.includes(w)),
    r: mf.r,
  };
  if (mf.g !== undefined) m.g = mf.g;
  m.s = old?.s || today;
  if (!mf.long) m.e = key(ago(1 - days));
  m.o = old?.o ?? Object.keys(s.meds || {}).length;
  return m;
};
function medForm() {
  const chip = (g, v, t, on) =>
    `<button id="md-${g}-${v}" data-g="${g}" data-v="${v}" aria-pressed="${on}">${t}</button>`;
  $('mdh').textContent = mf.id ? 'แก้ยา' : 'เพิ่มยา';
  $('md-w').innerHTML = Object.entries(WHEN)
    .map(([k, t]) => chip('w', k, t, mf.w.includes(k)))
    .join('');
  $('mdf').hidden = mf.w.length > 0 && mf.w.every((w) => w === 'z');
  $('md-r').innerHTML = Object.entries(FOOD)
    .map(([k, t]) => chip('r', k, t.replace(' 30 นาที', ''), mf.r === k))
    .join('');
  $('md-g').innerHTML =
    chip('g', 'x', 'ไม่แน่ใจ', mf.g === undefined) +
    GAPS.map((g) => chip('g', g, g ? `${g} ชม.` : 'ไม่ต้อง', mf.g === g)).join('');
  $('mdg').textContent =
    mf.g === undefined
      ? 'ถามเภสัชกรก่อนนะ ยาบางตัว เช่น ยาไทรอยด์ หรือยาปฏิชีวนะบางชนิด ต้องห่างจากแคลเซียม เหล็ก และแมกนีเซียม ซึ่งมีใน Double X'
      : mf.g
        ? 'แอปจะเลื่อนเวลาอาหารเสริมให้ห่างจากยานี้'
        : 'กินช่วงเดียวกันได้ตามที่หมอหรือเภสัชกรบอก';
  $('md-e').innerHTML = chip('e', 'long', 'กินต่อเนื่อง', mf.long) + chip('e', 'days', 'กำหนดวัน', !mf.long);
  $('mdl').hidden = mf.long;
  $('mdd').hidden = !mf.id;
  $('mdd').textContent = mf.sure ? 'แตะอีกครั้งเพื่อลบ' : 'ลบยานี้';
  medPreview();
}
function medPreview() {
  const m = readMed();
  $('mdok').disabled = !m;
  if (!m) return ($('mdp').innerHTML = '<p>ใส่ชื่อยาและเลือกเวลา แล้วจะเห็นลำดับของทั้งวันตรงนี้</p>');
  const id = mf.id || 'rnew',
    plan = planDay(
      { ...s.meds, [id]: m },
      today,
      Object.keys(S).filter((k) => S[k].core.length),
    );
  $('mdp').innerHTML =
    '<b>ลำดับทั้งวัน</b><ol>' +
    plan
      .map(
        (x) =>
          `<li class="${x.id === id ? 'me' : ''}"><time>${hhmm(x.t)}</time>${x.kind === 'med' ? `${esc(x.med.n)} ${esc(x.med.d)}` : `อาหารเสริม ชุด${S[x.slot].n}${x.clash ? ' (หาเวลาเว้นไม่ได้ ถามเภสัชกรก่อน)' : ''}`}</li>`,
      )
      .join('') +
    '</ol>';
}
$('med').addEventListener('input', medPreview);
$('med').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input')) e.target.id === 'md-n' ? $('md-d').focus() : e.target.blur();
});
$('med').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const { g, v } = b.dataset;
  if (b.id === 'mdx') return show(mf.back === 'med' ? 'me' : mf.back);
  if (b.id === 'mdd') {
    if (!mf.sure) {
      mf.sure = true;
      return medForm();
    }
    push();
    delete s.meds[mf.id];
    medsChanged();
    return show('me');
  }
  if (b.id === 'mdok') {
    const m = readMed();
    if (!m) return;
    push();
    s.meds = { ...s.meds, [mf.id || 'r' + Date.now().toString(36)]: m };
    medsChanged();
    show(mf.back === 'me' ? 'me' : 'today');
    return snackNow(`บันทึก${m.n}แล้ว`);
  }
  if (g === 'w') mf.w = mf.w.includes(v) ? mf.w.filter((x) => x !== v) : [...mf.w, v];
  if (g === 'r') mf.r = v;
  if (g === 'g') mf.g = v === 'x' ? undefined : +v;
  if (g === 'e') mf.long = v === 'long';
  medForm();
  $(b.id)?.focus({ preventScroll: true });
};
$('addmed').onclick = () => openMed();
// หน้าต้อนรับ
const BODY = `<div class="sr"><span>น้ำหนัก</span><span class="st"><button id="ob-kg-m" data-b="kg" data-v="-1" aria-label="ลดน้ำหนัก">−</button><label><input id="ob-kg" data-in="kg" type="number" inputmode="decimal" enterkeyhint="done" min="30" max="200" aria-label="น้ำหนัก"> กก.</label><button id="ob-kg-a" data-b="kg" data-v="1" aria-label="เพิ่มน้ำหนัก">+</button></span></div><div class="sr"><span>ส่วนสูง</span><span class="st"><button id="ob-cm-m" data-b="cm" data-v="-1" aria-label="ลดส่วนสูง">−</button><label><input id="ob-cm" data-in="cm" type="number" inputmode="numeric" enterkeyhint="done" min="120" max="220" aria-label="ส่วนสูง"> ซม.</label><button id="ob-cm-a" data-b="cm" data-v="1" aria-label="เพิ่มส่วนสูง">+</button></span></div>`,
  GOAL = `<div class="gl"><button id="ob-keep" data-g="keep"><b>คงน้ำหนัก</b><span>กินพอดี ไม่จุก มีแรงทั้งวัน</span></button><button id="ob-grow" data-g="grow"><b>เพิ่มกล้าม</b><span>เพิ่มข้าวมื้อหลักละ 1 ทัพพี และโปรตีนอีกนิด</span></button></div>`;
let on = 0,
  grown = false,
  gt = 0;
const fresh0 = () => !s.okf && !s.log.length && !Object.keys(s.stock).length;
const OB = () => [
  {
    q: 'สวัสดี เราชื่อน้องอิ่ม',
    p:
      '<span class="wm">Meehaeng<small>มีแฮง</small></span>กินอาหารเสริม 1 อย่าง ต้นไม้บนหัวเราโต 1 ขั้น<br>กินครบทั้งวัน ดอกไม้บาน' +
      (SYNC ? '<small id="obpv">สำรองข้อมูลแบบเข้ารหัส เราอ่านไม่ได้ ปิดได้ในหน้าฉัน</small>' : ''),
    b: SYNC && !s.ob ? '<button class="pill" data-k="join" id="ob-join">เคยใช้แล้ว ใส่รหัสจากเครื่องอื่น</button>' : '',
    g: grown ? 'ไปต่อ' : 'ลองป้อนเราดู',
  },
  {
    q: s.name ? `ยินดีที่รู้จัก ${s.name}` : 'ให้เราเรียกคุณว่าอะไรดี',
    b: '<input id="obn" data-in="name" maxlength="20" autocomplete="off" enterkeyhint="next" placeholder="ชื่อเล่น" aria-label="ชื่อเล่น">',
    p: 'ไม่ใส่ก็ได้',
    g: 'ไปต่อ',
  },
  { q: 'ตัวคุณประมาณนี้ไหม', b: `<div class="bx">${BODY}</div>`, p: '<b id="obv"></b>', g: 'ถูกแล้ว' },
  {
    q: 'อยากให้เราช่วยเรื่องไหน',
    b:
      '<div class="bx"><div class="sr"><span>เริ่มวันที่</span><input class="nmi" id="ob-start" data-start type="date" aria-label="เริ่มวันที่"></div></div>' +
      GOAL,
    p: 'เปลี่ยนทีหลังได้ในหน้าฉัน',
  },
  {
    q: fresh0() ? 'มีอาหารเสริมอะไรบ้าง' : 'มีของซื้อมาเพิ่มไหม',
    b: `<div class="gl"><button data-k="snap" id="ob-snap"><b>ถ่ายรูปหรือสแกน</b><span>เราอ่านฉลากแล้วจดให้เอง รูปไม่ออกจากเครื่อง</span></button><button data-k="${fresh0() ? 'pick' : 'none'}" id="ob-pick"><b>${fresh0() ? 'เลือกเองจากรายการ' : 'ยังไม่มี'}</b><span>${fresh0() ? 'แตะตัวที่มี หรือกรอกเอง ไม่ต้องใช้กล้อง' : 'นับจากของที่จดไว้เดิม'}</span></button></div>`,
    p: 'เราจะหักให้เองทุกครั้งที่กิน',
  },
];
function draw() {
  const A = OB(),
    x = A[on];
  $('ob').dataset.n = on;
  $('obs').textContent = x.q;
  $('obp').innerHTML = x.p;
  $('obb').innerHTML = x.b || '';
  $('obg').hidden = !x.g;
  $('obg').textContent = x.g || '';
  $('obk').style.visibility = on ? '' : 'hidden';
  $('obd').innerHTML = A.map((_, i) => `<i class="${i === on ? 'on' : ''}"></i>`).join('');
  $('obd').setAttribute('aria-label', `ขั้นที่ ${on + 1} จาก ${A.length}`);
  clearInterval(gt);
  $('obm').innerHTML = mini(grown ? 8 : 0);
  fillin();
}
function start() {
  on = 0;
  grown = false;
  show('ob');
  draw();
}
const finish = (old) => {
  s.ob = 1;
  clearInterval(gt);
  save();
  if (SYNC) sync.auto();
  show(old ? 'shelf' : 'today');
  if (old) {
    all = true;
    s.okf = 1;
    put('');
  } else go(`พร้อมแล้ว${nm()} มาปลูกต้นแรกกัน`);
};
const next = () => {
  if (on < OB().length - 1) {
    on++;
    draw();
    free = true;
    scrollTo(0, 0);
  } else finish();
};
$('obg').onclick = () => {
  if (on === 0 && !grown) {
    grown = true;
    $('obg').textContent = 'ไปต่อ';
    if (SM === 'auto') {
      $('obm').innerHTML = mini(8);
      return;
    }
    let n = 0;
    clearInterval(gt);
    gt = setInterval(() => {
      $('obm').innerHTML = mini(++n);
      if (n >= 8) {
        clearInterval(gt);
        $('obs').textContent = 'ดอกไม้บานแล้ว ง่ายแค่นี้เลย';
      }
    }, 170);
    return;
  }
  next();
};
$('obk').onclick = () => {
  if (on) {
    on--;
    draw();
  }
};
$('obx').onclick = () => finish();
$('obb').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.b) nudge(b);
  else if (b.dataset.g) {
    s.goal = b.dataset.g;
    save();
    fillin();
    setTimeout(() => {
      if (page === 'ob' && on === 3) next();
    }, 260);
  } else if (b.dataset.k === 'join') {
    clearInterval(gt);
    openJoin();
  } else if (b.dataset.k) {
    b.dataset.k === 'none' ? finish() : openScan('ob');
  }
};
$('obb').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input')) {
    e.target.blur();
    if (on === 1) next();
  }
});
// ถ่ายรูปหรือสแกนฉลาก แล้วจดให้เอง ทุกขั้นทำในเครื่องนี้
let sc = { from: 'shelf', got: {}, own: {}, names: [], note: '', busy: false },
  cam = null;
const packOf = (i, g) => (i === 'p' && g.size ? Math.round(g.size / 20) : g.size || I[i].box || 0);
function openScan(from) {
  sc = { from, got: {}, own: {}, names: [], note: '', busy: false };
  show('scan');
}
function scanView() {
  const ids = Object.keys(sc.got),
    first = fresh0();
  $('sch').textContent = first ? 'มีอะไรบ้าง' : 'ซื้ออะไรมาเพิ่ม';
  $('scr').textContent = sc.note;
  $('scu').innerHTML = sc.names
    .map(
      (x, n) =>
        `<button id="su-${n}" data-n="${n}">${x.n ? `“${esc(x.n)}”` : 'ยังไม่รู้ชื่อ'}<small>${[x.f ? 'ของกิน' : 'อาหารเสริม', x.unit, x.nu?.kc && `${x.nu.kc} กิโลแคลอรี`, x.pro && `โปรตีน ${half(x.pro)} กรัม`].filter(Boolean).join(' · ')}</small><span>ตรวจแล้วเพิ่ม</span></button>`,
    )
    .join('');
  $('scl').classList.toggle('off', sc.busy);
  $('scf').disabled = sc.busy;
  $('scs').hidden = !canScanLive() || !!cam;
  $('scl').hidden = !!cam;
  $('scv').hidden = $('scm').hidden = !cam;
  $('scg').innerHTML = ids
    .map((i) => {
      const g = sc.got[i],
        u = packOf(i, g);
      return `<div class="sr"><span>${icon(i)}<span><b>${I[i].n}</b><small>${u ? (I[i].box === 1 && I[i].f ? `นับเป็น${I[i].unit}` : `1 ${I[i].pk || 'ขวด'} มี ${qty(i, u)}`) : 'ไม่นับจำนวน'}</small></span></span><span class="st"><button id="sm-${i}" data-i="${i}" data-v="-1" aria-label="ลด ${I[i].n}">−</button><b>${g.n}</b><button id="sa-${i}" data-i="${i}" data-v="1" aria-label="เพิ่ม ${I[i].n}">+</button></span></div>`;
    })
    .join('');
  $('sca').innerHTML = Object.keys(I)
    .filter((i) => !sc.got[i])
    .map((i) => `<button id="sp-${i}" data-i="${i}">+ ${I[i].n}</button>`)
    .join('');
  $('scok').disabled = !ids.length || sc.busy;
  $('scok').textContent = ids.length ? `จด ${ids.length} อย่างนี้` : 'ยังไม่ได้เลือก';
  $('sco').hidden = !first || !ids.length || sc.busy;
}
const found = (hits) => {
  const add = hits.filter((h) => !sc.got[h.id]);
  for (const h of add) sc.got[h.id] = { n: 1, size: h.size };
  return add;
};
const say = (t) => {
  sc.note = t;
  if (page === 'scan') scanView();
};
const loading = (p) => say(`เตรียมตัวอ่านฉลาก ${Math.round(p * 100)}% ครั้งแรกใช้เวลาหน่อย`);
// ฉลากโภชนาการไทย อ่านสองความกว้าง แล้วเติมส่วนที่อีกรอบอ่านไม่ออก
async function factsOf(src, text) {
  let facts = {};
  try {
    if (!text) text = [(await readWords(src)).map((w) => w.text).join(' ')];
    for (const wide of [2, 1.5]) {
      const f = readFacts([...text, ...(await readThai(src, wide)).map((l) => l.text)]);
      facts = {
        ...f,
        ...facts,
        panel: f.panel || facts.panel,
        ...((f.nu || facts.nu) && { nu: { ...f.nu, ...facts.nu } }),
      };
      if (!facts.panel) break;
    }
  } catch {}
  return facts;
}
async function readImage(src) {
  let name = null;
  const text = [];
  for (const pass of PASSES) {
    const words = await readWords(src, pass),
      hits = readLabel(words);
    if (hits.length) return { hits };
    text.push(words.map((w) => w.text).join(' '));
    const g = guess(words);
    // ชื่อที่มีคำของอาหารแน่นอนกว่าชื่อที่เดาจากขนาดตัวหนังสือ
    if (g && (!name || (g.f && !name.f))) name = { ...g, n: name && !g.f ? name.n : g.n };
  }
  const facts = await factsOf(src, text);
  // ด้านข้างกระป๋องเต็มไปด้วยตัวหนังสือเล็ก ชื่อที่เดาได้ตรงนั้นมักผิด
  if (facts.panel && name && !name.f) name = null;
  return { hits: [], name, facts };
}
$('scf').onchange = async (e) => {
  const files = [...e.target.files],
    me = sc;
  e.target.value = '';
  if (!files.length) return;
  me.busy = true;
  me.names = [];
  let n = 0,
    bad = 0;
  const reads = [];
  try {
    say('');
    await loadReader(loading);
    for (const [k, f] of files.entries()) {
      if (sc !== me) return;
      say(`กำลังอ่านรูปที่ ${k + 1} จาก ${files.length}`);
      try {
        const r = await readImage(await imageOf(f));
        if (sc !== me) return;
        if (r.name || r.facts?.panel) reads.push(r);
        else if (!r.hits.length) bad++;
        n += found(r.hits).length;
      } catch {
        bad++;
      }
    }
    me.busy = false;
    me.names = gather(reads);
    closeThai();
    const notes = [
      n && `เจอ ${n} อย่าง ตรวจจำนวนแล้วกดจดได้เลย`,
      me.names.length &&
        (me.names.length === 1 ? 'อ่านได้แล้ว แตะเพื่อตรวจแล้วเพิ่ม' : `อ่านได้ ${me.names.length} อย่าง แตะทีละอันเพื่อตรวจแล้วเพิ่ม`),
      bad && (n ? `อีก ${bad} รูปอ่านไม่ออก กรอกเองได้เลย` : 'ยังอ่านชื่อไม่ออก ลองถ่ายใกล้ ๆ ให้ชื่อตรงและสว่าง หรือกดกรอกเอง'),
    ].filter(Boolean);
    say(notes.join(' ') || 'ตัวนี้อยู่ในรายการแล้ว ปรับจำนวนได้เลย');
  } catch {
    me.busy = false;
    if (sc === me) say('เปิดตัวอ่านฉลากไม่ได้ กดกรอกเองได้เลย');
  }
};
function stopCam() {
  if (!cam) return;
  cam.getTracks().forEach((t) => t.stop());
  cam = null;
  $('scv').srcObject = null;
  if (page === 'scan') scanView();
}
$('scs').onclick = async () => {
  const me = sc;
  try {
    const c = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1280 } },
      audio: false,
    });
    if (sc !== me || page !== 'scan') {
      c.getTracks().forEach((t) => t.stop());
      return;
    }
    cam = c;
    $('scv').srcObject = c;
    scanView();
    await $('scv').play();
    await loadReader(loading);
    say('ส่องฉลากทีละขวด เจอแล้วจะขึ้นด้านล่าง ถ้าไม่ขึ้นให้ใช้ถ่ายรูปแทน');
    let turn = 0,
      last = '';
    while (cam === c && sc === me) {
      const words = await readWords(frame($('scv')), PASSES[turn++ % PASSES.length]),
        hits = readLabel(words),
        add = found(hits),
        g = hits.length ? null : guess(words);
      if (cam !== c || sc !== me) break;
      // ของที่ไม่รู้จัก ต้องอ่านได้ชื่อเดิมสองครั้ง หรือมีคำของอาหาร จึงจะเชื่อ
      if (g && (g.f || g.n === last) && !me.names.some((x) => x.n === g.n) && me.names.length < 6) {
        me.names.push(g);
        say(`เจอ ${g.n} แตะชื่อด้านล่างเพื่อเพิ่ม`);
      }
      last = g?.n || last;
      if (add.length) say(`เจอ ${add.map((h) => I[h.id].n).join(', ')} ส่องขวดต่อไปได้เลย`);
      await new Promise((r) => setTimeout(r, 150));
    }
  } catch {
    stopCam();
    if (sc === me) say('เปิดกล้องไม่ได้ ใช้ปุ่มถ่ายหรือเลือกรูปแทนได้');
  }
};
$('scm').onclick = stopCam;
const leave = () => {
  stopCam();
  const f = sc.from;
  sc = { ...sc, got: {}, own: {} };
  return f;
};
$('scx').onclick = () => {
  if (leave() === 'ob') {
    show('ob');
    draw();
  } else show('shelf');
};
const bump = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const i = b.dataset.i,
    g = sc.got[i];
  if (!g) sc.got[i] = { n: 1 };
  else {
    g.n = Math.min(20, g.n + +b.dataset.v);
    if (g.n < 1) delete sc.got[i];
  }
  scanView();
  ($(b.id) || $('scok')).focus({ preventScroll: true });
};
$('scg').onclick = $('sca').onclick = bump;
function record(open) {
  const got = sc.got,
    ids = Object.keys(got),
    first = fresh0();
  if (!ids.length) return;
  push();
  const was = CORE();
  s.own = { ...s.own, ...Object.fromEntries(Object.entries(sc.own).filter(([i]) => got[i])) };
  const had = (i) => !first && uses(i),
    before = Object.keys(I).filter(had);
  for (const i of ids) {
    const u = packOf(i, got[i]) * got[i].n;
    if (!u) continue;
    if (had(i) && left(i) != null) addLeft(i, u);
    else setLeft(i, u);
  }
  // เริ่มด้วยของกินอย่างเดียว ไม่ได้แปลว่าไม่กินอาหารเสริมชุดเดิม
  s.use = first && !ids.every(isMeal) ? ids : [...new Set([...Object.keys(I).filter(uses), ...before, ...ids])];
  useOwn();
  setUsed(s.use);
  replan(was);
  if (!first) s.log.push({ d: today, q: Object.fromEntries(ids.map((i) => [i, got[i].n])) });
  s.okf = 1;
  const f = leave();
  if (f === 'ob') {
    finish(open);
    if (!open) go(`จดให้แล้ว ${ids.length} อย่าง มาปลูกต้นแรกกัน`);
  } else {
    show('shelf');
    if (open) all = true;
    put(`จดให้แล้ว ${names(ids)}`);
  }
}
$('scok').onclick = () => record(false);
$('sco').onclick = () => record(true);
$('snap').onclick = () => openScan('shelf');
// ช่องสารอาหารของของกิน: ปริมาณตามฉลาก ส่วนวิตามินเป็น % ตามที่ฉลากเขียน
const cell = (k, n, u) =>
  `<label for="nu-${k}">${n}<small>${u}</small><input id="nu-${k}" type="number" inputmode="decimal" step="any" min="0" enterkeyhint="done"></label>`;
$('owgn').innerHTML = Object.entries(MAC)
  .map(([k, [n, u]]) => cell(k, n, u))
  .join('');
$('owgv').innerHTML =
  Object.keys(RDI)
    .map((k) => cell(k, NT[k][0], '%'))
    .join('') + cell('om', 'โอเมก้า 3', 'มก.');
const putNu = (nu) => {
  for (const [k, v] of Object.entries(nu || {})) $('nu-' + k).value = RDI[k] ? Math.round((v / RDI[k]) * 100) : v;
  $('owv').open = Object.keys(nu || {}).some((k) => RDI[k] || k === 'om');
};
const getNu = () => {
  const out = {};
  for (const e of $('owg').querySelectorAll('[id^=nu-]')) {
    const k = e.id.slice(3);
    if (e.value !== '') out[k] = RDI[k] ? (RDI[k] * e.value) / 100 : +e.value;
  }
  return out;
};
$('ow-f').onchange = async (e) => {
  const files = [...e.target.files],
    me = of;
  e.target.value = '';
  if (!files.length) return;
  const tell = (t) => of === me && ($('owr').textContent = t);
  $('ow-f').disabled = true;
  try {
    tell('กำลังอ่านฉลาก');
    await loadReader((p) => tell(`เตรียมตัวอ่านฉลาก ${Math.round(p * 100)}%`));
    const all = [];
    for (const f of files) {
      tell('กำลังอ่านฉลาก');
      all.push(await factsOf(await imageOf(f)));
    }
    if (of !== me) return;
    const pro = all.find((f) => f.pro)?.pro,
      nu = Object.assign({}, ...all.map((f) => f.nu).reverse());
    if (pro) $('ow-g').value = pro;
    putNu(nu);
    const n = Object.keys(nu).length + !!pro;
    tell(n ? `เติมให้ ${n} ช่อง ตรวจกับฉลากก่อนบันทึก` : 'อ่านตัวเลขไม่ออก ลองถ่ายให้ตารางเต็มภาพ ตรง และไม่สะท้อนแสง');
    ownCheck();
  } catch {
    tell('เปิดตัวอ่านฉลากไม่ได้ พิมพ์เองได้เลย');
  } finally {
    $('ow-f').disabled = false;
    closeThai();
  }
};
// กรอกอาหารเสริมเอง เมื่อสแกนไม่ได้หรือไม่มีในรายการ
let of = null;
function openOwn(id = '', read = null) {
  const o = s.own?.[id] || read;
  stopCam();
  const unit = o?.unit || 'เม็ด',
    f = !!o?.f;
  of = {
    id,
    read,
    w: ruleOf(id).w.filter((k) => k !== 'a').length ? ruleOf(id).w.slice() : o?.w?.length ? [...o.w] : ['m'],
    unit,
    f,
    sure: false,
  };
  of.own = !(f ? FOOD_UNITS : SUP_UNITS).includes(unit);
  $('ow-x').value = of.own ? unit : '';
  $('ow-g').value = o?.pro || '';
  $('owr').textContent = '';
  for (const e of $('owg').querySelectorAll('[id^=nu-]')) e.value = '';
  putNu(o?.nu);
  $('ow-n').value = o?.n || '';
  $('ow-u').value = o?.u || 1;
  $('ow-b').value = o?.box || '';
  $('ow-m').value = o?.ml || '';
  show('own');
  ownForm();
}
const readOwn = () => {
  const box = $('ow-b').value.trim(),
    ml = !of.f && MIXED.includes(of.unit) ? $('ow-m').value.trim() : '';
  const o = Object.values(
    cleanOwn({
      x0: {
        n: $('ow-n').value,
        u: $('ow-u').value,
        unit: of.unit,
        w: of.w,
        box: box || 0,
        ml: ml || 0,
        ...(of.f && { f: 1, pro: $('ow-g').value, nu: getNu() }),
      },
    }),
  )[0];
  if (!o || (box && !o.box) || (ml && !o.ml) || $('ow-b').validity.badInput) return null;
  if (of.f && $('ow-g').validity.badInput) return null;
  return ml === '' && !of.f && of.unit && MIXED.includes(of.unit) && $('ow-m').validity.badInput ? null : o;
};
function ownCheck() {
  if (of.own) of.unit = plainName($('ow-x').value).slice(0, 12);
  const u = of.unit || 'หน่วย';
  for (const e of document.querySelectorAll('.owu')) e.textContent = u;
  $('owbl').textContent = of.f ? `ซื้อมาครั้งละกี่${u}` : `1 ${packName(u)}มีกี่${u}`;
  const o = readOwn();
  $('owok').disabled = !o;
  $('owp').textContent = !$('ow-n').value.trim()
    ? 'ใส่แค่ชื่อก็ได้ ที่เหลือเราเลือกไว้ให้แล้ว'
    : !of.unit
      ? 'พิมพ์หน่วยที่ใช้ เช่น กำมือ'
      : !of.f && !of.w.length
        ? 'เลือกเวลากินอย่างน้อย 1 ช่วง'
        : !o
          ? stepOf(of.unit) === 1 || ['กรัม', 'มล.'].includes(of.unit)
            ? 'จำนวนต้องเป็นเลขเต็มตั้งแต่ 1 ขึ้นไป'
            : 'จำนวนต้องเป็นตัวเลขมากกว่า 0'
          : o.f
            ? `กินครั้งละ ${half(o.u)} ${o.unit}${o.pro ? ` ได้โปรตีน ${half(o.pro)} กรัม` : ''}${o.box ? '' : ' ไม่นับของเหลือ'}`
            : `กิน${o.w.map((k) => S[k].n).join(' ')} ครั้งละ ${o.u} ${o.unit}${o.box ? ` ${packName(o.unit)}หนึ่งอยู่ได้ราว ${Math.floor(o.box / (o.u * o.w.length))} วัน` : ' ไม่นับของเหลือ'}`;
}
function ownForm() {
  const chip = (g, v, t, on) =>
    `<button id="ow-${g}-${v}" data-g="${g}" data-v="${v}" aria-pressed="${on}">${t}</button>`;
  $('owh').textContent = of.id ? 'แก้รายละเอียด' : of.read ? 'ตรวจให้ตรงกับฉลาก' : 'กรอกเอง';
  $('ow-k').innerHTML = chip('k', 's', 'อาหารเสริม', !of.f) + chip('k', 'f', 'ของกิน', of.f);
  $('ow-k').hidden = !!of.id;
  $('owt').hidden = of.f;
  $('owg').hidden = !of.f;
  $('ow-n').placeholder = of.f ? 'เช่น ทูน่ากระป๋อง' : 'เช่น แคลเซียม';
  $('ow-w').innerHTML = Object.entries(S)
    .map(([k, q]) => chip('w', k, q.n, of.w.includes(k)))
    .join('');
  $('ow-t').innerHTML =
    (of.f ? FOOD_UNITS : SUP_UNITS).map((k) => chip('t', k, k, !of.own && of.unit === k)).join('') +
    chip('t', '', 'หน่วยอื่น', of.own);
  $('ow-x').hidden = !of.own;
  $('owm').hidden = of.f || !MIXED.includes(of.unit);
  $('owok').textContent = of.id ? 'บันทึก' : 'เพิ่มตัวนี้';
  $('owd').hidden = !of.id;
  $('owd').textContent = of.sure ? 'แตะอีกครั้งเพื่อเลิกกิน' : 'เลิกกินตัวนี้';
  ownCheck();
}
// รายการเปลี่ยนแล้ว วันนี้ต้องนับตามรายการใหม่
const useChanged = (was) => {
  useOwn();
  setUsed(s.use);
  replan(was);
};
// แก้เฉพาะตัวที่แผนเปลี่ยน ที่ผู้ใช้ปรับไว้เฉพาะวันนี้ต้องอยู่เหมือนเดิม
const replan = (was) => {
  const d = s.days[today];
  if (d) replanDay(d, planFor(d, today), was, CORE());
};
// จัดเมนู: แต่ละตัวกินช่วงไหน บ่อยแค่ไหน หรือปรับเฉพาะวันนี้
let mn = { v: 'all', open: '' };
const openMenu = (v, open = '') => {
  mn = { v, open };
  offer = toast = '';
  setShelf('menu');
  show('shelf');
};
const tmr = () => key(ago(-1));
// เริ่มวันเว้นวันให้ต่อจากครั้งล่าสุด: กินไปเมื่อวาน ครั้งต่อไปคือพรุ่งนี้
const nextFrom = (i) => {
  const ate = (k) => Object.keys(day(k).t).some((q) => q.slice(1) === i) || extras(day(k)).some(([, x]) => x.i === i);
  return !ate(today) && ate(key(ago(1))) ? tmr() : today;
};
// ฉลากหรือหลักทั่วไปแนะนำไม่เกินเท่านี้ต่อวัน
const TOP = { dx: 2, c: 1, b: 1, o: 1, q: 1 };
const menuNote = (i, n) =>
  TOP[i] && n > TOP[i]
    ? `มากกว่าที่แนะนำ วันละ ${TOP[i]} ครั้ง ดูฉลากก่อน`
    : i === 'z' && mn.v === 'all' && ruleOf(i).w.length && ruleOf(i).q !== 'l' && I.z.per > 3 / 7
      ? 'แนะนำไม่เกิน 3 ครั้งใน 7 วัน'
      : '';
function menuView() {
  const one = mn.v === 'day',
    c = coreOf(day()),
    list = Object.keys(I).filter((i) => uses(i) && !isMeal(i)),
    chip = (i, g, v, t, on) =>
      `<button id="mc-${i}-${g}-${v}" data-i="${i}" data-g="${g}" data-v="${v}" aria-pressed="${on}">${t}</button>`;
  for (const b of $('mcv').children) b.setAttribute('aria-pressed', b.dataset.v === mn.v);
  $('mcp').textContent = one ? 'เปลี่ยนแค่วันนี้ พรุ่งนี้กลับไปตามแผนเดิม' : 'ใช้กับทุกวันตั้งแต่วันนี้ วันที่ผ่านมาไม่เปลี่ยน';
  $('mcr').hidden = !one || byOrder(c).join() === CORE().join();
  $('mcl').innerHTML = list.length
    ? list
        .map((i) => {
          const r = ruleOf(i),
            w = one ? c.filter((k) => k.slice(1) === i).map((k) => k[0]) : r.w,
            op = !one && (mn.open === i || (r.w.length && r.q === 'd')),
            note = menuNote(i, w.includes('a') ? 1 : w.length),
            sub = one ? (w.length ? 'กินวันนี้' : 'วันนี้ไม่กิน') : often(i);
          return `<div class="mu"><div class="muh">${icon(i)}<span><b>${I[i].n}</b><small>ครั้งละ ${half(I[i].u)} ${I[i].unit}</small></span>${one ? `<em class="${w.length ? '' : 'no'}">${sub}</em>` : `<button id="mc-${i}-o" data-i="${i}" data-g="o" aria-expanded="${!!op}">${sub}</button>`}</div>
<div class="muw">${['m', 'l', 'n', 'e', 'a'].map((k) => chip(i, 'w', k, k === 'a' ? 'เวลาไหน<br>ก็ได้' : S[k].n, w.includes(k))).join('')}</div>${
            op
              ? `<div class="muq">${[
                  ['1', 'ทุกวัน'],
                  ['2', 'วันเว้นวัน'],
                  ['d', 'เลือกวัน'],
                  ['l', 'วันเวท'],
                ]
                  .map(([v, t]) => chip(i, 'q', v, t, String(r.q) === v && r.w.length > 0))
                  .join('')}</div>${
                  r.w.length && r.q === 2
                    ? `<div class="mus"><span>ครั้งต่อไป</span>${chip(i, 's', today, 'วันนี้', dueOn(i, today))}${chip(i, 's', tmr(), 'พรุ่งนี้', !dueOn(i, today))}</div>`
                    : ''
                }${r.w.length && r.q === 'd' ? `<div class="mud">${DAYS.map((x) => chip(i, 'd', x, DN[x], r.d.includes(x))).join('')}</div>` : ''}`
              : ''
          }${note ? `<p>${note}</p>` : ''}</div>`;
        })
        .join('')
    : '<p>ยังไม่มีอาหารเสริมในรายการ เพิ่มได้ที่หน้าของ</p>';
}
const setRule = (i, r, m) => {
  push();
  const was = CORE();
  s.plan = { ...s.plan, [i]: r };
  useChanged(was);
  put(m);
};
const ruleSays = (i) => {
  const r = ruleOf(i);
  if (!r.w.length) return `เอา ${I[i].n} ออกจากแผนแล้ว`;
  return `${I[i].n} ${often(i)} ${r.w.map((k) => (k === 'a' ? 'เวลาไหนก็ได้' : S[k].n)).join(' ')}${r.q === 2 ? ` ครั้งต่อไป${dueOn(i, today) ? 'วันนี้' : 'พรุ่งนี้'}` : ''}`;
};
const toggleW = (w, v) =>
  w.includes(v) ? w.filter((x) => x !== v) : v === 'a' ? ['a'] : [...w.filter((x) => x !== 'a'), v];
const change = (i, r) => {
  setRule(i, r, '');
  toast = ruleSays(i);
  offer = 'undo';
  snack();
};
$('menu').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const { i, g, v } = b.dataset,
    r = i && ruleOf(i);
  if (b.parentNode.id === 'mcv') mn.v = v;
  else if (b.id === 'mcr') {
    push();
    const d = edit();
    d.c = CORE();
    settleDay(d);
    put('วันนี้กลับไปตามแผนแล้ว');
  } else if (g === 'o') mn.open = mn.open === i ? '' : i;
  else if (g === 'w' && mn.v === 'day') {
    push();
    const d = edit(),
      w = toggleW(
        d.c.filter((k) => k.slice(1) === i).map((k) => k[0]),
        v,
      );
    d.c = byOrder([...d.c.filter((k) => k.slice(1) !== i), ...w.map((k) => k + i)]);
    settleDay(d);
    put(
      w.length ? `วันนี้กิน ${I[i].n} ${w.map((k) => (k === 'a' ? 'เวลาไหนก็ได้' : S[k].n)).join(' ')}` : `วันนี้ไม่กิน ${I[i].n}`,
    );
  } else if (g === 'w') {
    const w = ['m', 'l', 'n', 'e', 'a'].filter((k) => toggleW(r.w, v).includes(k));
    change(i, { ...r, w });
  } else if (g === 'q') {
    const w = r.w.length ? r.w : ['a'];
    mn.open = i;
    change(
      i,
      v === '2'
        ? { w, q: 2, s: nextFrom(i) }
        : v === 'd'
          ? { w, q: 'd', d: r.d || [1, 3, 5] }
          : { w, q: v === 'l' ? 'l' : 1 },
    );
  } else if (g === 's') change(i, { ...r, s: v });
  else if (g === 'd') {
    const d = r.d.includes(+v) ? r.d.filter((x) => x !== +v) : [...r.d, +v];
    if (!d.length) return snackNow('ต้องเหลืออย่างน้อย 1 วัน ถ้าไม่กินแล้ว แตะช่วงเวลาออก');
    change(i, { ...r, d });
  }
  menuView();
  $(b.id)?.focus({ preventScroll: true });
};
$('tomenu').onclick = () => openMenu('day');
// BodyKey เดิมตั้งไว้เฉพาะวันเวท ถ้าเพิ่งกินอยู่ ถามครั้งเดียวว่าอยากกินแบบไหน
const askK = () => {
  $('kq').hidden = !!s.plan?.k || !uses('k') || left('k') === 0 || waitDays() > 0 || !units('k', key(ago(14)));
};
$('kq').onclick = (e) => {
  const v = e.target.closest('button')?.dataset.v;
  if (!v) return;
  if (v === '?') {
    openMenu('all', 'k');
    return $('mc-k-o').scrollIntoView({ block: 'center' });
  }
  change('k', v === '2' ? { w: ['a'], q: 2, s: nextFrom('k') } : { w: ['e'], q: 'l' });
};
// กินอย่างอื่นเพิ่มจากแผน: เลือกของ จำนวน และช่วงเวลา
let af = null;
// สารอาหารของทั้งวันถ้ากินตามแผนครบ รวมที่กินเพิ่ม และรวมตัวที่กำลังจะเพิ่ม
const nutAll = (d, more) => {
  const c = {},
    v = {};
  for (const k of new Set([...coreOf(d), ...Object.keys(d.t)])) c[k.slice(1)] = (c[k.slice(1)] || 0) + 1;
  for (const x of [...Object.values(d.x || {}), ...(more ? [more] : [])])
    if (x.i && !isMeal(x.i)) c[x.i] = (c[x.i] || 0) + x.n / I[x.i].u;
  for (const [i, n] of Object.entries(c)) for (const [k, x] of Object.entries(NU[i] || {})) v[k] = (v[k] || 0) + x * n;
  return { c, v };
};
function openAdd(n = 0) {
  af = { n, i: '', other: false, q: 1, s: n ? 'm' : cur, swap: '', back: page };
  $('ad-o').value = $('ad-p').value = $('ad-c').value = '';
  // แถบยกเลิกของรายการก่อนหน้าจะบังฟอร์ม
  offer = toast = '';
  show('add');
  addForm();
}
// มื้อในแผนของตัวนี้ที่ยังไม่ได้จด ช่วงเดียวกันมาก่อน
const pending = () => {
  if (!af.i || isMeal(af.i)) return [];
  const d = day(key(ago(af.n)));
  const ks = coreOf(d).filter((k) => k.slice(1) === af.i && !d.t[k]);
  const here = af.s + af.i;
  for (const k of ['a' + af.i, here]) if (!ks.includes(k) && S[k[0]].opt.includes(af.i) && !d.t[k]) ks.unshift(k);
  return ks.sort((a, b) => (b === here) - (a === here));
};
// ของสดทั่วไปที่ไม่มีฉลาก: เลือกแล้วใส่จำนวน สารอาหารคิดให้
const common = () => (af.other ? COMMON.find((c) => c.n === plainName($('ad-o').value)) : null);
const amountOf = (c, q) => (c.unit === '100 กรัม' ? `${round2(q * 100)} กรัม` : `${half(q)} ${c.unit}`);
function addForm() {
  const chip = (g, v, t, on) =>
      `<button id="ad-${g}-${v || '0'}" data-g="${g}" data-v="${v}" aria-pressed="${on}">${t}</button>`,
    d = day(key(ago(af.n))),
    x = I[af.i];
  $('adh').textContent = af.n ? `กินอะไรเพิ่ม ${af.n === 1 ? 'เมื่อวาน' : th(ago(af.n))}` : 'กินอะไรเพิ่ม';
  $('ad-i').innerHTML =
    Object.keys(I)
      .filter(uses)
      .map((i) => chip('i', i, icon(i) + I[i].n, af.i === i))
      .join('') + chip('other', '1', FD.rice + 'อย่างอื่น', af.other);
  const old = new Map();
  for (const k of Object.keys(s.days).sort().reverse())
    for (const v of Object.values(s.days[k].x || {})) if (v.o && !old.has(v.o) && old.size < 6) old.set(v.o, v);
  $('adr').innerHTML = [...old].map(([o]) => `<button data-g="old" data-v="${o}">${o}</button>`).join('');
  const cm = common();
  $('adr').innerHTML += COMMON.map((c, n) => chip('cm', n, c.n, cm === c)).join('');
  af.old = old;
  $('adm').hidden = !!cm;
  $('ado').hidden = !af.other;
  $('ad-s').innerHTML = Object.entries(S)
    .map(([k, q]) => chip('s', k, q.n, af.s === k))
    .join('');
  const ks = pending(),
    was0 = af.i && !isMeal(af.i) ? loggedOf(d, af.i) : [],
    mv = was0.filter((x) => x.s !== af.s);
  if (af.swap && !ks.includes(af.swap) && !mv.some((x) => 'mv' + x.ref === af.swap)) af.swap = '';
  $('adw').hidden = !ks.length && !mv.length;
  $('ad-w').innerHTML =
    ks
      .map((k) =>
        chip(
          'w',
          k,
          k[0] === 'a' ? 'ของวันนี้ในแผน' : k[0] === af.s ? `ของช่วง${S[k[0]].n}ในแผน` : `กินแทนช่วง${S[k[0]].n}`,
          af.swap === k,
        ),
      )
      .join('') +
    mv.map((x) => chip('w', 'mv' + x.ref, `ย้ายจากช่วง${S[x.s].n}มา`, af.swap === 'mv' + x.ref)).join('') +
    chip('w', '', was0.length ? 'กินอีกครั้ง' : 'เพิ่มจากแผน', !af.swap);
  $('adq').hidden = !cm && (!af.i || !!af.swap);
  $('adn').textContent = x ? `${half(af.q)} ${x.unit}` : cm ? amountOf(cm, af.q) : '';
  const out = [];
  if (cm) out.push(`ราว ${nf(cm.nu.kc * af.q)} กิโลแคลอรี โปรตีน ${nf(cm.pro * af.q)} กรัม เป็นค่าเฉลี่ย`);
  if (was0.length)
    out.push(
      `${af.n ? 'วันนั้น' : 'วันนี้'}จดไว้แล้ว ${was0.map((w) => `${S[w.s].n} ${half(w.n)} ${x.unit}`).join(', ')} ${af.swap.startsWith('mv') ? 'จะย้ายมา ไม่หักของเพิ่ม' : 'ถ้ากดจดจะนับเพิ่มอีกครั้ง'}`,
    );
  if (ks.includes(af.swap) && af.swap[0] !== 'a' && af.swap[0] !== af.s)
    out.push(`นับเป็นครั้งของช่วง${S[af.swap[0]].n} ${af.n ? 'วันนั้น' : 'วันนี้'}ไม่ต้องกินช่วง${S[af.swap[0]].n}อีก`);
  if (x && !af.swap) {
    // การ์ดที่มากับช้อน ออล แพลนท์: ½ = 9, 1 = 17, 1½ = 26, 2 = 35 กรัม
    const pro = ((x.pro || NU[af.i]?.pro || 0) * af.q) / x.u;
    if (pro) out.push(`ได้โปรตีน ${Math.round(pro - 0.01)} กรัม`);
    if (x.nu?.kc) out.push(`พลังงาน ${nf((x.nu.kc * af.q) / x.u)} กิโลแคลอรี`);
    if (x.mix) out.push(`ผสม${x.mix.water} ${Math.round((x.mix.ml * af.q) / x.u)} มล.`);
    const was = nutAll(d).v,
      now = nutAll(d, { i: af.i, n: af.q }).v;
    const over = Object.entries(NT).filter(([k, t]) => t[3] && (now[k] || 0) > t[3] && now[k] > (was[k] || 0));
    for (const [k, t] of over) out.push(`${t[0]}ทั้งวันจะเป็น ${nf(now[k])} ${t[1]} เกินเพดาน ${nf(t[3])}`);
    if (af.i === 'c') out.push('ฉลาก Bio C Plus แนะนำวันละ 1 เม็ด');
    if (isOwn(af.i) && !x.f) out.push('ตัวนี้กรอกเอง แอปไม่รู้ว่าเกินขนาดไหม ดูฉลากด้วย');
  }
  if (x && !x.f && !af.n) {
    const w = tooSoon(af.s + af.i);
    if (w) out.push(w);
  }
  $('adp').innerHTML = out.map((t) => `<span>${esc(t)}</span>`).join('');
  $('adok').disabled = !(af.i || (af.other && plainName($('ad-o').value)));
  $('adok').textContent = af.i || af.other ? 'จดเลย' : 'เลือกของก่อน';
}
$('more').onclick = () => openAdd();
$('add').addEventListener('input', addForm);
$('add').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input')) e.target.blur();
});
$('add').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const { g, v } = b.dataset;
  const back = () => {
    const n = af.n;
    show(af.back);
    planN = n;
  };
  if (b.id === 'adx') {
    back();
    return render();
  }
  if (b.id === 'adok') {
    push();
    const from = af.swap.startsWith('mv') && loggedOf(day(key(ago(af.n))), af.i).find((x) => 'mv' + x.ref === af.swap);
    if (from) moveLog(af.n, af.i, from, af.s);
    else if (af.swap) shiftDose(af.n, af.swap, af.s);
    else if (af.i) addExtra(af.n, { i: af.i, n: af.q, s: af.s });
    else {
      const cm = common(),
        o = plainName($('ad-o').value),
        old = af.old?.get(o),
        kc = Math.min(5000, Math.max(0, Math.round(+$('ad-c').value || 0))),
        nu = cm ? times(cm.nu, af.q) : kc ? (Math.round(old?.nu?.kc) === kc ? old.nu : { kc }) : null;
      addExtra(af.n, {
        o: cm ? plainName(`${cm.n} ${amountOf(cm, af.q)}`) : o,
        p: Math.min(200, Math.max(0, Math.round(cm ? cm.pro * af.q : +$('ad-p').value || 0))),
        ...(nu && { nu }),
        s: af.s,
      });
    }
    if (!af.n) cur = af.s;
    back();
    return go();
  }
  if (g === 'i') {
    af.i = v;
    af.other = false;
    af.q = I[v].u;
  }
  if (g === 'other') {
    af.i = '';
    af.other = true;
    af.q = 1;
  }
  if (g === 'old') {
    $('ad-o').value = v;
    const was = af.old.get(v);
    $('ad-p').value = was?.p || '';
    $('ad-c').value = Math.round(was?.nu?.kc || 0) || '';
  }
  if (g === 'cm') {
    $('ad-o').value = COMMON[v].n;
    af.q = 1;
  }
  if (g === 's') af.s = v;
  if (g === 'w') af.swap = v;
  // ช่วงนี้ในแผนยังไม่ได้จด แปลว่าน่าจะหมายถึงอันนั้น
  if (g === 'i' || g === 's') {
    // ยังมีของช่วงอื่นในแผนค้างอยู่ ส่วนใหญ่คือสลับเวลากิน ไม่ใช่กินเพิ่ม
    const wait = pending();
    af.swap = wait.find((k) => k === af.s + af.i || k === 'a' + af.i) || wait[0] || '';
    // ตัวไม่บังคับที่จดไว้แล้วช่วงอื่น ส่วนใหญ่คือครั้งเดียวกัน
    const old = af.i && !af.swap && loose(af.i) ? loggedOf(day(key(ago(af.n))), af.i) : [];
    if (old.length && !old.some((x) => x.s === af.s)) af.swap = 'mv' + old[0].ref;
  }
  if (g === 'q') {
    const one = af.i ? stepOf(I[af.i].unit, I[af.i].u) : 0.5;
    af.q = round2(Math.max(one, Math.min(5000, af.q + v * one)));
  }
  addForm();
  $(b.id)?.focus({ preventScroll: true });
};
$('scn').onclick = () => openOwn();
$('scu').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) openOwn('', sc.names[b.dataset.n]);
};
$('own').addEventListener('input', ownCheck);
$('own').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input')) e.target.blur();
});
$('own').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const { g, v } = b.dataset,
    id = of.id;
  if (b.id === 'owx') return show(id ? 'shelf' : 'scan');
  if (b.id === 'owd') {
    if (!of.sure) {
      of.sure = true;
      return ownForm();
    }
    push();
    const was = CORE();
    s.use = Object.keys(I).filter((i) => uses(i) && i !== id);
    useChanged(was);
    show('shelf');
    return put(`เลิกกิน ${I[id].n} แล้ว ประวัติเดิมยังอยู่`);
  }
  if (b.id === 'owok') {
    const o = readOwn();
    if (!o) return;
    if (id) {
      push();
      // เปลี่ยนจำนวนต่อครั้งแล้ว ของที่เหลือตอนนี้ต้องเท่าเดิม
      const l = left(id),
        about = s.stock[id]?.e;
      const was = CORE();
      s.own = { ...s.own, [id]: o };
      // เลือกช่วงเวลาใหม่ในหน้านี้ ให้แผนเปลี่ยนตามด้วย
      if (s.plan?.[id] && of.wset) s.plan = { ...s.plan, [id]: { ...s.plan[id], w: o.w } };
      useChanged(was);
      if (l != null) setLeft(id, l, about);
      else if (o.box) setLeft(id, o.box);
      show('shelf');
      return put(`บันทึก ${o.n} แล้ว`);
    }
    // ชื่อเดิมที่เคยกรอกไว้ ใช้ตัวเดิม ไม่สร้างซ้ำ
    const old = Object.entries({ ...s.own, ...sc.own }).find(([, x]) => x.n.toLowerCase() === o.n.toLowerCase()),
      to = old?.[0] || 'x' + Date.now().toString(36);
    if (!old || !uses(to)) sc.own[to] = o;
    sc.got[to] ??= { n: 1 };
    sc.names = sc.names.filter((x) => x !== of.read);
    sc.note = old && uses(to) ? `${o.n} มีอยู่แล้ว จะเติมของให้` : `เพิ่ม ${o.n} แล้ว กดจดด้านล่างได้เลย`;
    show('scan');
    $('scok').scrollIntoView({ block: 'end' });
    return;
  }
  if (g === 'w') of.wset = true;
  if (g === 'w') of.w = of.w.includes(v) ? of.w.filter((x) => x !== v) : [...of.w, v];
  if (g === 't') {
    of.own = !v;
    if (v) of.unit = v;
  }
  if (g === 'k' && of.f !== (v === 'f')) {
    of.f = v === 'f';
    of.own = false;
    of.unit = of.f ? 'กระป๋อง' : 'เม็ด';
    if (!$('ow-b').value && of.f) $('ow-b').value = 1;
    else if (!of.f && $('ow-b').value === '1') $('ow-b').value = '';
  }
  of.sure = false;
  ownForm();
  $(b.id)?.focus({ preventScroll: true });
};
const NI = {
  me: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="#9fdcf6"/><path d="M8 38c2-9 8-13 16-13s14 4 16 13a21 21 0 0 1-32 0z" fill="#3d66c4"/><circle cx="24" cy="18" r="9" fill="#ffcdb8"/><path d="M14.500 18c-1-13 20-13 19 0-3-1-5-3-6-5-3 3-8 5-13 5z" fill="#4a3730"/></svg>',
  today: face(4),
  garden: `<svg viewBox="22 14 156 204" aria-hidden="true">${tree(6)}</svg>`,
  nut: FD.rice,
  shelf: jar('c', 0.62)
    .replace('fill="#fff" stroke="#17293b"', 'fill="#fff" stroke="#4b6078"')
    .replace('rx="3" fill="#17293b"', 'rx="3" fill="#4b6078"'),
};
for (const p in NI) $('n-' + p).insertAdjacentHTML('afterbegin', NI[p]);
// กันจอกระโดด: สิ่งที่แตะต้องอยู่ที่เดิม ที่เหลือค่อย ๆ เลื่อนตาม
const FLIP = ['yest', 'steps', 'items', 'meal', 'ask', 'quick', 'nf', 'stock', 'ord'],
  topOf = (e) => e.getBoundingClientRect().top,
  seen = (e) => e && e.isConnected && e.offsetParent !== null;
let hold = null;
const pin = () => {
  const c = $(PG[NAMES.indexOf(page)]);
  c.style.minHeight = Math.ceil(scrollY + innerHeight) + 'px';
};
document.addEventListener(
  'click',
  (e) => {
    hold = null;
    const b = e.target.closest('button');
    if (!b) return;
    if (e.timeStamp < block && bEl && (b === bEl || (b.id && b.id === bEl.id))) {
      e.stopPropagation();
      e.preventDefault();
      return;
    }
    free = false;
    if (b.closest('#nav,#toast')) return;
    pin();
    const c = [];
    for (let x = b; x && x !== document.body; x = x.parentElement) {
      const d = x.dataset;
      const q = x.id
        ? '#' + CSS.escape(x.id)
        : x === b && d.f
          ? `#${b.closest('[id]').id} [data-f="${d.f}"][data-v="${d.v}"]`
          : '';
      if (q) c.push([q, topOf(x)]);
    }
    if (b.closest('#ms') && b.dataset.o) c[0][0] = '#ms .mc';
    hold = {
      c,
      ms: c[0]?.[0] === '#ms .mc',
      f: FLIP.map($)
        .filter(seen)
        .map((x) => [x, topOf(x)]),
    };
  },
  true,
);
document.addEventListener('click', (e) => {
  const H = hold;
  hold = null;
  if (!H || free) return;
  const k = H.c.findIndex(([q]) => seen(document.querySelector(q)));
  if (k < 0) return;
  const under = k > 0 && e.clientX ? document.elementFromPoint(e.clientX, e.clientY)?.closest('button') : null;
  if (under) {
    block = e.timeStamp + 400;
    bEl = under;
  }
  const d = topOf(document.querySelector(H.c[k][0])) - H.c[k][1];
  if (Math.abs(d) > 1) scrollBy(0, d);
  if (H.ms) $('ms').querySelector('.mc').scrollIntoView({ block: 'nearest', behavior: SM });
  else if (SM === 'smooth')
    for (const [x, t] of H.f)
      if (seen(x)) {
        const y = t - topOf(x);
        if (Math.abs(y) > 3)
          x.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], {
            duration: 220,
            easing: 'ease-out',
          });
      }
});
// คีย์บอร์ดมือถือ: ช่องที่พิมพ์ต้องอยู่เหนือคีย์บอร์ดเสมอ
const vv = window.visualViewport;
let H0 = innerHeight,
  W0 = 0;
const size = () => {
  if (innerWidth !== W0) {
    W0 = innerWidth;
    H0 = innerHeight;
    document.documentElement.style.setProperty('--vh', innerHeight / 100 + 'px');
  } else H0 = Math.max(H0, innerHeight);
};
size();
addEventListener('resize', size);
const field = () => {
  const f = document.activeElement;
  return f && f.matches('input,textarea') ? f : null;
};
const lift = () => {
  const f = field();
  if (!f || !document.body.classList.contains('ty')) return;
  const up = vv && vv.height < innerHeight * 0.85,
    sh = innerHeight < H0 * 0.85,
    T = up ? vv.offsetTop : 0,
    B = T + (up ? vv.height : sh ? innerHeight : innerHeight * 0.5) - 12;
  const a = topOf(f.closest('label') || f) - 12,
    z = (f.id === 'note' ? $('ex') : f.id === 'bt' ? $('br') : f).getBoundingClientRect().bottom;
  let d = z > B ? z - B : 0;
  if (a - d < T) d = a - T;
  if (Math.abs(d) > 2) scrollBy({ top: d, behavior: SM });
};
let kt = 0;
document.addEventListener('focusin', () => {
  if (field() && matchMedia('(pointer:coarse)').matches) {
    clearTimeout(kt);
    document.body.classList.add('ty');
    setTimeout(lift, 60);
    setTimeout(lift, 420);
  }
});
document.addEventListener('focusout', () => {
  if (document.body.classList.contains('ty')) pin();
  clearTimeout(kt);
  kt = setTimeout(() => {
    if (field() || !document.body.classList.contains('ty')) return;
    // ปิดคีย์บอร์ดแล้วไม่ให้เหลือที่ว่างใต้เนื้อหา: เลื่อนกลับนุ่ม ๆ เท่าที่จำเป็น
    const c = $(PG[NAMES.indexOf(page)]),
      y = scrollY;
    document.body.classList.remove('ty');
    c.style.minHeight = '';
    const end = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    if (end >= y) return scrollTo(0, y);
    c.style.minHeight = Math.ceil(y + innerHeight) + 'px';
    scrollTo(0, y);
    scrollTo({ top: end, behavior: SM });
  }, 250);
});
vv?.addEventListener('resize', () => setTimeout(lift, 30));
useOwn();
setUsed(s.use);
cur = clockSlot = slotNow();
save();
render();
// ปัดเปลี่ยนแท็บย่อยของหน้าที่เปิดอยู่
onSwipe(
  () => $({ today: 'tabs', garden: 'rng', nut: 'eh', shelf: 'vs' }[page]),
  (bar) => {
    // หน้าวันนี้เนื้อหาแต่ละแท็บวางเหมือนกัน อยู่ที่เดิมได้ หน้าอื่นเนื้อหาคนละเรื่อง เริ่มอ่านจากบน
    if (bar.id === 'eh' || bar.id === 'vs') scrollTo(0, 0);
  },
);
// แจ้งเตือน: วางแผนในเครื่อง ส่งขึ้นเซิร์ฟเวอร์แค่เวลา
function bellPlan() {
  const days = [];
  for (let n = 0; n < 14; n++) {
    const date = key(ago(-n)),
      d = n ? { t: {}, r: {}, c: CORE(date) } : day(date),
      items = [];
    const wait = (k) => coreIn(k, d).filter((i) => !d.t[k + i]).length,
      any = wait('a'),
      // ไม่กำหนดเวลา เตือนพร้อมชุดเย็น
      slots = Object.keys(S).filter((k) => coreIn(k, d).length || (k === 'e' && any));
    for (const x of planDay(s.meds, date, date < s.start ? [] : slots))
      items.push({
        kind: x.kind,
        t: x.t,
        n: x.kind === 'med' ? +!d.r?.[x.key] : wait(x.slot) + (x.slot === 'e' ? any : 0),
      });
    days.push({ date, off: !!d.off, items });
  }
  const plan = remind(days, bell.mode, Date.now()),
    R = bell.mode !== 'med' && sopDue();
  if (R) plan.push(...sopBells(R.m, Date.now()));
  if (bellTry > Date.now() - 6e5)
    plan.unshift({ kind: 'try', t: bellTry, title: 'Meehaeng', body: 'แจ้งเตือนใช้งานได้แล้ว' });
  return plan;
}
function bellNow() {
  clearTimeout(bellT);
  if (!bell.mode) return;
  return bell.send(bellPlan()).catch(() => {});
}
function bellSoon() {
  clearTimeout(bellT);
  if (bell.mode) bellT = setTimeout(bellNow, 1500);
}
function bellView() {
  const w = where(),
    need = w.startsWith('ios') || w.endsWith('inapp'),
    on = !!bell.mode,
    denied = canPush() && Notification.permission === 'denied',
    b = (k, t, p) =>
      `<button class="${p === undefined ? 'pill' : ''}" id="bl-${k}" data-bell="${k}" ${p === undefined ? '' : `aria-pressed="${p}"`}>${t}</button>`;
  $('bls').textContent =
    bellNote ||
    (denied
      ? 'เครื่องนี้ปิดแจ้งเตือนของแอปไว้ เปิดได้ในการตั้งค่าของเครื่อง'
      : !canPush()
        ? need
          ? 'iPhone เตือนได้เมื่อติดตั้งเป็นแอปแล้วเท่านั้น (iOS 16.4 ขึ้นไป)'
          : 'เบราว์เซอร์นี้ไม่รองรับแจ้งเตือน'
        : !on
          ? 'เตือนเฉพาะที่ยังไม่ได้จด จดแล้วไม่กวน'
          : {
              few: 'อาหารเสริมเตือนวันละครั้งตอนค่ำ เฉพาะวันที่ยังจดไม่ครบ ส่วนยาเตือนตามเวลา SOP ที่ยังไม่ได้สั่งเตือน 2 ครั้งก่อนหมดเดือน',
              each: 'เตือนหลังเวลาของแต่ละมื้อครึ่งชั่วโมง เฉพาะมื้อที่ยังไม่จด ส่วนยาเตือนตามเวลา SOP ที่ยังไม่ได้สั่งเตือน 2 ครั้งก่อนหมดเดือน',
              med: 'เตือนตามเวลายาเท่านั้น',
            }[bell.mode]);
  const focus = document.activeElement?.id;
  $('blb').innerHTML = denied
    ? ''
    : !canPush()
      ? need
        ? b('inst', 'ดูวิธีติดตั้ง')
        : ''
      : on
        ? Object.entries(MODES)
            .map(([k, t]) => b(k, t, bell.mode === k))
            .join('') + b('off', 'ปิด', false)
        : b('on', 'เปิดแจ้งเตือน');
  $('blt').hidden = !on || denied;
  if (focus?.startsWith('bl-')) $(focus)?.focus({ preventScroll: true });
}
async function bellDo(k) {
  bellNote = '';
  if (k === 'inst') return openInstall();
  if (k === 'on') {
    try {
      const r = await bell.turnOn('few');
      if (r === 'granted') {
        await bell.send(bellPlan());
        snackNow('เปิดแจ้งเตือนแล้ว');
      } else if (r === 'default') bellNote = 'ยังไม่ได้อนุญาต แตะเปิดอีกครั้งได้เมื่อพร้อม';
    } catch {
      await bell.turnOff().catch(() => {});
      bellNote = 'เปิดไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่';
    }
  } else if (k === 'off') {
    await bell.turnOff().catch(() => {});
    snackNow('ปิดแจ้งเตือนแล้ว');
  } else if (k === 'try') {
    // เซิร์ฟเวอร์ตรวจทุก 5 นาที
    bellTry = Math.ceil((Date.now() + 15e3) / 6e4) * 6e4;
    try {
      await bell.send(bellPlan());
      bellNote = 'ส่งแล้ว ปิดหน้าจอรอได้เลย จะถึงใน 6 นาที';
    } catch {
      bellNote = 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง';
    }
  } else if (k in MODES) {
    bell.setMode(k);
    bellNow();
  }
  bellView();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) bellNow();
});
addEventListener('online', bellNow);

// ติดตั้งเป็นแอป: Android มีหน้าต่างติดตั้งให้เรียก ส่วน iPhone ต้องกดจากเมนูแชร์เอง
let ask = null,
  instBack = 'today';
const where = () =>
  platformOf(navigator.userAgent, {
    standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
    touch: navigator.maxTouchPoints,
  });
const canInstall = () => !!ask || !['installed', 'desktop'].includes(where());
const SHARE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 6.500 12 2.500l4 4M7 10H5v11h14V10h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PLUS =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const DOTS = (v) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${[5, 12, 19].map((n) => `<circle cx="${v ? 12 : n}" cy="${v ? n : 12}" r="2.200" fill="currentColor"/>`).join('')}</svg>`;
const ADD = [PLUS, 'เลื่อนลง แตะ <b>เพิ่มไปยังหน้าจอโฮม</b>', ''];
const HOW = {
  ios: [
    [DOTS(false), 'แตะ <b>•••</b> ข้างแถบที่อยู่ แล้วแตะ <b>แชร์</b>', 'ถ้าเห็นปุ่มแชร์อยู่แล้ว แตะได้เลย'],
    ADD,
    ['✓', 'เปิด <b>เปิดเป็นเว็บแอป</b> ไว้ แล้วแตะ <b>เพิ่ม</b>', 'iOS รุ่นเก่าไม่มีตัวเลือกนี้ แตะเพิ่มได้เลย'],
  ],
  'ios-other': [[SHARE, 'แตะปุ่ม <b>แชร์</b> ในแถบที่อยู่', 'ถ้าไม่เจอ ให้เปิดหน้านี้ใน Safari'], ADD, ['✓', 'แตะ <b>เพิ่ม</b>', '']],
  android: [
    [DOTS(true), 'แตะเมนู <b>⋮</b> มุมขวาบน', ''],
    [PLUS, 'แตะ <b>เพิ่มลงในหน้าจอหลัก</b> หรือ <b>ติดตั้งแอป</b>', ''],
    ['✓', 'แตะ <b>ติดตั้ง</b>', ''],
  ],
  inapp: [
    [DOTS(false), 'แตะเมนูของแอปนี้ แล้วเลือกเปิดในเบราว์เซอร์', 'iPhone ใช้ Safari ส่วน Android ใช้ Chrome'],
    ['✓', 'หน้านี้จะบอกขั้นต่อไปให้', ''],
  ],
};
function openInstall(back = page) {
  instBack = back;
  const w = where(),
    iphone = w.startsWith('ios'),
    inapp = w.endsWith('inapp');
  show('inst');
  $('inb').hidden = true;
  $('inp').textContent = inapp
    ? 'ตอนนี้เปิดอยู่ในแอปอื่น ต้องเปิดในเบราว์เซอร์ก่อนถึงจะติดตั้งได้'
    : ask
      ? 'เปิดจากไอคอนได้เลย เต็มจอ และใช้ได้แม้ไม่มีเน็ต'
      : iphone
        ? 'iPhone ไม่ให้เว็บติดตั้งเอง ต้องแตะ 3 ครั้งนี้ ทำครั้งเดียวพอ'
        : 'ทำครั้งเดียว แล้วเปิดจากไอคอนได้เลย';
  // เครื่องที่มีข้อมูลแล้วเท่านั้นที่ต้องพกรหัสไปด้วย
  $('ink').hidden = !(iphone && s.ob && sync.code);
  $('ins').textContent = '';
  $('inl').hidden = !!ask;
  $('inl').innerHTML = (HOW[inapp ? 'inapp' : w] || [])
    .map(([i, t, n]) => `<li><i>${i}</i><span>${t}${n ? `<small>${n}</small>` : ''}</span></li>`)
    .join('');
  $('ing').hidden = !ask;
  $('inx').textContent = s.ob ? 'ไว้ทีหลัง' : 'ใช้ในเบราว์เซอร์ไปก่อน';
}
const IKEY = 'imm1-inst';
const later = () => {
  try {
    localStorage.setItem(IKEY, Date.now());
  } catch {}
};
const nag = () => {
  let t = 0;
  try {
    t = +localStorage.getItem(IKEY) || 0;
  } catch {}
  return canInstall() && Date.now() - t > 14 * 864e5;
};
const banner = () => {
  $('me-inst').hidden = !canInstall();
  $('inb').hidden = !(s.ob && page === 'today' && nag()) || !$('up').hidden;
};
$('ing').onclick = async () => {
  if (!ask) return;
  const p = ask;
  ask = null;
  p.prompt();
  const { outcome } = await p.userChoice;
  if (outcome !== 'accepted') later();
  leaveInstall();
};
const leaveInstall = () => (s.ob ? show(instBack === 'inst' ? 'today' : instBack) : start());
$('inx').onclick = () => {
  later();
  leaveInstall();
};
$('inc').onclick = async () => {
  try {
    await navigator.clipboard.writeText(pretty(sync.code));
    sync.markSeen();
    $('ins').textContent = 'คัดลอกแล้ว';
  } catch {
    $('ins').textContent = pretty(sync.code);
  }
};
$('inb1').onclick = () => openInstall();
$('inb2').onclick = () => {
  later();
  $('inb').hidden = true;
};
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  ask = e;
  if (page === 'inst') openInstall(instBack);
  else banner();
});
addEventListener('appinstalled', () => {
  ask = null;
  $('inb').hidden = true;
  snackNow('ติดตั้งแล้ว เปิดจากไอคอน Meehaeng ได้เลย');
});
if (where() === 'installed') navigator.storage?.persist?.().catch(() => {});
if (!s.ob) {
  // แนะนำให้ติดตั้งก่อนเริ่มจด จะได้ไม่ต้องย้ายข้อมูล
  if (nag() && !location.hash.startsWith('#sync=') && !fromGoogle()) openInstall('today');
  else if (fromGoogle()) backFromGoogle();
  else start();
}
setTimeout(banner, 900);
// ลิงก์จาก QR: เอารหัสออกจากแถบที่อยู่ทันที และให้ผู้ใช้ยืนยันก่อนเชื่อมเสมอ
const fromLink = async () => {
  if (!SYNC || !location.hash.startsWith('#sync=')) return;
  const code = await readCode(location.hash);
  history.replaceState(null, '', location.pathname + location.search);
  if (!code) return;
  if (code === sync.code) snackNow('เครื่องนี้ใช้รหัสนี้อยู่แล้ว');
  else openJoin(code);
};
fromLink();
addEventListener('hashchange', fromLink);
if (s.ob && fromGoogle()) backFromGoogle();
if (SYNC)
  googleReady().then((ok) => {
    gOn = ok;
    if (page === 'me') syncView();
  });
try {
  if (sessionStorage.getItem('imm1-pass')) {
    sessionStorage.removeItem('imm1-pass');
    syOpen = 'passed';
    const step = sessionStorage.getItem(LKS);
    if (step && !lock.on) lkGo(step);
    show('me');
    $('sy').scrollIntoView({ block: 'center' });
  }
} catch {}
// มีเวอร์ชันใหม่: ถามเว็บตอนเปิดแอป ตอนกลับมาที่แอป และทุก 30 นาที ไม่รีเฟรชให้เองเพราะอาจกำลังกรอกอยู่
function upView() {
  const busy = ['ob', 'scan', 'med', 'own', 'inst'].includes(page);
  $('up').hidden = !upNew || upLater === upNew.deployed || busy;
  if (!upNew) return;
  $('upv').textContent = `${upNew.version} ข้อมูลอยู่ครบ`;
  if (!$('up').hidden) $('inb').hidden = true;
}
async function upCheck() {
  if (document.hidden || !APP.deployed || Date.now() - upAt < 6e4) return;
  upAt = Date.now();
  try {
    const res = await fetch('js/version.js', { cache: 'no-store' });
    const web = res.ok && readVersion(await res.text());
    if (web && isNewer(APP, web)) {
      upNew = web;
      upView();
    }
  } catch {}
}
$('up1').onclick = async () => {
  $('up1').disabled = true;
  $('up1').textContent = 'กำลังอัปเดต';
  save();
  try {
    sessionStorage.setItem('imm1-up', '1');
  } catch {}
  // เน็ตช้าก็ไม่ให้ค้าง รอตัวทำงานเบื้องหลังไม่เกิน 3 วินาที
  const reg = navigator.serviceWorker?.getRegistration().then((r) => r?.update());
  await Promise.race([reg, new Promise((r) => setTimeout(r, 3000))]).catch(() => {});
  location.reload();
};
$('up2').onclick = () => {
  upLater = upNew.deployed;
  upView();
};
upCheck();
setInterval(upCheck, 18e5);
document.addEventListener('visibilitychange', upCheck);
addEventListener('online', upCheck);
try {
  if (sessionStorage.getItem('imm1-up')) {
    sessionStorage.removeItem('imm1-up');
    snackNow(`อัปเดตเป็น ${APP.version} แล้ว`);
  }
} catch {}
const at = APP.deployed && new Date(APP.deployed);
$('ver2').textContent =
  `เวอร์ชัน ${APP.version}${at ? ` · deploy ${at.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })} ${at.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.` : ' · เครื่องพัฒนา'}${APP.commit ? ` · ${APP.commit}` : ''}`;
if (!SYNC) for (const id of ['sy', 'lkb']) $(id).hidden = $(id).previousElementSibling.hidden = true;
if (SYNC) codeDot();
const syncTick = () => !document.hidden && sync.on && sync.now();
syncTick();
// คนที่ใช้มาก่อนมีระบบนี้ เปิดให้และบอกให้รู้
if (SYNC && s.ob) sync.auto().then((made) => made && snackNow('เก็บข้อมูลขึ้นเซิร์ฟเวอร์แบบเข้ารหัสให้แล้ว ดูรหัสหรือปิดได้ในหน้าฉัน'));
setInterval(syncTick, 6e4);
document.addEventListener('visibilitychange', syncTick);
addEventListener('online', syncTick);

if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});

// ยังไม่ได้ตั้งค่าฝั่งเซิร์ฟเวอร์ ก็ไม่ต้องแสดงหัวข้อนี้ เปิดใช้อยู่แล้วแสดงเสมอเพื่อให้ปิดได้
bell.ready().then((ok) => {
  $('bl').hidden = !ok && !bell.mode;
  bellView();
});
bell
  .check()
  .then(bellNow)
  .catch(() => {});

// เปิดแอปไว้หลายหน้าต่างในเครื่องเดียวกัน ให้เห็นข้อมูลเดียวกันทันที
store.onChange((k, text) => {
  if (k !== 'imm1' || !text) return;
  try {
    const o = JSON.parse(text),
      old = shared(s);
    if (!clean(o)) return;
    s = { ...s, use: null, meds: {}, own: {}, plan: {}, menu: {}, sop: {}, ord: null, ...o, draft: s.draft };
    rebase(old, shared(s));
    lastN = lastOk = null;
    render();
  } catch {}
});
