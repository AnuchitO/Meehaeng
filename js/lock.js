// ล็อกแอปด้วย passkey และเป็นทางเดียวที่แอปใช้อ่านเขียนข้อมูลส่วนตัวในเครื่อง
//   ไม่ล็อก: เก็บใน localStorage ตามปกติ
//   ล็อก:    ข้อมูลและรหัส sync เข้ารหัสรวมเป็นก้อนเดียว ตัวที่ถอดแล้วอยู่ในหน่วยความจำเท่านั้น
// กุญแจข้อมูลสุ่มขึ้นใหม่ แล้วห่อไว้สองชั้นแยกกัน เปิดได้ด้วย passkey หรือด้วยรหัส sync (ตอน passkey หาย)
const SECRET = ['imm1', 'imm1-sync', 'imm1-kept'];
const META = 'imm1-lock',
  DATA = 'imm1-data';
export const IDLE = 5 * 60e3;
const enc = new TextEncoder();

const b64 = (b) => {
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
};
const un64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const random = (n) => crypto.getRandomValues(new Uint8Array(n));

const aes = (raw, extractable = false) =>
  crypto.subtle.importKey('raw', raw, 'AES-GCM', extractable, ['encrypt', 'decrypt']);
// info แยกหน้าที่ของกุญแจ กุญแจจาก passkey กับจากรหัส sync จึงใช้แทนกันไม่ได้
async function derive(secret, info) {
  const root = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('meehaeng/lock/v1'), info: enc.encode(info) },
    root,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function box(key, bytes, what) {
  const iv = random(12);
  const body = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(what) }, key, bytes),
  );
  const all = new Uint8Array(12 + body.length);
  all.set(iv);
  all.set(body, 12);
  return b64(all);
}
export async function unbox(key, text, what) {
  const all = un64(text);
  return new Uint8Array(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: all.subarray(0, 12), additionalData: enc.encode(what) },
      key,
      all.subarray(12),
    ),
  );
}
export const passKey = (prf) => derive(prf, 'passkey');
export const codeKey = (code) => derive(enc.encode(code), 'code');

const disk = globalThis.localStorage;
const readMeta = () => {
  try {
    return JSON.parse(disk.getItem(META));
  } catch {
    return null;
  }
};
let meta = disk ? readMeta() : null,
  raw = null, // กุญแจข้อมูล มีเฉพาะตอนปลดล็อกแล้ว
  key = null,
  mem = {},
  byCode = false,
  lastCode = '';

const codeOf = (text) => {
  try {
    return JSON.parse(text)?.code || '';
  } catch {
    return '';
  }
};

// เขียนทีละครั้งตามลำดับ ถ้าแตะรัว ๆ จะเขียนเฉพาะชุดล่าสุด
let dirty = false,
  writing = null;
function write() {
  dirty = true;
  writing ??= (async () => {
    while (dirty) {
      dirty = false;
      const text = await box(key, enc.encode(JSON.stringify(mem)), 'data');
      if (meta) disk.setItem(DATA, text);
    }
  })()
    .catch(() => {})
    .finally(() => (writing = null));
  return writing;
}
// เปลี่ยนรหัส sync แล้ว รหัสใหม่ต้องเปิดล็อกได้แทนรหัสเก่า
async function recode(code) {
  lastCode = code;
  const sealed = await box(await codeKey(code), raw, 'key');
  if (!meta || lastCode !== code) return;
  meta = { ...meta, code: sealed };
  disk.setItem(META, JSON.stringify(meta));
}

const heard = new Set();
export const store = {
  getItem: (k) => (meta && SECRET.includes(k) ? (mem[k] ?? null) : disk.getItem(k)),
  setItem(k, v) {
    if (!meta || !SECRET.includes(k)) return disk.setItem(k, v);
    mem[k] = v;
    write();
    if (k === 'imm1-sync') {
      const code = codeOf(v);
      if (code && code !== lastCode) recode(code).catch(() => {});
    }
  },
  removeItem(k) {
    if (!meta || !SECRET.includes(k)) return disk.removeItem(k);
    delete mem[k];
    write();
  },
  // หน้าต่างอื่นในเครื่องเดียวกันเขียนข้อมูล
  onChange: (fn) => heard.add(fn),
};

const load = async () => JSON.parse(new TextDecoder().decode(await unbox(key, disk.getItem(DATA), 'data')));
async function openWith(bytes) {
  raw = bytes;
  key = await aes(bytes);
  mem = await load();
  lastCode = codeOf(mem['imm1-sync']);
  // เผื่อมีตัวที่ยังไม่เข้ารหัสหลงเหลือ
  for (const k of SECRET) disk.removeItem(k);
}

const ask = async (m) => {
  const cred = await navigator.credentials.get({
    publicKey: {
      challenge: random(32),
      rpId: location.hostname,
      allowCredentials: [{ type: 'public-key', id: un64(m.cred) }],
      userVerification: 'required',
      timeout: 12e4,
      extensions: { prf: { eval: { first: un64(m.salt) } } },
    },
  });
  const out = cred.getClientExtensionResults().prf?.results?.first;
  if (!out) throw new Error('noprf');
  return new Uint8Array(out);
};

let fresh = null;
export const lock = {
  get on() {
    return !!meta;
  },
  get open() {
    return !meta || !!key;
  },
  async can() {
    if (!globalThis.PublicKeyCredential || !isSecureContext) return false;
    const c = await PublicKeyCredential.getClientCapabilities?.().catch(() => null);
    return c?.['extension:prf'] !== false;
  },
  // ขั้นแรก: สร้าง passkey ยังไม่แตะข้อมูล
  async create(name) {
    const salt = random(32);
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: random(32),
        rp: { name: 'Meehaeng', id: location.hostname },
        // id สุ่มใหม่ทุกครั้ง ถ้าใช้ซ้ำ passkey ของอีกเครื่องที่ sync กันอยู่จะถูกแทนที่
        user: { id: random(16), name, displayName: name },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        timeout: 12e4,
        extensions: { prf: { eval: { first: salt } } },
      },
    });
    const prf = cred.getClientExtensionResults().prf;
    if (!prf?.enabled && !prf?.results) throw new Error('noprf');
    fresh = { cred: b64(new Uint8Array(cred.rawId)), salt: b64(salt), first: prf.results?.first };
  },
  // ขั้นสอง: ต้องใช้ passkey เปิดได้ค่าเดิมจริง จึงเข้ารหัสแล้วลบตัวที่ไม่เข้ารหัส
  async enable() {
    const code = codeOf(disk.getItem('imm1-sync'));
    if (!fresh || !code) throw new Error('not ready');
    const prf = await ask(fresh);
    if (fresh.first && b64(new Uint8Array(fresh.first)) !== b64(prf)) throw new Error('noprf');
    const bytes = random(32),
      next = {
        v: 1,
        cred: fresh.cred,
        salt: fresh.salt,
        pass: await box(await passKey(prf), bytes, 'key'),
        code: await box(await codeKey(code), bytes, 'key'),
      },
      k = await aes(bytes);
    // จากตรงนี้ถึงลบตัวเก่า ถ้าข้อมูลเปลี่ยนระหว่างทางให้ทำใหม่ จะได้ไม่มีอะไรหาย
    for (let i = 0; i < 5; i++) {
      const now = Object.fromEntries(SECRET.map((x) => [x, disk.getItem(x)]).filter(([, v]) => v != null));
      const text = await box(k, enc.encode(JSON.stringify(now)), 'data');
      const back = JSON.parse(new TextDecoder().decode(await unbox(k, text, 'data')));
      if (SECRET.some((x) => (back[x] ?? null) !== disk.getItem(x))) continue;
      disk.setItem(DATA, text);
      disk.setItem(META, JSON.stringify(next));
      meta = next;
      raw = bytes;
      key = k;
      mem = now;
      lastCode = code;
      fresh = null;
      for (const x of SECRET) disk.removeItem(x);
      return;
    }
    throw new Error('busy');
  },
  async unlock() {
    const m = readMeta();
    await openWith(await unbox(await passKey(await ask(m)), m.pass, 'key'));
  },
  async unlockWithCode(code) {
    await openWith(await unbox(await codeKey(code), readMeta().code, 'key'));
    byCode = true;
  },
  // ปิดการล็อก ต้องยืนยันตัวอีกครั้ง ยกเว้นเพิ่งเปิดด้วยรหัส sync เพราะ passkey หาย
  async disable() {
    if (!byCode) await unbox(await passKey(await ask(meta)), meta.pass, 'key');
    while (writing) await writing;
    for (const [k, v] of Object.entries(mem)) disk.setItem(k, v);
    meta = raw = key = null;
    mem = {};
    disk.removeItem(META);
    disk.removeItem(DATA);
  },
  async now() {
    document.body.classList.add('veil');
    while (writing) await writing;
    location.reload();
  },
  // ไม่ได้ใช้ 5 นาที หรือสลับไปแอปอื่นเกิน 5 นาที ล็อกเอง
  watch() {
    let last = Date.now();
    const late = () => meta && Date.now() - last > IDLE && lock.now();
    for (const e of ['pointerdown', 'keydown', 'scroll'])
      addEventListener(e, () => late() || (last = Date.now()), { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) late();
    });
    setInterval(late, 1e4);
  },
};

globalThis.addEventListener?.('storage', async (e) => {
  // อีกหน้าต่างเปิดหรือปิดการล็อก หน้านี้ต้องเริ่มใหม่ จะได้ไม่เขียนข้อมูลแบบเดิมทับ
  if (e.key === META && !e.oldValue !== !e.newValue) return location.reload();
  if (e.key === META && meta) meta = readMeta() || meta;
  if (e.key === DATA && key && e.newValue) {
    try {
      const next = await load(),
        old = mem;
      mem = next;
      lastCode = codeOf(mem['imm1-sync']) || lastCode;
      for (const k of SECRET) if (next[k] !== old[k]) for (const fn of heard) fn(k, next[k] ?? null);
    } catch {}
  }
  if (!meta && SECRET.includes(e.key)) for (const fn of heard) fn(e.key, e.newValue);
});
