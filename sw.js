// ใช้งานออฟไลน์ได้: ไฟล์แอปลองเน็ตก่อนแล้วค่อยใช้ของที่เก็บไว้ ส่วนฟอนต์ ไอคอน และตัวอ่านฉลากใช้ของที่เก็บไว้ก่อน
// เมื่ออัปเดตไฟล์ใน vendor, fonts หรือ icons ให้เปลี่ยนเลขเวอร์ชัน
const CACHE = 'meehaeng-v1';
const SHELL = [
  './',
  'css/app.css',
  'js/app.js',
  'js/catalog.js',
  'js/config.js',
  'js/crypto.js',
  'js/dish.js',
  'js/food.js',
  'js/google.js',
  'js/install.js',
  'js/intake.js',
  'js/label.js',
  'js/lock.js',
  'js/main.js',
  'js/meds.js',
  'js/parse.js',
  'js/push.js',
  'js/remind.js',
  'js/scan.js',
  'js/sop.js',
  'js/state.js',
  'js/swipe.js',
  'js/sync.js',
  'js/update.js',
  'js/version.js',
  'manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) =>
        Promise.all(ks.filter((k) => k.startsWith('meehaeng-') && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

const save = async (req, res) => {
  if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
  return res;
};

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // no-store คือการถามเว็บตรง ๆ ว่ามีเวอร์ชันใหม่ไหม ห้ามตอบจากของที่เก็บไว้
  if (e.request.cache === 'no-store') return;
  // กลับจาก Google จะมีรหัสในที่อยู่ ห้ามเก็บลงแคช
  if (/[?&](code|state)=/.test(url.search)) return;
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const fixed = /\/(vendor|fonts|icons)\//.test(url.pathname);
  e.respondWith(
    (async () => {
      const hit = await caches.match(e.request, { ignoreSearch: true });
      if (fixed && hit) return hit;
      try {
        return await save(e.request, await fetch(e.request));
      } catch (err) {
        if (hit) return hit;
        throw err;
      }
    })(),
  );
});

// แจ้งเตือนมาถึงแบบไม่มีเนื้อหา ข้อความอยู่ในเครื่อง (ดู js/push.js และ js/remind.js)
const nearest = (plan, now) => plan.filter((x) => x.t <= now + 18e4 && now - x.t < 54e5).sort((a, b) => b.t - a.t)[0];

self.addEventListener('push', (e) => {
  e.waitUntil(
    (async () => {
      let hit;
      try {
        hit = nearest(await (await (await caches.open('plan-v1')).match('/plan')).json(), Date.now());
      } catch {}
      // iPhone บังคับให้แสดงทุกครั้งที่ได้รับ จึงต้องมีข้อความสำรอง
      hit ||= { kind: 'sup', title: 'Meehaeng', body: 'แตะเพื่อดูรายการวันนี้' };
      await self.registration.showNotification(hit.title, {
        body: hit.body,
        icon: 'icons/icon-192.png',
        badge: 'icons/icon-192.png',
        lang: 'th',
        // อาหารเสริมใช้ป้ายเดียว อันใหม่แทนอันเก่า ไม่กองเต็มจอ ส่วนยาแยกตามเวลา
        tag: hit.kind === 'med' ? `med-${hit.t}` : hit.kind,
      });
    })(),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((all) => (all[0] ? all[0].focus() : self.clients.openWindow('./'))),
  );
});
