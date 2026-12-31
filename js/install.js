// ดูว่าเปิดจากที่ไหน เพื่อบอกวิธีติดตั้งให้ถูก
const IN_APP = /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|TikTok|musical_ly|BytedanceWebview|; wv\)/i;

// คืน installed | ios | ios-other | ios-inapp | android | android-inapp | desktop
export function platformOf(ua, { standalone = false, touch = 0 } = {}) {
  if (standalone) return 'installed';
  // iPad รุ่นใหม่บอกตัวเองว่าเป็น Mac แต่มีจอสัมผัส
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1);
  if (ios) return IN_APP.test(ua) ? 'ios-inapp' : /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua) ? 'ios-other' : 'ios';
  if (/Android/.test(ua)) return IN_APP.test(ua) ? 'android-inapp' : 'android';
  return 'desktop';
}
