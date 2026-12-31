// อ่านเลขเวอร์ชันล่าสุดจากเว็บ แล้วเทียบกับที่เปิดอยู่
export function readVersion(text) {
  const m = /export const APP = (\{.*\});/.exec(text);
  try {
    const v = JSON.parse(m[1]);
    return typeof v.version === 'string' && typeof v.deployed === 'string' ? v : null;
  } catch {
    return null;
  }
}

// deploy ซ้ำจาก commit เดิมไม่ถือว่าเป็นของใหม่ เครื่องพัฒนาไม่มีเวลา deploy จึงไม่เตือน
export const isNewer = (mine, web) =>
  !!(mine.deployed && web) &&
  web.deployed > mine.deployed &&
  !(mine.commit && web.commit === mine.commit && web.version === mine.version);
