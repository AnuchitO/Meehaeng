// รหัส sync 128 บิต สุ่มในเครื่อง ใช้สร้างกุญแจสองดอก:
//   กุญแจเข้ารหัส (ไม่เคยออกจากเครื่อง) และ token สำหรับเปิดกล่องบนเซิร์ฟเวอร์
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const enc = new TextEncoder();
const PAD = 4096;

const toBase32 = (bytes) => {
  let bits = 0;
  let acc = 0;
  let out = '';
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += ABC[(acc >> bits) & 31];
    }
    acc &= (1 << bits) - 1;
  }
  return bits ? out + ABC[(acc << (5 - bits)) & 31] : out;
};
const fromBase32 = (text) => {
  let bits = 0;
  let acc = 0;
  const out = [];
  for (const ch of text) {
    acc = (acc << 5) | ABC.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 255);
    }
    acc &= (1 << bits) - 1;
  }
  return new Uint8Array(out);
};
const sha256 = async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', data));
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const check = async (bytes) => {
  const h = await sha256(bytes);
  return ABC[h[0] & 31] + ABC[h[1] & 31];
};

export async function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return toBase32(bytes) + (await check(bytes));
}

export const pretty = (code) => code.match(/.{1,4}/g).join('-');

// รับรหัสที่พิมพ์หรือวางมา รวมถึงลิงก์ คืน null ถ้าพิมพ์ผิด
export async function readCode(text) {
  const t = String(text)
    .trim()
    .replace(/^.*#sync=/i, '')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '');
  const code = t.replace(/O/g, '0').replace(/[IL]/g, '1');
  if (code.length !== 28 || [...code].some((c) => !ABC.includes(c))) return null;
  const bytes = fromBase32(code.slice(0, 26));
  return toBase32(bytes) + (await check(bytes)) === code ? code : null;
}

export async function openKeys(code) {
  const root = await crypto.subtle.importKey('raw', fromBase32(code.slice(0, 26)), 'HKDF', false, [
    'deriveKey',
    'deriveBits',
  ]);
  const how = (info) => ({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('meehaeng/v1'), info: enc.encode(info) });
  const key = await crypto.subtle.deriveKey(how('encrypt'), root, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  const token = hex(new Uint8Array(await crypto.subtle.deriveBits(how('access'), root, 256)));
  return { key, token };
}

// รุ่น 2 เพิ่มข้อมูลยา รุ่น 3 เพิ่มรายการกินเพิ่ม รุ่น 4 เพิ่มของกินและหน่วยใหม่ รุ่น 5 เพิ่มสารอาหารของของกิน แอปรุ่นเก่าจะเปิดไม่ได้ จึงไม่เผลอเขียนทับแล้วทำข้อมูลใหม่หาย
const AAD = [
  'meehaeng/v9',
  'meehaeng/v8',
  'meehaeng/v7',
  'meehaeng/v6',
  'meehaeng/v5',
  'meehaeng/v4',
  'meehaeng/v3',
  'meehaeng/v2',
  'meehaeng/v1',
].map((t) => enc.encode(t));

export async function seal(key, value) {
  const json = enc.encode(JSON.stringify(value));
  // เติมช่องว่างให้เต็มบล็อก ขนาดที่เซิร์ฟเวอร์เห็นจะไม่บอกว่าจดอะไรเพิ่ม
  const plain = new Uint8Array(Math.ceil(json.length / PAD) * PAD).fill(32);
  plain.set(json);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD[0] }, key, plain));
  let bin = '';
  for (const part of [iv, body])
    for (let i = 0; i < part.length; i += 8192) bin += String.fromCharCode(...part.subarray(i, i + 8192));
  return `v1.${btoa(bin)}`;
}

export async function unseal(key, text) {
  if (!text.startsWith('v1.')) throw new Error('unknown format');
  const all = Uint8Array.from(atob(text.slice(3)), (c) => c.charCodeAt(0));
  const open = (additionalData) =>
    crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12), additionalData }, key, all.subarray(12));
  let plain = null;
  for (const a of AAD) plain ??= await open(a).catch(() => null);
  if (!plain) throw new Error('cannot open');
  return JSON.parse(new TextDecoder().decode(plain));
}
