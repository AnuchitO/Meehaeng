// ปัดซ้ายขวาเพื่อเปลี่ยนแท็บย่อย จะได้ไม่ต้องเอื้อมไปแตะด้านบน
const EDGE = 20, // ขอบจอเป็นของท่าย้อนกลับของเครื่อง
  FAR = 50,
  SLOW = 700;
// 1 = แท็บถัดไป (ปัดซ้าย) -1 = ก่อนหน้า 0 = ไม่ใช่การปัด
export const swipeOf = (a, b, width) => {
  const x = b.x - a.x,
    y = b.y - a.y;
  if (a.x < EDGE || a.x > width - EDGE || b.t - a.t > SLOW) return 0;
  if (Math.abs(x) < FAR || Math.abs(x) < Math.abs(y) * 1.8) return 0;
  return x < 0 ? 1 : -1;
};
// ของที่เลื่อนแนวนอนเองได้ต้องเลื่อนตามปกติ
const slides = (e, top) => {
  for (; e && e !== top; e = e.parentElement)
    if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true;
  return false;
};
// bar() คืนแถบแท็บของหน้าที่เปิดอยู่ หรือ null
export function onSwipe(bar, done) {
  let from = null;
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const move = (el, x, fade) => {
    if (calm.matches) return;
    while (el && !el.nextElementSibling) el = el.parentElement;
    if (!el) return;
    for (let n = el.nextElementSibling; n; n = n.nextElementSibling)
      n.animate?.(
        [
          { transform: `translateX(${x}px)`, opacity: fade },
          { transform: 'none', opacity: 1 },
        ],
        {
          duration: 200,
          easing: 'ease-out',
        },
      );
  };
  document.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0],
        el = bar(),
        page = el?.closest('section');
      from = null;
      if (e.touches.length > 1 || !el?.offsetParent || !page.contains(e.target)) return;
      if (e.target.closest('input,textarea,select') || document.activeElement?.matches('input,textarea')) return;
      if (slides(e.target, page)) return;
      from = { x: t.clientX, y: t.clientY, t: e.timeStamp, el };
    },
    { passive: true },
  );
  // รู้ว่าเป็นแนวนอนแล้วต้องกันไว้ ไม่อย่างนั้นเครื่องถือว่ากำลังไถลหน้าจอ แล้วการแตะครั้งถัดไปจะหาย
  document.addEventListener(
    'touchmove',
    (e) => {
      if (!from) return;
      if (e.touches.length > 1) return void (from = null);
      const x = Math.abs(e.touches[0].clientX - from.x),
        y = Math.abs(e.touches[0].clientY - from.y);
      if (!from.side && x + y > 8) {
        if (x < y * 1.3) return void (from = null);
        from.side = true;
      }
      if (from.side && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener('touchcancel', () => (from = null), { passive: true });
  document.addEventListener(
    'touchend',
    (e) => {
      const a = from,
        t = e.changedTouches[0];
      from = null;
      if (!a || e.touches.length || !a.el.isConnected) return;
      const way = swipeOf(a, { x: t.clientX, y: t.clientY, t: e.timeStamp }, innerWidth);
      if (!way) return;
      // ปัดผ่านปุ่ม ต้องไม่กลายเป็นการกดปุ่มนั้น
      if (e.cancelable) e.preventDefault();
      const tabs = [...a.el.querySelectorAll('button')],
        to = tabs[tabs.findIndex((b) => b.getAttribute('aria-pressed') === 'true') + way];
      // สุดแถบแล้ว ขยับให้รู้ว่าไม่มีต่อ
      if (!to) return move(a.el, -way * 14, 1);
      to.click();
      done?.(a.el);
      move(a.el, way * 48, 0.3);
    },
    { passive: false },
  );
}
