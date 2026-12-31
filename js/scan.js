// อ่านตัวอักษรจากรูปในเครื่องด้วย Tesseract (WebAssembly) ไม่มีการส่งรูปออกไปที่อื่น
const BASE = new URL('../vendor/tesseract/', import.meta.url).href;
const MAX = 1600;
let ready = null;

export const canScanLive = () => !!navigator.mediaDevices?.getUserMedia;

async function download(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`โหลด ${url} ไม่ได้ (${res.status})`);
  const size = +res.headers.get('content-length') || 0;
  if (!res.body || !size) return new Uint8Array(await res.arrayBuffer());
  const parts = [];
  let got = 0;
  for (const reader = res.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    onProgress(Math.min(1, got / size));
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

async function boot(report) {
  let booting = true;
  const onProgress = (p) => booting && report(p);
  onProgress(0);
  const { default: T } = await import(`${BASE}tesseract.esm.min.js`);
  // โหลดไฟล์ภาษาไว้ก่อนเพื่อแสดงความคืบหน้า แล้วตัวอ่านจะหยิบจากแคชของเบราว์เซอร์
  await download(`${BASE}eng.traineddata`, (p) => onProgress(p * 0.7));
  // ถ้าตัวอ่านพัง createWorker อาจไม่ตอบกลับเลย จึงต้องรับ error เองและจำกัดเวลา
  let fail;
  const broken = new Promise((_, reject) => {
    fail = reject;
  });
  const timer = setTimeout(() => fail(new Error('เปิดตัวอ่านฉลากนานเกินไป')), 60000);
  try {
    const worker = await Promise.race([
      broken,
      T.createWorker('eng', 1, {
        workerPath: `${BASE}worker.min.js`,
        corePath: `${BASE}tesseract-core-simd-lstm.wasm.js`,
        langPath: BASE.replace(/\/$/, ''),
        gzip: false,
        workerBlobURL: false,
        cacheMethod: 'none',
        logger: (m) => onProgress(0.7 + 0.3 * (m.progress || 0)),
        errorHandler: (e) => fail(e),
      }),
    ]);
    // 11 = หาข้อความกระจายทั่วรูป เหมาะกับฉลากขวด
    await worker.setParameters({ tessedit_pageseg_mode: '11' });
    return worker;
  } finally {
    clearTimeout(timer);
    booting = false;
  }
}

export function loadReader(onProgress = () => {}) {
  ready ??= boot(onProgress).catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

export async function imageOf(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return toCanvas(img, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const frame = (video) => toCanvas(video, video.videoWidth, video.videoHeight);

function toCanvas(src, w, h) {
  const k = Math.min(1, MAX / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, c.width, c.height);
  return c;
}

// แต่ละวิธีเหมาะกับฉลากคนละแบบ: ปกติ, พื้นเข้มตัวขาว, ตัวหนังสือใหญ่มาก (ย่อรูป)
export const PASSES = ['plain', 'invert', 'small'];

function prepare(c, pass) {
  if (pass === 'plain') return c;
  const k = pass === 'small' ? 0.4 : 1;
  const out = document.createElement('canvas');
  out.width = Math.round(c.width * k);
  out.height = Math.round(c.height * k);
  const x = out.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(c, 0, 0, out.width, out.height);
  if (pass === 'invert') {
    x.globalCompositeOperation = 'difference';
    x.fillStyle = '#fff';
    x.fillRect(0, 0, out.width, out.height);
  }
  return out;
}

export async function readWords(canvas, pass = 'plain') {
  const worker = await loadReader();
  const { data } = await worker.recognize(prepare(canvas, pass), {}, { text: true, blocks: true });
  const words = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
  return words.filter((w) => w.confidence >= 30).map((w) => ({ text: w.text, h: w.bbox.y1 - w.bbox.y0 }));
}
