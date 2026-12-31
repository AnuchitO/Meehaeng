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
  'js/install.js',
  'js/label.js',
  'js/meds.js',
  'js/parse.js',
  'js/scan.js',
  'js/state.js',
  'js/sync.js',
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
