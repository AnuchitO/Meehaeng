// จับคู่คำที่อ่านได้จากฉลากกับรายการที่แอปรู้จัก
// รับ words: [{ text, h }] โดย h คือความสูงตัวอักษร ใช้แยกชื่อสินค้าออกจากส่วนผสมตัวเล็ก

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

// แต่ละกฎดูคำที่ตำแหน่ง i และคำถัดไป คืนจำนวนคำที่ใช้ หรือ 0 ถ้าไม่ใช่
const RULES = {
  k: (a, b) => (like(a, 'BODYKEY') ? 1 : a === 'BODY' && b === 'KEY' ? 2 : 0),
  dx: (a, b) => (like(a, 'DOUBLEX') && a.endsWith('X') ? 1 : like(a, 'DOUBLE') && /^X/.test(b) ? 2 : 0),
  q: (a) => (like(a, 'PROBIOTIC') || like(a, 'PROBIOTICS') ? 1 : 0),
  c: (a, b) => (/^BIOC(PLUS)?$/.test(a) ? 1 : (a === 'BIO' || like(a, 'VITAMIN')) && /^C(PLUS)?$/.test(b) ? 2 : 0),
  b: (a, b) =>
    like(a, 'VITAMIN') && (isB(b) || b === 'BPLUS') ? 2 : isB(a) && b === 'PLUS' ? 2 : a === 'BPLUS' ? 1 : 0,
  o: (a) => (like(a, 'OMEGA') || like(a, 'OMEGA3') ? 1 : 0),
  z: (a) => (a === 'ZINC' ? 1 : 0),
  p: (a) => (like(a, 'PROTEIN') ? 1 : 0),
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

export function readLabel(words) {
  const w = words.map((x) => ({ t: clean(x.text), h: x.h || 1 })).filter((x) => x.t);
  const best = {};
  for (let i = 0; i < w.length; i++) {
    for (const [id, rule] of Object.entries(RULES)) {
      if (rule(w[i].t, w[i + 1]?.t || '')) best[id] = Math.max(best[id] || 0, w[i].h);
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
