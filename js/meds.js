// ยาประจำตัว: เวลา ลำดับ และการเว้นช่วงกับอาหารเสริม
// แอปทำตามที่ผู้ใช้กรอกจากฉลากยาเท่านั้น ไม่เดาขนาดยาหรือระยะเว้นเอง
export const MEAL = { m: 9.5, l: 11, n: 13.5, e: 19, z: 22 };
export const WHEN = { m: 'เช้า', n: 'กลางวัน', e: 'เย็น', z: 'ก่อนนอน' };
export const FOOD = { b: 'ก่อนอาหาร 30 นาที', w: 'พร้อมอาหาร', a: 'หลังอาหาร' };
const SHIFT = { b: -0.5, w: 0, a: 0.5 };
export const GAPS = [0, 2, 4, 6];
const LATEST = 22.5;

export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const hhmm = (t) => {
  const m = Math.round(t * 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
export const tabOf = (slot) => (slot === 'z' ? 'e' : slot);
export const timeOf = (med, slot) => MEAL[slot] + (slot === 'z' ? 0 : SHIFT[med.r] || 0);
export const activeOn = (med, date) => med.s <= date && (!med.e || date <= med.e);

const sorted = (meds) => Object.entries(meds || {}).sort(([a, x], [b, y]) => x.o - y.o || (a < b ? -1 : 1));

// รายการยาของวันนั้น เช่น ['rabc123:m', 'rabc123:e']
export const dosesOn = (meds, date) =>
  sorted(meds).flatMap(([id, med]) => (activeOn(med, date) ? med.w.map((slot) => `${id}:${slot}`) : []));

// ลำดับทั้งวัน: เรียงตามเวลา ถ้าเวลาเดียวกันให้ยามาก่อนอาหารเสริม แล้วตามลำดับที่ผู้ใช้จัด
// supplements = ช่วงที่มีอาหารเสริม เช่น ['m', 'n', 'e']
export function planDay(meds, date, supplements) {
  const doses = sorted(meds).flatMap(([id, med], rank) =>
    activeOn(med, date)
      ? med.w.map((slot) => ({
          kind: 'med',
          key: `${id}:${slot}`,
          id,
          med,
          slot,
          tab: tabOf(slot),
          t: timeOf(med, slot),
          rank,
        }))
      : [],
  );
  const strict = doses.filter((d) => d.med.g > 0);
  const packs = supplements.map((slot) => {
    let t = MEAL[slot];
    // เลื่อนออกไปจนห่างจากยาทุกมื้อพอ
    for (let i = 0; i <= strict.length; i++) {
      const hit = strict.find((d) => Math.abs(t - d.t) < d.med.g);
      if (!hit) break;
      t = hit.t + hit.med.g;
    }
    const clash = t > LATEST || strict.some((d) => Math.abs(t - d.t) < d.med.g);
    return {
      kind: 'sup',
      key: slot,
      slot,
      tab: slot,
      t: clash ? MEAL[slot] : t,
      moved: !clash && t !== MEAL[slot],
      clash,
      rank: 99,
    };
  });
  return [...doses, ...packs].sort((a, b) => a.t - b.t || a.rank - b.rank || MEAL[a.slot] - MEAL[b.slot]);
}

// เวลาที่กินอาหารเสริมได้ นับจากเวลาที่กินยาจริง คืน null ถ้ากินได้เลย
export function waitUntil(meds, taken, now) {
  let best = null;
  for (const [key, ts] of Object.entries(taken || {})) {
    const med = meds?.[key.split(':')[0]];
    const until = ts + (med?.g || 0) * 36e5;
    if (med?.g > 0 && ts > 1 && until > now && until > (best?.until || 0)) best = { until, med };
  }
  return best;
}
