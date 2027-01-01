// จับคู่คำที่อ่านได้จากฉลากกับรายการที่แอปรู้จัก
// รับ words: [{ text, h }] โดย h คือความสูงตัวอักษร ใช้แยกชื่อสินค้าออกจากส่วนผสมตัวเล็ก
import { RDI } from './food.js';

const clean = (t) =>
  t
    .toUpperCase()
    .normalize('NFKD')
    .replace(/[^A-Z0-9]/g, '');

export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

// คำยาวยอมให้อ่านผิดได้บ้าง คำสั้นต้องตรง
const like = (t, word) => {
  const slack = word.length >= 8 ? 2 : word.length >= 5 ? 1 : 0;
  return Math.abs(t.length - word.length) <= slack && distance(t, word) <= slack;
};
const isB = (t) => t === 'B' || t === '8';

// คำที่อยู่บนอาหาร ถ้าเจอโดยไม่มีชื่อแบรนด์อาหารเสริม ถือว่าไม่ใช่ (ทูน่าก็เขียน Omega 3 กับ Protein)
const FOOD =
  /^(TUNA|SALMON|SARDINES?|MACKEREL|CHICKEN|CHIPS|POTATO|SNACKS?|COOKIES?|BISCUITS?|CRACKERS?|WAFERS?|CHOCOLATE|CHOCO|BAR|NOODLES?|YOGH?URT|JUICE|DRINK|CEREALS?|GRANOLA|BREAD|RICE|SEAWEED|CANDY|SAUCE|SOYMILK)$/;
// หน่วยที่น่าจะเป็นของอาหารแต่ละแบบ ใช้ตั้งค่าเริ่มต้นให้ผู้ใช้แก้
const FOOD_UNIT = [
  [/TUNA|SALMON|SARDINE|MACKEREL/, 'กระป๋อง'],
  [/YOGH?URT/, 'ถ้วย'],
  [/JUICE|DRINK|SOYMILK/, 'กล่อง'],
  [/BREAD/, 'แผ่น'],
  [/CHIPS|SNACK|COOKIE|BISCUIT|CRACKER|WAFER|NOODLE|SEAWEED|CANDY|CEREAL|GRANOLA/, 'ซอง'],
];
const LEX =
  'TUNA SALMON SARDINE MACKEREL CHICKEN CHIPS POTATO SNACK COOKIE COOKIES BISCUIT CRACKER WAFER CHOCOLATE NOODLE NOODLES YOGURT JUICE CEREAL GRANOLA BREAD SEAWEED CANDY SOYMILK STEAK'.split(
    ' ',
  );
// "TUNE" บนฝากระป๋องคือ TUNA ที่อ่านเพี้ยน
const mend = (t) => {
  const c = clean(t);
  return c.length < 4 || LEX.includes(c) ? t : LEX.find((x) => x.length === c.length && distance(c, x) === 1) || t;
};
const PACK = /^(TABLETS?|CAPSULES?|SOFTGELS?|SUPPLEMENTS?|SACHETS?)$/;

// แต่ละกฎดูคำที่ตำแหน่ง i และคำถัดไป คืนจำนวนคำที่ใช้ หรือ 0 ถ้าไม่ใช่
// คำกว้าง ๆ เช่น Vitamin C, Omega, Protein ต้องมีชื่อแบรนด์หรือคำข้างเคียงยืนยัน ไม่อย่างนั้นยี่ห้ออื่นจะถูกจดผิดตัว
const RULES = {
  k: (a, b) => (like(a, 'BODYKEY') ? 1 : a === 'BODY' && b === 'KEY' ? 2 : 0),
  dx: (a, b) => (like(a, 'DOUBLEX') && a.endsWith('X') ? 1 : like(a, 'DOUBLE') && /^X/.test(b) ? 2 : 0),
  q: (a) => (like(a, 'PROBIOTIC') || like(a, 'PROBIOTICS') ? 1 : 0),
  c: (a, b, x) =>
    /^BIOC(PLUS)?$/.test(a) ? 1 : (a === 'BIO' || (like(a, 'VITAMIN') && x.brand)) && /^C(PLUS)?$/.test(b) ? 2 : 0,
  b: (a, b, x) =>
    like(a, 'VITAMIN') && (b === 'BPLUS' || (isB(b) && (x.brand || x.next === 'PLUS')))
      ? 2
      : isB(a) && b === 'PLUS'
        ? 2
        : a === 'BPLUS'
          ? 1
          : 0,
  o: (a, b, x) => ((like(a, 'OMEGA') || like(a, 'OMEGA3')) && (x.brand || like(x.prev, 'TRIPLE')) ? 1 : 0),
  z: (a) => (a === 'ZINC' ? 1 : 0),
  p: (a, b, x) => (like(a, 'PROTEIN') && (x.brand || like(x.prev, 'PLANT')) ? 1 : 0),
};

// ขนาดแพ็กที่ยอมรับ กันตัวเลขที่อ่านเพี้ยน (โปรตีนเป็นกรัม, Double X บอกจำนวนต่อสี)
const same = (...n) => Object.fromEntries(n.map((x) => [x, x]));
const SIZES = {
  p: same(450, 500, 900),
  dx: { 31: 93, 62: 186, 93: 93, 186: 186 },
  c: same(30, 60, 90, 100, 120, 180),
  b: same(30, 60, 90, 100, 120, 180),
  o: same(30, 60, 90, 120),
  q: same(30, 60),
  z: same(60, 90, 100, 120, 180),
  k: same(7, 14, 28),
};
const COUNT = /(\d{1,3})\s*(?:TABLETS?|TABS?|CAPSULES?|SOFTGELS?|SACHETS?|STICKS?|PACKETS?)\b/g;
const GRAMS = /(\d{3})\s*(?:G|GRAMS?)\b/g;

function sizeOf(id, text) {
  for (const m of text.matchAll(id === 'p' ? GRAMS : COUNT)) if (SIZES[id][m[1]]) return SIZES[id][m[1]];
  return undefined;
}

const tidy = (words) => words.map((x) => ({ t: clean(x.text), h: x.h || 1 })).filter((x) => x.t);
const hasBrand = (w) => w.some((x) => like(x.t, 'NUTRILITE') || like(x.t, 'AMWAY'));
export const isFood = (words) => {
  const w = tidy(words);
  return !hasBrand(w) && !w.some((x) => PACK.test(x.t)) && w.some((x) => FOOD.test(x.t));
};

// ของที่ไม่รู้จัก: เดาชื่อจากตัวหนังสือที่ใหญ่ที่สุด ให้ผู้ใช้ตรวจและแก้ก่อนจด
export function guess(read) {
  const words = read.map((x) => ({ ...x, text: mend(x.text) }));
  const w = words.filter((x) => clean(x.text) && !/[^\x20-\x7e]/.test(x.text)),
    named = w.filter((x) => /[A-Za-z]{3}/.test(x.text) && (x.c ?? 99) >= 55);
  if (!named.length) return null;
  const top = Math.max(...named.map((x) => x.h));
  // บนอาหาร ตัวเลขเดี่ยว ๆ กับเศษตัวอักษรมักเป็นลายบนห่อ ไม่ใช่ชื่อ
  const meal = isFood(words);
  const n = w
    .filter((x) => x.h >= top * (meal ? 0.6 : 0.7) && x.h <= top * 1.3 && (!meal || /[A-Za-z]{3}/.test(x.text)))
    .slice(0, 4)
    .map((x) => x.text.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9+]+$/g, ''))
    .filter((t) => t && !/^(mg|mcg|g|iu|ml)$/i.test(t))
    .map((t) => (/^[A-Z]{3,}$/.test(t) ? t[0] + t.slice(1).toLowerCase() : t))
    .join(' ')
    .slice(0, 30)
    .trim();
  if (!/[A-Za-z]{3}/.test(n)) return null;
  if (meal) {
    const all = words.map((x) => clean(x.text)).join(' ');
    return { n, unit: FOOD_UNIT.find(([re]) => re.test(all))?.[1] || 'ชิ้น', box: 1, f: 1 };
  }
  const m = /(\d{1,3})\s*(TABLETS?|TABS?|CAPSULES?|SOFTGELS?|SACHETS?)\b/i.exec(words.map((x) => x.text).join(' '));
  const unit = !m || /^T/i.test(m[2]) ? 'เม็ด' : /^SA/i.test(m[2]) ? 'ซอง' : 'แคปซูล';
  return { n, unit, box: m && +m[1] >= 5 ? +m[1] : 0 };
}

export function readLabel(words) {
  if (isFood(words)) return [];
  const w = tidy(words);
  const brand = hasBrand(w);
  const best = {};
  for (let i = 0; i < w.length; i++) {
    for (const [id, rule] of Object.entries(RULES)) {
      const near = { brand, prev: w[i - 1]?.t || '', next: w[i + 2]?.t || '' };
      if (rule(w[i].t, w[i + 1]?.t || '', near)) best[id] = Math.max(best[id] || 0, w[i].h);
    }
  }
  const top = Math.max(0, ...Object.values(best));
  const ids = Object.keys(best).filter((id) => best[id] >= top * 0.45);
  const text = words
    .map((x) => x.text)
    .join(' ')
    .toUpperCase();
  // ถ้าในรูปมีหลายตัว บอกไม่ได้ว่าจำนวนเป็นของตัวไหน จึงใช้ขนาดมาตรฐาน
  return ids.map((id) => ({ id, size: ids.length === 1 ? sizeOf(id, text) : undefined }));
}

// ฉลากโภชนาการ รับทีละบรรทัด ตัวอ่านไทยอ่านคำเพี้ยนบ่อยแต่อ่านเลขได้ดี
// โปรตีนที่อ่านคำไม่ออก จึงยืนยันด้วยพลังงาน: โปรตีน×4 + ไขมัน×9 + คาร์บ×4 ต้องใกล้เคียงที่ฉลากบอก
// วิตามินท้ายฉลากบอกเป็น % ตัวอักษรที่ตัวอ่านสับสนกันบ่อยให้ถือเป็นตัวเดียวกันก่อนเทียบชื่อ
const alike = (t) =>
  t
    .replace(/[^ก-๎]/g, '')
    .replace(/[\u0e48-\u0e4c]/g, '')
    .replace(/[ีึื]/g, 'ิ')
    .replace(/[บปมณ]/g, 'น')
    .replace(/[ชธ]/g, 'ซ')
    .replace(/[โใ]/g, 'ไ')
    .replace(/ฮ/g, 'อ');
const VIT = Object.entries({
  ไนอะซิน: 'ni',
  ซีลีเนียม: 'se',
  แคลเซียม: 'ca',
  ธาตุเหล็ก: 'fe',
  เหล็ก: 'fe',
  สังกะสี: 'zn',
  แมกนีเซียม: 'mg',
  ไอโอดีน: 'io',
  โฟเลต: 'fo',
  กรดโฟลิก: 'fo',
  ไบโอติน: 'bi',
  โพแทสเซียม: '',
  ฟอสฟอรัส: '',
}).map(([n, k]) => [alike(n), k]);
const pct = (t) => (t.length === 3 && +t > 200 ? +t.slice(0, 2) : +t); // "45%" มักอ่านเป็น 455
const LETTER = { เอ: 'va', ซี: 'vc', ดี: 'vd', อี: 've' };
function vitamins(L) {
  const out = {};
  for (const line of L) {
    // วิตามินต่างกันแค่ตัวท้าย จึงต้องอ่านตัวท้ายได้ตรง แล้วตัดออกก่อนเทียบแร่ธาตุ
    const t = line
      .replace(/\S*[บป][ีิ]\s*(12|1|2|6)\s+(\d{1,3})\s*%?/g, (_, b, v) => ((out['b' + b] ??= pct(v)), ' | '))
      .replace(/\S*ตามิ\S?\s*(เอ|ซี|ดี|อี|เค)\s*(\d{1,3})\s*%?/g, (_, n, v) => {
        if (LETTER[n]) out[LETTER[n]] ??= pct(v);
        return ' | ';
      });
    for (const m of t.matchAll(/([ก-๎][ก-๎\s]{2,16}?)\s*(\d{1,3})(?![\d.]|\s*[กม])/g)) {
      const a = alike(m[1]);
      const [d, , k] = VIT.map(([n, key]) => [distance(a, n) / n.length, n, key]).sort((x, y) => x[0] - y[0])[0];
      if (d <= 0.25 && k && +m[2] > 1) out[k] ??= pct(m[2]);
    }
  }
  return out;
}
const PANEL = /ชนาการ|แคล|ไขมัน|คอเลส|โซเดีย|ผลิตโดย|ผลิตและ|บริโภค|จํากัด|nutrition|calories/i;
const THAI_UNIT = [
  [/กระ[ปบ]/, 'กระป๋อง'],
  [/ซอง/, 'ซอง'],
  [/ขวด/, 'ขวด'],
  [/กลอง/, 'กล่อง'],
  [/ถวย/, 'ถ้วย'],
  [/ชิน/, 'ชิ้น'],
  [/แผน/, 'แผ่น'],
  [/ถุง/, 'ถุง'],
  [/แกว/, 'แก้ว'],
];
export function readFacts(lines) {
  const L = lines.map((t) =>
      t
        .replace(/[\u0e48-\u0e4c]/g, '')
        .replace(/ำ/g, 'ํา')
        .trim(),
    ),
    all = L.join(' | '),
    num = (re) => +(re.exec(all)?.[1] ?? NaN);
  const out = { panel: PANEL.test(all) };
  const unit = /(?:^|[^\d.])1\s*([ก-๎]{3,})/.exec(all)?.[1];
  const u = unit && THAI_UNIT.find(([re]) => re.test(unit));
  if (u) out.unit = u[1];
  const kcal =
    num(/(?<![\d.,])([1-9]\d{1,2})\s*(?:ก[^\d|]{0,10}[| ]*แคล|k?cal)/i) || num(/calories\D{0,4}([1-9]\d{1,2})/i);
  const fat = num(/[ไโใ][ขซ]\S{2,14}\s+(\d+(?:\.\d+)?)\s*ก/) || num(/total fat\D{0,4}(\d+(?:\.\d+)?)\s*g/i) || 0;
  const carb = /กว\S{1,3}\s*1\s*ก/.test(all)
    ? 0.5
    : num(/คาร[^\d|]{3,40}(\d+(?:\.\d+)?)\s*ก/) || num(/carb\D{0,14}(\d+)\s*g/i) || 0;
  const sug = [/ตาล\S*\s*(\d+(?:\.\d+)?)\s*ก/, /sugars?\D{0,4}(\d+(?:\.\d+)?)\s*g/i].map(num).find((x) => x >= 0);
  // อ่านคำว่าโซเดียมไม่ออก ใช้ % ที่อยู่ถัดจากน้ำตาล (100% = 2,000 มก.) ซึ่งตามด้วยโพแทสเซียมเสมอ
  let na = num(/[ไโใ][ซชธ]เด\S*\s*(\d+)\s*[มบ]/) || num(/sodium\D{0,4}(\d+)\s*mg/i);
  const at = L.findIndex((t) => /ตาล/.test(t));
  if (!na && at >= 0) {
    const p = L.slice(at + 1).findIndex((t) => /^\d{1,2}\s*%/.test(t)),
      next = L.slice(at + 2 + p).find((t) => /\d/.test(t));
    if (p >= 0 && /^\d{2,4}\s*[บมเ]/.test(next || '')) na = parseInt(L[at + 1 + p], 10) * 20;
  }
  const fits = (p) => Math.abs(p * 4 + fat * 9 + carb * 4 - kcal) <= Math.max(8, kcal * 0.1);
  const named = num(/protein\D{0,6}(\d+(?:\.\d+)?)\s*g/i) || num(/[ปบ]ร[ตด]ีน\s*(\d+(?:\.\d+)?)\s*ก/);
  const alone = L.map((t) => +(/^(\d+(?:\.\d+)?)\s*ก\.?$/.exec(t)?.[1] ?? NaN)).filter((p) => p && kcal && fits(p));
  const pro = named <= 100 && !(named * 4 > kcal * 1.15) ? named : alone[0];
  if (pro) out.pro = pro;
  const nu = {};
  if (kcal) nu.kc = kcal;
  // ไขมันกับคาร์บเชื่อได้เมื่อรวมกับโปรตีนแล้วตรงกับพลังงาน
  if (pro && kcal && fits(pro)) Object.assign(nu, { fat, carb: carb === 0.5 ? 0 : carb });
  if (sug >= 0 && sug <= (carb || 300)) nu.sug = sug;
  if (na) nu.na = na;
  for (const [k, v] of Object.entries(vitamins(L))) if (RDI[k]) nu[k] = Math.round(RDI[k] * v) / 100;
  if (out.panel && Object.keys(nu).length) out.nu = nu;
  return out;
}

// รูปหลายด้านของชิ้นเดียวกัน: เอาโปรตีนและหน่วยจากฉลากไปใส่ให้ตัวที่อ่านชื่อได้
// reads: [{ name, facts }] ตามลำดับรูป คืนรายการให้ผู้ใช้ตรวจ
export function gather(reads) {
  const out = [];
  let loose = {};
  const fill = (x, f) => {
    if (f.pro && !x.pro) x.pro = f.pro;
    if (f.nu) x.nu = { ...f.nu, ...x.nu };
    if (f.unit && !x.read) Object.assign(x, { unit: f.unit, read: 1 });
    if (f.panel || f.pro) x.f = x.f || 1;
  };
  for (const { name, facts = {} } of reads) {
    if (name) {
      const same = out.find((x) => x.n.toLowerCase() === name.n.toLowerCase());
      const x = same || { ...name };
      if (!same) out.push(x);
      if (x.f || facts.panel) fill(x, facts);
      if (x.f) (fill(x, loose), (loose = {}));
    } else if (facts.panel || facts.pro || facts.unit) {
      const last = out.findLast((x) => x.f);
      if (last) fill(last, facts);
      else loose = { ...loose, ...facts, ...((loose.nu || facts.nu) && { nu: { ...facts.nu, ...loose.nu } }) };
    }
  }
  if (loose.panel && !out.some((x) => x.f))
    out.push({
      n: '',
      unit: loose.unit || 'ชิ้น',
      box: 1,
      f: 1,
      ...(loose.pro && { pro: loose.pro }),
      ...(loose.nu && { nu: loose.nu }),
    });
  return out.map(({ read, ...x }) => (x.f ? { ...x, box: 1 } : x));
}
