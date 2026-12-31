// เก็บรหัส sync ไว้ใน Google Drive ของผู้ใช้ ในโฟลเดอร์ที่มีแต่แอปนี้เปิดได้ ไม่เห็นไฟล์อื่น
// สิทธิ์อยู่ในหน่วยความจำเท่านั้น ปิดแอปแล้วหาย
const KEY = 'imm1-google',
  SCOPE = 'https://www.googleapis.com/auth/drive.appdata',
  NAME = 'meehaeng.json',
  API = 'https://www.googleapis.com';

const b64 = (b) =>
  btoa(String.fromCharCode(...b))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));

let id = null;
export async function googleReady() {
  if (!id) {
    try {
      id = (await (await fetch('/api/google', { cache: 'no-store' })).json()).id || null;
    } catch {}
  }
  return !!id;
}

export async function goGoogle() {
  const state = random(),
    verifier = random();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  localStorage.setItem(KEY, JSON.stringify({ state, verifier, at: Date.now() }));
  const q = new URLSearchParams({
    client_id: id,
    redirect_uri: `${location.origin}/`,
    response_type: 'code',
    scope: SCOPE,
    state,
    code_challenge: b64(hash),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  location.href = `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

export const fromGoogle = () => {
  const q = new URLSearchParams(location.search);
  return q.has('state') && (q.has('code') || q.has('error'));
};

// คืน { token } หรือ { error } ลบรหัสออกจากแถบที่อยู่ทันที และใช้ได้ครั้งเดียว
export async function finishGoogle() {
  const q = new URLSearchParams(location.search);
  history.replaceState(null, '', location.pathname);
  let was = null;
  try {
    was = JSON.parse(localStorage.getItem(KEY));
    localStorage.removeItem(KEY);
  } catch {}
  if (q.has('error')) return { error: 'cancel' };
  if (!was || was.state !== q.get('state') || Date.now() - was.at > 6e5) return { error: 'state' };
  try {
    const res = await fetch('/api/google', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: q.get('code'), verifier: was.verifier }),
    });
    const out = await res.json();
    return res.ok ? { token: out.token } : { error: out.error };
  } catch {
    return { error: 'network' };
  }
}

async function call(token, path, o = {}) {
  const res = await fetch(API + path, {
    ...o,
    cache: 'no-store',
    headers: { ...o.headers, authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`drive ${res.status}`);
  return res.json();
}

export async function readDrive(token) {
  const q = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name='${NAME}'`,
    orderBy: 'modifiedTime desc',
    fields: 'files(id)',
    pageSize: '1',
  });
  const [file] = (await call(token, `/drive/v3/files?${q}`)).files || [];
  if (!file) return null;
  const body = await call(token, `/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`);
  return {
    id: file.id,
    code: typeof body?.code === 'string' ? body.code : '',
    data: typeof body?.data === 'string' ? body.data : '',
  };
}

export async function writeDrive(token, fileId, body) {
  const json = { 'content-type': 'application/json' };
  // สร้างไฟล์เปล่าก่อน แล้วค่อยใส่เนื้อหา ใช้ทางเดียวกับการเขียนทับ
  const target =
    fileId ||
    (
      await call(token, '/drive/v3/files?fields=id', {
        method: 'POST',
        headers: json,
        body: JSON.stringify({ name: NAME, parents: ['appDataFolder'], mimeType: 'application/json' }),
      })
    ).id;
  await call(token, `/upload/drive/v3/files/${encodeURIComponent(target)}?uploadType=media&fields=id`, {
    method: 'PATCH',
    headers: json,
    body: JSON.stringify(body),
  });
}
