// อ่านตัวอักษรจากรูปในเครื่องด้วย Tesseract (WebAssembly) ไม่มีการส่งรูปออกไปที่อื่น
const BASE = new URL('../vendor/tesseract/', import.meta.url).href;
const MAX = 1600;
const ready = {};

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

async function boot(lang, report) {
  let booting = true;
  const onProgress = (p) => booting && report(p);
  onProgress(0);
  const { default: T } = await import(`${BASE}tesseract.esm.min.js`);
  // โหลดไฟล์ภาษาไว้ก่อนเพื่อแสดงความคืบหน้า แล้วตัวอ่านจะหยิบจากแคชของเบราว์เซอร์
  await download(`${BASE}${lang}.traineddata`, (p) => onProgress(p * 0.7));
  // ถ้าตัวอ่านพัง createWorker อาจไม่ตอบกลับเลย จึงต้องรับ error เองและจำกัดเวลา
  let fail;
  const broken = new Promise((_, reject) => {
    fail = reject;
  });
  const timer = setTimeout(() => fail(new Error('เปิดตัวอ่านฉลากนานเกินไป')), 60000);
  try {
    const worker = await Promise.race([
      broken,
      T.createWorker(lang, 1, {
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

export function loadReader(onProgress = () => {}, lang = 'eng') {
  ready[lang] ??= boot(lang, onProgress).catch((e) => {
    delete ready[lang];
    throw e;
  });
  return ready[lang];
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

const linesOf = (data) => (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));

// ตัวหนังสือไทยบนฉลากมักบีบแคบ ยืดให้กว้างขึ้นแล้วอ่านออกมากกว่าเดิมมาก คืนทีละบรรทัดจากบนลงล่าง
export async function readThai(canvas, wide = 2) {
  const worker = await loadReader(undefined, 'tha');
  const out = document.createElement('canvas');
  out.width = Math.round(canvas.width * wide);
  out.height = canvas.height;
  const x = out.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(canvas, 0, 0, out.width, out.height);
  const { data } = await worker.recognize(out, {}, { text: true, blocks: true });
  return linesOf(data).map((l) => ({ text: l.text.trim(), h: l.bbox.y1 - l.bbox.y0, c: l.confidence }));
}

// ตัวอ่านไทยใช้เป็นครั้งคราว ปิดเมื่ออ่านเสร็จ มือถือจะได้ไม่ต้องเปิดตัวอ่านค้างไว้สองตัว
export async function closeThai() {
  const w = ready.tha;
  delete ready.tha;
  await (await w?.catch(() => null))?.terminate();
}

// โลโก้ตัวพิมพ์ใหญ่มักถูกตัดเป็นสองท่อน เช่น SE ALECT ถ้าช่องไฟแคบให้ต่อกลับเป็นคำเดียว
const joined = (words) => {
  const out = [];
  for (const w of words) {
    const p = out.at(-1),
      caps = (x) => /^[A-Z]+$/.test(x.text),
      gap = p && w.bbox.x0 - p.bbox.x1;
    if (p && caps(p) && caps(w) && gap < (w.bbox.y1 - w.bbox.y0) * 0.22)
      out[out.length - 1] = {
        text: p.text + w.text,
        confidence: Math.max(p.confidence, w.confidence),
        bbox: {
          x0: p.bbox.x0,
          x1: w.bbox.x1,
          y0: Math.min(p.bbox.y0, w.bbox.y0),
          y1: Math.max(p.bbox.y1, w.bbox.y1),
        },
      };
    else out.push(w);
  }
  return out;
};

export async function readWords(canvas, pass = 'plain') {
  const worker = await loadReader();
  const { data } = await worker.recognize(prepare(canvas, pass), {}, { text: true, blocks: true });
  return linesOf(data)
    .flatMap((l) => joined(l.words))
    .filter((w) => w.confidence >= 30)
    .map((w) => ({ text: w.text, h: w.bbox.y1 - w.bbox.y0, c: w.confidence }));
}
