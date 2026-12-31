// คิดว่าจะเตือนเมื่อไรและด้วยข้อความอะไร ทำในเครื่องทั้งหมด
// หลัก: ไม่เตือนสิ่งที่จดแล้ว ไม่เตือนซ้ำ และเงียบไปเองถ้าไม่ได้เปิดแอป
export const MODES = { few: 'น้อย ๆ', each: 'ทุกมื้อ', med: 'เฉพาะยา' };
const EVENING = 20,
  LATEST = 22,
  SUP_DAYS = 3,
  MAX = 50;

const at = (date, h) => {
  const m = Math.round(h * 60);
  return new Date(`${date}T00:00`).setHours(0, m, 0, 0);
};

// days: เรียงจากวันนี้ไปข้างหน้า [{ date: 'YYYY-MM-DD', off, items: [{ kind: 'med' | 'sup', t: ชั่วโมง, slot, n: จำนวนที่ยังไม่จด }] }]
export function remind(days, mode, now) {
  const out = [];
  days.forEach(({ date, off, items }, ahead) => {
    // ยา: ตามเวลาที่ตั้ง ถ้าใกล้กันไม่เกิน 30 นาทีรวมเป็นครั้งเดียว
    let last = null;
    for (const x of items.filter((x) => x.kind === 'med' && x.n).sort((a, b) => a.t - b.t)) {
      if (last && x.t - last.h <= 0.5) last.n += x.n;
      else out.push((last = { kind: 'med', h: x.t, t: at(date, x.t), n: x.n }));
    }
    const sup = off || ahead >= SUP_DAYS || mode === 'med' ? [] : items.filter((x) => x.kind === 'sup' && x.n);
    if (!sup.length) return;
    if (mode === 'each')
      for (const x of sup) out.push({ kind: 'sup', t: at(date, Math.min(LATEST, x.t + 0.5)), n: x.n });
    else {
      const h = Math.min(LATEST, Math.max(EVENING, ...items.filter((x) => x.kind === 'sup').map((x) => x.t + 0.5)));
      out.push({ kind: 'sup', t: at(date, h), n: sup.reduce((a, x) => a + x.n, 0) });
    }
  });
  return out
    .filter((x) => x.t > now + 6e4)
    .sort((a, b) => a.t - b.t)
    .slice(0, MAX)
    .map(({ kind, t, n }) => ({
      kind,
      t,
      // ไม่ใส่ชื่อยา เพราะขึ้นบนหน้าจอล็อก
      title: kind === 'med' ? 'ถึงเวลากินยา' : 'อาหารเสริมวันนี้',
      body: kind === 'med' ? `${n} อย่าง แตะเพื่อดูและจด` : `ยังไม่ได้จด ${n} อย่าง`,
    }));
}
