// sync ข้อมูลที่เข้ารหัสแล้วผ่าน backend ของแอป โดยไม่มีบัญชีผู้ใช้
import { newCode, openKeys, seal, unseal } from './crypto.js';
import { clean, merge, same } from './state.js';

// memory: { load(), store(v) } เก็บรหัสและสำเนาที่ sync ล่าสุดไว้ในเครื่อง
// app: { get(), set(state) } อ่านและแทนที่ข้อมูลของแอป
export function createSync({ url }, memory, app, onStatus = () => {}, http = (...a) => fetch(...a)) {
  let m = memory.load();
  let keys = null;
  let running = null;
  let again = false;

  const keep = (v) => memory.store((m = v));
  // บันทึกความคืบหน้าของรหัสเดิม
  const step = (v) => keep({ code: m.code, at: m.at, seen: m.seen, ...v });

  // คืน null เมื่ออีกเครื่องเขียนไปก่อนแล้ว
  async function call(method, body, who = keys) {
    const res = await http(url, {
      method,
      cache: 'no-store',
      headers: { 'x-vault-token': who.token, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    if (res.status === 409) return null;
    if (!res.ok) throw new Error(`server ${res.status}`);
    const out = await res.json();
    if (!Number.isInteger(out?.version)) throw new Error('bad reply');
    return out;
  }
  const read = async () => {
    const row = await call('GET');
    return row.version ? row : null;
  };

  async function round() {
    const row = await read();
    if (!row) {
      if (m.ver) return 'gone';
      const mine = app.get();
      if (!(await call('PUT', { version: 1, data: await seal(keys.key, mine) }))) return 'retry';
      step({ base: mine, ver: 1 });
      return 'ok';
    }
    let remote = m.base;
    if (row.version !== m.ver) {
      try {
        remote = clean(await unseal(keys.key, row.data));
      } catch {
        remote = null;
      }
      if (!remote) return 'unreadable';
      // คำตอบรอบก่อนหายกลางทาง แต่เซิร์ฟเวอร์รับข้อมูลของเราไปแล้ว
      if (m.pend && m.pend.ver === row.version && same(m.pend.state, remote)) m.base = remote;
      // ตั้งแต่ตรงนี้ถึง keep ไม่มี await การแตะของผู้ใช้จึงไม่ตกหล่น
      const local = app.get();
      const next = merge(m.base, local, remote);
      // ส่งสำเนาให้แอป ไม่อย่างนั้นการแก้ข้อมูลจะไปแก้ base ด้วย แล้วจะไม่รู้ว่ามีอะไรเปลี่ยน
      if (!same(next, local)) app.set(structuredClone(next));
      step({ base: remote, ver: row.version });
    }
    const mine = app.get();
    if (same(mine, remote)) return 'ok';
    const ver = row.version + 1;
    const data = await seal(keys.key, mine);
    keep({ ...m, pend: { ver, state: mine } });
    if (!(await call('PUT', { version: ver, data }))) return 'retry';
    step({ base: mine, ver });
    return 'ok';
  }

  async function run() {
    onStatus('busy');
    const code = m.code;
    try {
      keys ??= await openKeys(code);
      let r = 'retry';
      for (let i = 0; i < 5 && r === 'retry'; i++) r = await round();
      if (m?.code !== code) return;
      if (r === 'ok') keep({ ...m, at: Date.now() });
      if (r === 'gone') api.forget();
      onStatus(r === 'retry' ? 'error' : r);
    } catch {
      if (m?.code === code) onStatus(navigator.onLine === false ? 'offline' : 'error');
    }
  }

  const api = {
    get on() {
      return !!m?.code;
    },
    get code() {
      return m?.code;
    },
    get at() {
      return m?.at;
    },
    // ผู้ใช้เคยเห็นรหัสแล้วหรือยัง ถ้ายัง ข้อมูลจะกู้ไม่ได้เมื่อเครื่องหาย
    get seen() {
      return !!m?.seen;
    },
    markSeen() {
      if (m?.code) keep({ ...m, seen: true });
    },
    // เปิดให้เองครั้งแรก ถ้าผู้ใช้เคยสั่งหยุดหรือลบไว้จะไม่เปิดซ้ำ
    async auto() {
      m ??= memory.load();
      if (m) return false;
      await api.create();
      return true;
    },
    now() {
      if (!m?.code) return Promise.resolve();
      if (running) {
        again = true;
        return running;
      }
      running = run().finally(() => {
        running = null;
        if (again) {
          again = false;
          return api.now();
        }
      });
      return running;
    },
    async create() {
      keys = null;
      keep({ code: await newCode(), base: null, ver: 0 });
      return api.now();
    },
    // ตรวจว่ารหัสมีข้อมูลจริงก่อน แล้วจึงรวมกับข้อมูลในเครื่องนี้
    async join(code) {
      if (m?.code === code) return true;
      const next = await openKeys(code);
      if (!(await call('GET', undefined, next)).version) return false;
      // กล่องเดิมที่แอปเปิดให้เองและยังไม่มีเครื่องอื่นใช้ ลบทิ้งได้หลังรวมเสร็จ
      const old = m?.code && !m.seen ? await openKeys(m.code) : null;
      while (running) await running;
      keys = next;
      keep({ code, base: null, ver: 0, seen: true });
      await api.now();
      if (old && m?.ver) await call('DELETE', undefined, old).catch(() => {});
      return true;
    },
    // รหัสหลุด: ย้ายข้อมูลไปกล่องใหม่ก่อน แล้วค่อยลบกล่องเก่า ถ้าพลาดกลางทางข้อมูลเดิมยังอยู่
    async rotate() {
      while (running) await running;
      const old = m,
        oldKeys = (keys ??= await openKeys(m.code));
      const code = await newCode(),
        next = await openKeys(code),
        mine = app.get();
      if (!(await call('PUT', { version: 1, data: await seal(next.key, mine) }, next))) throw new Error('taken');
      keys = next;
      keep({ code, base: mine, ver: 1, at: Date.now() });
      try {
        await call('DELETE', undefined, oldKeys);
      } catch (e) {
        // กล่องเก่ายังเปิดได้ด้วยรหัสที่หลุด ถือว่ายังไม่สำเร็จ กลับไปใช้ของเดิม
        keys = oldKeys;
        keep(old);
        await call('DELETE', undefined, next).catch(() => {});
        throw e;
      }
      return api.now();
    },
    // สำเนาเข้ารหัสของข้อมูลตอนนี้ ไว้เก็บคู่กับรหัส
    async copy() {
      keys ??= await openKeys(m.code);
      return seal(keys.key, app.get());
    },
    async open(code, data) {
      return clean(await unseal((await openKeys(code)).key, data));
    },
    forget() {
      keys = null;
      keep({ off: true });
    },
    async erase() {
      while (running) await running;
      keys ??= await openKeys(m.code);
      await call('DELETE');
      api.forget();
    },
  };
  return api;
}
