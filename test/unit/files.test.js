// ความพร้อมของไฟล์ก่อนขึ้นเว็บ: ลืมใส่ไฟล์ใหม่ลงแคช แอปจะเปิดออฟไลน์ไม่ได้
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const at = (p) => new URL(`../../${p}`, import.meta.url),
  read = (p) => readFileSync(at(p), 'utf8'),
  js = readdirSync(at('js')).filter((f) => f.endsWith('.js'));

test('ไฟล์ js ทุกไฟล์อยู่ในแคชออฟไลน์ และทุกชื่อในแคชมีไฟล์จริง', () => {
  const shell = [
    ...read('sw.js')
      .match(/SHELL = \[([\s\S]*?)\]/)[1]
      .matchAll(/'([^']+)'/g),
  ].map((m) => m[1]);
  for (const f of js) assert.ok(shell.includes(`js/${f}`), `sw.js ขาด js/${f}`);
  for (const f of shell) if (f !== './') assert.ok(existsSync(at(f)), `ไม่มีไฟล์ ${f}`);
});
test('ไฟล์ที่ import มีจริง', () => {
  for (const f of js)
    for (const [, p] of read(`js/${f}`).matchAll(/(?:from|import\()\s*'(\.[^']+)'/g))
      assert.ok(existsSync(new URL(p, at(`js/${f}`))), `${f} -> ${p}`);
});
test('ทุก id ที่โค้ดอ้างตรง ๆ มีในหน้าเว็บหรือถูกสร้างในโค้ด', () => {
  const app = read('js/app.js'),
    html = read('index.html'),
    ids = new Set([...app.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]));
  for (const id of ids)
    assert.ok(html.includes(`id="${id}"`) || app.includes(`id="${id}"`) || app.includes(`'${id}'`), id);
});
test('ไม่มี id ซ้ำในหน้าเว็บ', () => {
  const ids = [...read('index.html').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(
    ids.filter((x, i) => ids.indexOf(x) !== i),
    [],
  );
});
test('เลขเวอร์ชันสองที่ตรงกัน', () => {
  assert.ok(read('js/version.js').includes(JSON.parse(read('package.json')).version));
});
