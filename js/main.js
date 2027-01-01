// จุดเริ่มของแอป: ถ้าล็อกอยู่ ต้องปลดล็อกก่อน โค้ดและข้อมูลของแอปจึงจะเริ่มทำงาน
import { readCode } from './crypto.js';
import { lock } from './lock.js';

const $ = (id) => document.getElementById(id);
const begin = async () => {
  // แอปวัดขนาดหน้าจอตอนเริ่ม จึงต้องวางหน้าก่อน หน้าล็อกยังบังอยู่ด้านบน
  document.body.classList.remove('locked');
  await import('./app.js');
  $('lk').hidden = true;
  lock.watch();
};

if (!lock.on) begin();
else {
  document.body.classList.add('locked');
  $('lk').hidden = false;
  const say = (t) => ($('lks').textContent = t);
  const attempt = async (fn, bad) => {
    $('lko').disabled = true;
    say('');
    try {
      await fn();
    } catch (e) {
      say(bad(e));
      return;
    } finally {
      $('lko').disabled = false;
    }
    await begin();
  };
  $('lko').onclick = () =>
    attempt(
      () => lock.unlock(),
      (e) =>
        e.name === 'NotAllowedError' ? 'ยังไม่ได้ปลดล็อก แตะเพื่อลองใหม่' : 'เปิดด้วย passkey ไม่ได้ ลองใหม่ หรือใช้รหัส sync แทน',
    );
  $('lkc').onclick = () => {
    $('lkf').hidden = false;
    $('lkc').hidden = true;
    $('lki').focus();
  };
  $('lkf').onsubmit = (e) => {
    e.preventDefault();
    attempt(
      async () => {
        const code = await readCode($('lki').value);
        if (!code) throw new Error('typo');
        await lock.unlockWithCode(code);
        $('lki').value = '';
      },
      (x) => (x.message === 'typo' ? 'รหัสไม่ครบหรือพิมพ์ผิด ลองตรวจอีกครั้ง' : 'รหัสนี้ไม่ตรงกับเครื่องนี้ ต้องเป็นรหัสที่ใช้ล่าสุดในเครื่องนี้'),
    );
  };
  $('lko').focus();
}
