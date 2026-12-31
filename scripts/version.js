// รันตอน deploy บน Vercel: บันทึกเลขเวอร์ชัน (จาก package.json) เวลาที่ deploy และรหัส commit
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
const commit = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.APP_COMMIT || '').slice(0, 7);
if (!/^[\w.-]+$/.test(version) || !/^[0-9a-f]*$/.test(commit)) throw new Error('เลขเวอร์ชันหรือ commit ไม่ถูกต้อง');
const app = { version, deployed: new Date().toISOString(), commit };
await writeFile(new URL('js/version.js', root), `export const APP = ${JSON.stringify(app)};\n`);
console.log('version', app);
