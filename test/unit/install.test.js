import test from 'node:test';
import assert from 'node:assert/strict';
import { platformOf } from '../../js/install.js';

const IP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const AD = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko)';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';

test('รู้ว่าเปิดจากเครื่องและเบราว์เซอร์ไหน', () => {
  for (const [ua, opt, want] of [
    [`${IP} Version/26.0 Mobile/15E148 Safari/604.1`, {}, 'ios'],
    [`${IP} Version/26.0 Mobile/15E148 Safari/604.1`, { standalone: true }, 'installed'],
    [`${IP} CriOS/143.0 Mobile/15E148 Safari/604.1`, {}, 'ios-other'],
    [`${IP} Mobile/15E148 Safari Line/15.1.0`, {}, 'ios-inapp'],
    [`${IP} Mobile/15E148 [FBAN/FBIOS;FBAV/500]`, {}, 'ios-inapp'],
    [`${AD} Chrome/143.0 Mobile Safari/537.36`, {}, 'android'],
    [`${AD.replace('Pixel 9', 'Pixel 9; wv')} Version/4.0 Chrome/143.0 Mobile Safari/537.36`, {}, 'android-inapp'],
    [MAC, { touch: 5 }, 'ios'],
    [MAC, { touch: 0 }, 'desktop'],
  ])
    assert.equal(platformOf(ua, opt), want, ua);
});
