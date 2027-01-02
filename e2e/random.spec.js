// สุ่มใช้งานแบบคนจริงที่จดสลับไปมา แล้วเทียบตัวเลขบนจอกับที่คำนวณแยกจากข้อมูลดิบทุกครั้ง
// ล้มเมื่อไร ใช้เลข seed ในชื่อเคสเล่นซ้ำได้เหมือนเดิม
import { TODAY, TUNA, day, expect, state, taken, test } from './app.js';

const rng = (a) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const G = { p: 17.5, k: 17, xtuna: 20 },
  MEAL = { m: 20.1, n: 29, x: 14, e: 16.1 },
  ATE = [0, 0.6, 1, 1.4];
const byHand = (d) => {
  let g = 0;
  const n = {},
    eat = (i, q) => {
      n[i] = (n[i] || 0) + q;
      g += (G[i] || 0) * q;
    };
  for (const k in d.t) eat(k.slice(1), 1);
  for (const x of Object.values(d.x || {})) x.i ? eat(x.i, x.i === 'dx' ? x.n / 3 : x.n) : (g += x.p);
  for (const k in d.f || {})
    g += (d.fm?.[k] ? d.fm[k].reduce((a, x) => a + (x.p || 0) * x.q, 0) : MEAL[k]) * ATE[d.f[k][0]];
  return { g, n };
};

for (let seed = 1; seed <= 8; seed++)
  test(`สุ่มใช้งาน seed ${seed}`, async ({ app }) => {
    test.setTimeout(90_000);
    const r = rng(seed),
      pick = (a) => a[Math.floor(r() * a.length)],
      s = state({
        own: { xtuna: TUNA },
        plan: { k: { w: ['a'], q: 2, s: '2027-01-03' } },
        days: { [TODAY]: day({ t: taken(['mp']) }) },
      });
    s.use.push('xtuna');
    await app.open(s, { time: pick(['08:20', '10:40', '13:40', '19:30']) });
    const hit = (q) =>
        app.page.evaluate((q) => {
          const e = document.querySelector(q);
          if (e && !e.disabled) e.click();
        }, q),
      fill = (id, v) =>
        app.page.evaluate(
          ([id, v]) => {
            const e = document.getElementById(id);
            e.value = v;
            e.dispatchEvent(new Event('input', { bubbles: true }));
          },
          [id, v],
        ),
      slot = () => pick([...'mlne']);
    const DO = {
      tile: [`#n-today`, () => `#tab-${slot()}`, () => pick(['#it-p', '#it-dx', '#it-c', '#it-a-k', '#all'])],
      add: [
        '#n-today',
        '#more',
        () => `#ad-i-${pick(['p', 'p', 'k', 'dx', 'xtuna'])}`,
        () => `#ad-s-${slot()}`,
        () => (r() < 0.4 ? '#ad-w button:last-child' : '#adh'),
        '#adok',
      ],
      other: [
        '#n-today',
        '#more',
        '#ad-other-1',
        () => fill('ad-o', pick(['กาแฟดำ', 'ขนม'])),
        () => fill('ad-p', pick(['', '0', '7'])),
        '#adok',
      ],
      note: [
        '#n-today',
        () => `#tab-${slot()}`,
        () => fill('note', pick(['กินโปรตีนแล้ว', 'กินโปรตีนเพิ่ม', 'กินบอดี้คีย์แล้ว', 'กินทูน่าแล้ว', 'ยังไม่ได้กินโปรตีน'])),
        '#tell',
      ],
      menu: [
        '#n-today',
        '#tomenu',
        () => pick(['#mcv-all', '#mcv-day']),
        () => `#mc-${pick(['p', 'k', 'dx', 'c'])}-w-${pick([...'mlnea'])}`,
      ],
      food: [
        '#n-nut',
        '#e-e',
        () => `#mr-${pick([...'mnxe'])}`,
        () => (r() < 0.5 ? '.fb' : '#et'),
        '#fe-u-0',
        '#fe-x',
        () => `#ms [data-v="${pick([1, 2, 3])}"]`,
      ],
      undo: ['#tu'],
      redo: ['#tr'],
    };
    const done = [];
    for (let n = 0; n < 18; n++) {
      const name = pick(Object.keys(DO));
      for (const q of DO[name]) {
        const x = typeof q === 'function' ? await q() : q;
        if (typeof x === 'string') {
          done.push(x);
          await hit(x);
        }
      }
      await app.page.clock.runFor(700);
      const d = await app.day(),
        { g, n: count } = byHand(d),
        why = done.slice(-8).join(' ');
      expect(Math.abs((await app.protein()) - g), `โปรตีน ${g} หลัง ${why}`).toBeLessThan(0.51);
      expect(
        Object.keys(d.t).filter((k) => !d.c.includes(k)),
        `จดไว้นอกแผน หลัง ${why}`,
      ).toEqual([]);
      await app.go('today');
      expect(await app.text('#cnt'), why).toContain(`${Object.keys(d.t).length}/${d.c.length}`);
      await app.clean(why);
      expect(count.xtuna || 0).toBeGreaterThanOrEqual(0);
    }
  });
