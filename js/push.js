// ลงทะเบียนรับแจ้งเตือนของเครื่องนี้ และส่งเฉพาะเวลาขึ้นเซิร์ฟเวอร์
// ข้อความเก็บใน Cache ของเครื่อง ให้ service worker หยิบมาแสดงเมื่อถึงเวลา
const KEY = 'imm1-push',
  URL_ = '/api/push';
export const PLAN = 'plan-v1';
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

let m = null;
try {
  m = JSON.parse(localStorage.getItem(KEY));
} catch {}
const keep = (v) => {
  m = v;
  try {
    if (v) localStorage.setItem(KEY, JSON.stringify(v));
    else localStorage.removeItem(KEY);
  } catch {}
};
const call = async (method, body, token = m?.token) => {
  const res = await fetch(URL_, {
    method,
    cache: 'no-store',
    // ปิดแอปทันทีหลังแตะ คำขอก็ยังไปถึง
    keepalive: method !== 'GET',
    headers: token ? { 'x-vault-token': token, 'content-type': 'application/json' } : {},
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`push ${res.status}`);
  return res.json();
};
const writePlan = async (plan) => (await caches.open(PLAN)).put('/plan', Response.json(plan));

let key;
export const push = {
  get mode() {
    return m?.mode || '';
  },
  // กุญแจต้องพร้อมก่อนผู้ใช้แตะ เพราะ iPhone ต้องขออนุญาตทันทีที่แตะ
  async ready() {
    if (!key) key = (await call('GET', undefined, '').catch(() => ({}))).key || null;
    return !!key;
  },
  async turnOn(mode) {
    const answer = await Notification.requestPermission();
    if (answer !== 'granted') return answer;
    const reg = await navigator.serviceWorker.ready;
    const old = await reg.pushManager.getSubscription();
    // ปลายทางเก่าที่เราไม่มีรหัสแล้วต้องยกเลิก ไม่อย่างนั้นจะเตือนซ้ำสองครั้ง
    if (old && !m) await old.unsubscribe();
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
    keep({
      token: m?.token || hex(crypto.getRandomValues(new Uint8Array(32))),
      endpoint: sub.endpoint,
      mode,
      sent: '',
    });
    return 'granted';
  },
  setMode(mode) {
    keep({ ...m, mode });
  },
  // ส่งใหม่เฉพาะเมื่อเวลาเปลี่ยน
  async send(plan) {
    if (!m) return;
    const who = m.token,
      times = [...new Set(plan.map((x) => x.t))],
      sent = times.join();
    await writePlan(plan);
    if (m?.token !== who || m.sent === sent) return;
    await call('PUT', { endpoint: m.endpoint, times });
    if (m?.token === who) keep({ ...m, sent });
  },
  // เบราว์เซอร์อาจเปลี่ยนปลายทางเอง หรือผู้ใช้ปิดสิทธิ์ในเครื่อง
  async check() {
    if (!m || !canPush()) return;
    if (Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ||
      ((await push.ready()) &&
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) })));
    if (sub && m && sub.endpoint !== m.endpoint) keep({ ...m, endpoint: sub.endpoint, sent: '' });
  },
  async turnOff() {
    const token = m?.token;
    keep(null);
    await caches.delete(PLAN);
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    await sub?.unsubscribe();
    // ถ้าลบไม่สำเร็จ ปลายทางที่ยกเลิกแล้วจะถูกลบเองตอนส่งครั้งถัดไป
    if (token) await call('DELETE', undefined, token).catch(() => {});
  },
};
