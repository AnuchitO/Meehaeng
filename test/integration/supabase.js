// Supabase จำลอง: ตารางเดียวกับของจริง พร้อมกติกา RLS ที่ id ต้องเป็น sha256 ของ token
import { createHash } from 'node:crypto';

export function supabase() {
  const tables = { encrypted_user_data: new Map(), reminders: new Map() },
    db = { tables, bodies: [], down: false };
  const out = (status, body) => new Response(JSON.stringify(body), { status });
  db.fetch = async (url, o) => {
    if (db.down) return out(503, {});
    const u = new URL(url),
      name = u.pathname.split('/rest/v1/')[1],
      mine = createHash('sha256')
        .update(o.headers['x-vault-token'] || '')
        .digest('hex');
    if (name === 'rpc/push_public_key') return out(200, 'KEY');
    const t = tables[name];
    if (!t) return out(404, {});
    db.bodies.push(o.body || '');
    const eq = (k) => u.searchParams.get(k)?.replace(/^eq\./, ''),
      // RLS: แถวของคนอื่นมองไม่เห็นเลย ไม่ใช่ error
      row = eq('id') === mine ? t.get(mine) : undefined;
    if (o.method === 'GET') return out(200, row ? [row] : []);
    if (o.method === 'DELETE') return out(200, row && t.delete(mine) ? [row] : []);
    const body = JSON.parse(o.body);
    if (o.method === 'POST') {
      if (body.id !== mine) return out(403, {});
      if (t.has(mine) && !/merge-duplicates/.test(o.headers.prefer)) return out(409, {});
      t.set(mine, body);
      return out(201, [body]);
    }
    if (!row || String(row.version) !== eq('version')) return out(200, []);
    t.set(mine, { ...row, ...body });
    return out(200, [t.get(mine)]);
  };
  return db;
}
