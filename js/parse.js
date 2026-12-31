// อ่านประโยคที่ผู้ใช้พิมพ์ด้วยกฎล้วน ๆ ไม่ใช้ AI
import { I } from './catalog.js';

const NEG = 'ยังไม่ได้กิน|ยังไม่ได้ทาน|ยังไม่กิน|ไม่ได้กิน|ไม่ได้ทาน|ไม่ได้ดื่ม|ไม่กิน|ไม่ทาน|ไม่ดื่ม|ไม่เอา|ยกเว้น|ข้าม|เว้น|ขาด|ลืม';
export function parse(raw) {
  const x = raw.toLowerCase(),
    yes = [],
    no = [],
    any = Object.values(I)
      .map((v) => v.re.source)
      .join('|');
  const neg = (at, end) => {
    const a = x.slice(end).match(new RegExp('^\\s*(ยังไม่ได้กิน|ยังไม่ได้ทาน|ยังไม่กิน|ไม่ได้กิน|ไม่ได้ทาน|ไม่กิน)\\s*'));
    if (a && !new RegExp('^(' + any + ')').test(x.slice(end + a[0].length))) return true;
    let r = false;
    for (const m of x.slice(0, at).matchAll(new RegExp('(' + NEG + ')|กิน|ทาน|ดื่ม|แต่', 'g'))) r = !!m[1];
    return r;
  };
  for (const [i, v] of Object.entries(I))
    for (const m of x.matchAll(v.re)) (neg(m.index, m.index + m[0].length) ? no : yes).push(i);
  const slot = /เช้า/.test(x) ? 'm' : /บ่าย/.test(x) ? 'n' : /เย็น|หลังเวท/.test(x) ? 'e' : null;
  const am = x.match(/ครบ|หมดแล้ว|ทุกอย่าง|ทุกตัว|ทั้งชุด/);
  const all = !!am && !/ไม่(ได้)?(กิน|ทาน)?ครบ/.test(x) && !neg(am.index, am.index + am[0].length);
  const cm = x.match(/กาแฟ|coffee|(?:ดื่ม|กิน)ชา/),
    cof = !!cm && !neg(cm.index + (cm[0].endsWith('ชา') ? cm[0].length - 2 : 0), cm.index + cm[0].length);
  const lm =
    /เวท|ออกกำลัง|ยิม/.test(x) && !/หลังเวท/.test(x)
      ? /(ไม่|ไม่ได้|งด)\s*(เล่น)?(เวท|ออกกำลัง|ไปยิม)/.test(x)
        ? false
        : true
      : null;
  return { yes: [...new Set(yes)], no: [...new Set(no)], slot, all, cof, lift: lm };
}
