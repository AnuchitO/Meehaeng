// อ่านประโยคที่ผู้ใช้พิมพ์ด้วยกฎล้วน ๆ ไม่ใช้ AI
import { I, isOwn } from './catalog.js';

// คำปฏิเสธ กลืนคำกริยาที่ตามมาด้วย เช่น "ลืมกิน" "ยังไม่ได้ทาน"
const NEG = '(?:ยังไม่ได้|ยังไม่|ไม่ได้|ไม่เอา|ไม่|ยกเว้น|ข้าม|เว้น|ขาด|ลืม|งด(?!ื)|อย่า|ห้าม)(?:\\s*(?:ต้อง|อยาก)?\\s*(?:กิน|ทาน|ดื่ม))?';
// ถามหรือยังไม่เกิดขึ้น ไม่ใช่การบอกว่ากินแล้ว
const ASK = /ไหม|มั้ย|หรือยัง|หรือเปล่า|รึยัง|ตอนไหน|กี่โมง|เมื่อไ|\?|(?:จะ|เดี๋ยว|กำลัง|ต้อง|ค่อย)\s*(?:ไป)?\s*(?:กิน|ทาน|ดื่ม)/;
const MEALS = [
  ['x', /ก่อนเวท|ของว่าง|มื้อว่าง/],
  ['m', /เช้า/],
  ['n', /เที่ยง|กลางวัน|บ่าย/],
  ['e', /เย็น|ค่ำ/],
];
const FEELS = [
  [1, /หมดแรง|ไม่มีแรง|ไม่ค่อยมีแรง|(?<!ไม่)(?<!ไม่ค่อย)เหนื่อย|เพลีย|ไม่ไหว/],
  [2, /เนือย|ง่วง/],
  [3, /เฉย\s*ๆ|เฉยๆ|เรื่อย\s*ๆ/],
  [5, /สดชื่น|มีแฮง|แข็งแรง/],
  [4, /มีแรง|ไม่เหนื่อย/],
];

// meds: [{ id, n }] ยาที่ผู้ใช้กรอกไว้ ใช้จับชื่อยาในประโยค
export function parse(raw, meds = []) {
  let x = raw.toLowerCase().trim();
  const yes = [],
    no = [],
    any = Object.values(I)
      .map((v) => v.re.source)
      .join('|');
  const neg = (at, end) => {
    const a = x
      .slice(end)
      .match(new RegExp('^\\s*(ยังไม่ได้กิน|ยังไม่ได้ทาน|ยังไม่กิน|ไม่ได้กิน|ไม่ได้ทาน|ไม่กิน|ลืม(?:กิน|ทาน)?|ยังไม่ได้|ยังไม่)\\s*'));
    if (a && !new RegExp('^(' + any + ')').test(x.slice(end + a[0].length))) return true;
    let r = false;
    for (const m of x.slice(0, at).matchAll(new RegExp('(' + NEG + ')|กิน|ทาน|ดื่ม|แต่', 'g'))) r = !!m[1];
    return r;
  };
  // ชื่อยาก่อน แล้วปิดทับไว้ ไม่ให้ชนกับชื่ออาหารเสริม
  const med = [],
    medNo = [];
  const names = meds
    .map(({ id, n }) => ({
      id,
      n:
        n
          .toLowerCase()
          .trim()
          .replace(/^ยา\s*/, '') || n.toLowerCase().trim(),
    }))
    .filter((m) => m.n.length > 1)
    .sort((a, b) => b.n.length - a.n.length);
  for (const { id, n } of names) {
    const at = x.indexOf(n);
    if (at < 0) continue;
    if (/^\s*(?:ใกล้)?หมด/.test(x.slice(at + n.length))) continue;
    (neg(at, at + n.length) ? medNo : med).push(id);
    x = x.slice(0, at) + '•'.repeat(n.length) + x.slice(at + n.length);
  }
  const ym = x.match(/(?:กิน|ทาน)ยา|ยา(?:แล้ว|ครบ|ทุกตัว|ทั้งหมด)/),
    medAny =
      !med.length && !medNo.length && !!ym && !neg(ym.index + ym[0].indexOf('ยา'), ym.index + ym[0].indexOf('ยา') + 2),
    medAll = medAny && /ครบ|ทุกตัว|ทั้งหมด/.test(x);
  // ชื่อที่ผู้ใช้กรอกเองมาก่อน ยาวก่อน แล้วปิดทับไว้ ไม่ให้ "วิตามินซีผง" ไปนับเป็น Bio C ด้วย
  const list = Object.entries(I).sort(
    ([a, v], [b, w]) => isOwn(b) - isOwn(a) || (isOwn(a) ? w.n.length - v.n.length : 0),
  );
  for (const [i, v] of list) {
    for (const m of x.matchAll(v.re)) {
      // "โปรตีนหมดแล้ว" คือของหมด ไม่ใช่กินแล้ว
      if (/^\s*(?:ใกล้)?หมด/.test(x.slice(m.index + m[0].length))) continue;
      (neg(m.index, m.index + m[0].length) ? no : yes).push(i);
    }
    if (isOwn(i)) x = x.replace(v.re, (t) => '•'.repeat(t.length));
  }
  const slot = /เช้า/.test(x)
    ? 'm'
    : /(?:ช่วง|ตอน|มื้อ|ชุด)สาย|สาย\s*ๆ/.test(x)
      ? 'l'
      : /เที่ยง|กลางวัน|บ่าย/.test(x)
        ? 'n'
        : /เย็น|ค่ำ|ก่อนนอน|หลังเวท/.test(x)
          ? 'e'
          : null;
  const am = x.match(/ครบ|(?:กิน|ทาน)หมดแล้ว|ทุกอย่าง|ทุกตัว|ทั้งชุด/);
  const all =
    !!am &&
    !medAll &&
    !/ยา\S*\s*ครบ/.test(x) &&
    !/ไม่(ได้)?(กิน|ทาน)?ครบ/.test(x) &&
    !neg(am.index, am.index + am[0].length);
  const cm = x.match(/กาแฟ|coffee|(?:ดื่ม|กิน)ชา/),
    cof = !!cm && !neg(cm.index + (cm[0].endsWith('ชา') ? cm[0].length - 2 : 0), cm.index + cm[0].length);
  const lm =
    /เวท|ออกกำลัง|ยิม/.test(x) && !/หลังเวท/.test(x)
      ? /(ไม่|ไม่ได้|งด)\s*(เล่น)?(เวท|ออกกำลัง|ไปยิม)/.test(x)
        ? false
        : true
      : null;
  // มื้ออาหาร: ต้องพูดถึงข้าวหรือมื้อ หรือบอกว่าอิ่มแค่ไหน
  const size = /ไม่ค่อยอิ่ม|ไม่อิ่ม|ยังหิว|กินน้อย|กินนิดเดียว/.test(x)
      ? 1
      : /(?<!ไม่)จุก|แน่นท้อง|อิ่มมาก|อิ่มเกิน/.test(x)
        ? 3
        : /พอดี|อิ่ม|ไม่จุก/.test(x)
          ? 2
          : 0,
    food = x.match(/ข้าว|มื้อ|อาหาร(?!เสริม)/),
    ate = (food && /แล้ว|เสร็จ/.test(x) && !am) || size;
  const meal =
    ate && !(food && neg(food.index, food.index + food[0].length))
      ? { k: MEALS.find(([, re]) => re.test(x))?.[0] || null, size: size || 2, guess: !size }
      : null;
  const feel = FEELS.find(([, re]) => re.test(x))?.[0] || 0;
  return {
    yes: [...new Set(yes)],
    no: [...new Set(no)],
    slot,
    all,
    cof,
    lift: lm,
    med,
    medNo,
    medAny,
    medAll,
    bed: /ก่อนนอน/.test(x),
    meal,
    feel,
    yesterday: /เมื่อวาน/.test(x),
    ask: ASK.test(x),
    undo: /^(ยกเลิก|ย้อนกลับ|undo)/.test(x),
  };
}
