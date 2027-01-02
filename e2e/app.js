// ตัวช่วยของ E2E ทุกเคส: ตั้งเวลาและข้อมูลเริ่มต้น แล้วตรวจให้เองว่าไม่มี error หรือ NaN บนจอ
import { test as base, expect } from '@playwright/test';

export { expect };
export const TODAY = '2027-01-02',
  YESTERDAY = '2027-01-01';
export const at = (time, date = TODAY) => new Date(`${date}T${time}:00+07:00`).getTime();
const MORNING = ['mp', 'mdx', 'mc', 'mb', 'mo'];
export const PLAN = [...MORNING, 'ndx', 'ep'];
export const taken = (keys, t = at('08:40')) => Object.fromEntries(keys.map((k) => [k, t]));
export const day = (o = {}) => ({ t: {}, c: PLAN, lift: false, cof: 0, ...o });
export const TUNA = { n: 'ทูน่า', u: 1, unit: 'กระป๋อง', w: [], box: 4, f: 1, pro: 20, nu: { kc: 200 } };
// เริ่มใช้มา 3 วัน มี BodyKey ในรายการและเลือกแล้วว่ากินเฉพาะวันเวท
export const state = (o = {}) => ({
  ob: 1,
  okf: 1,
  start: '2026-12-30',
  kg: 60,
  cm: 172,
  goal: 'keep',
  use: ['p', 'dx', 'c', 'b', 'o', 'z', 'k'],
  plan: { k: { w: ['e'], q: 'l' } },
  stock: {
    p: { n: 40, at: 0, d: '', e: false },
    k: { n: 10, at: 0, d: '', e: false },
    c: { n: 50, at: 0, d: '', e: false },
  },
  log: [],
  days: {},
  ...o,
});

// ค่าที่ไม่ควรมีใครเห็นบนหน้าจอ
const ugly = () => {
  const bad = /NaN|undefined|Infinity|\[object|(^|[^a-z])null([^a-z]|$)/,
    out = new Set(),
    where = (e) => e.closest('[id]')?.id,
    w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const n = w.currentNode;
    if (!n.parentElement.closest('script,style') && bad.test(n.data))
      out.add(`#${where(n.parentElement)}: ${n.data.trim()}`);
  }
  for (const e of document.body.querySelectorAll('*'))
    for (const a of e.attributes) if (bad.test(a.value)) out.add(`#${where(e)} [${a.name}]: ${a.value.slice(0, 80)}`);
  return [...out];
};

export class App {
  constructor(page) {
    this.page = page;
    this.errors = [];
    page.on('pageerror', (e) => this.errors.push(String(e.stack || e).slice(0, 400)));
  }
  $(s) {
    return this.page.locator(s);
  }
  // เปิดแอปด้วยข้อมูลที่กำหนด sync ปิดไว้ เว้นแต่ขอเปิด
  async open(data = state(), { time = '08:10', date = TODAY, sync = false } = {}) {
    const { page } = this;
    if (!this.clock) await page.clock.install({ time: at(time, date) });
    else await page.clock.setSystemTime(at(time, date));
    this.clock = true;
    await page.goto('/privacy.html');
    await page.evaluate(
      ([d, off]) => {
        localStorage.clear();
        localStorage.setItem('imm1-inst', Date.now());
        if (off) localStorage.setItem('imm1-sync', '{"off":true}');
        if (d) localStorage.setItem('imm1', JSON.stringify(d));
      },
      [data, !sync],
    );
    await page.goto('/');
    await expect(this.$(data ? '#nav' : '#ob')).toBeVisible();
    return this;
  }
  async goTo(time, date = TODAY) {
    await this.page.clock.setSystemTime(at(time, date));
    await this.page.reload();
    await expect(this.$('#nav')).toBeVisible();
  }
  state() {
    return this.page.evaluate(() => JSON.parse(localStorage.getItem('imm1')));
  }
  async day(date = TODAY) {
    return (await this.state()).days[date] || { t: {} };
  }
  async tap(...list) {
    for (const s of list) await this.$(s).first().click();
  }
  async text(s) {
    return (await this.$(s).first().innerText()).replace(/\s+/g, ' ').trim();
  }
  async number(s) {
    return Number((await this.text(s)).replace(/,/g, '').match(/[\d.]+/)[0]);
  }
  async pressed(s) {
    return (await this.$(s).first().getAttribute('aria-pressed')) === 'true';
  }
  // ไปหน้าหลัก แล้วแตะแท็บย่อยต่อได้ เช่น go('nut', '#e-n', '#ns-t')
  async go(name, ...then) {
    await this.tap(`#n-${name}`, ...then);
  }
  async note(text) {
    await this.$('#note').fill(text);
    await this.tap('#tell');
    return this.text('#nr');
  }
  // จดที่กินเพิ่ม: item = id ในรายการ หรือ { name, protein }
  async add(item, slot, { extra = false } = {}) {
    await this.go('today', '#more');
    if (typeof item === 'string') await this.tap(`#ad-i-${item}`);
    else {
      await this.tap('#ad-other-1');
      await this.$('#ad-o').fill(item.name);
      if (item.protein !== undefined) await this.$('#ad-p').fill(String(item.protein));
    }
    await this.tap(`#ad-s-${slot}`);
    if (extra) await this.tap('#ad-w button:last-child');
    await this.tap('#adok');
  }
  // โปรตีนวันนี้จากทั้งสองหน้า ต้องเท่ากันเสมอ
  async protein() {
    await this.go('nut', '#e-e');
    const a = await this.number('#ept .prt strong');
    await this.tap('#e-n', '#ns-t');
    const b = await this.number('#pro .prt strong');
    expect(a, 'หน้ากินทั้งวันกับหน้าสารอาหารต้องตรงกัน').toBe(b);
    return a;
  }
  ugly() {
    return this.page.evaluate(ugly);
  }
  async clean(where = '') {
    expect(await this.ugly(), `ค่าแปลกบนจอ ${where}`).toEqual([]);
    expect(this.errors, `error ในหน้า ${where}`).toEqual([]);
  }
}

export const test = base.extend({
  app: async ({ page }, use) => {
    const app = new App(page);
    await use(app);
    if (!page.isClosed() && app.clock) await app.clean('ตอนจบเคส');
  },
});
