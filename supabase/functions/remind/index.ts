// ส่งแจ้งเตือนที่ถึงเวลา เรียกโดย pg_cron เท่านั้น (ดู migrations/*_reminders_and_limits.sql)
// ส่งแบบไม่มีเนื้อหา เครื่องผู้ใช้เป็นคนแต่งข้อความเองจากข้อมูลในเครื่อง
const DB = Deno.env.get('SUPABASE_URL')!;
const KEY =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default;
const SITE = 'https://meehaeng.vercel.app';
const HOSTS =
  /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)\//;
const EC = { name: 'ECDSA', namedCurve: 'P-256' };

const b64 = (x: Uint8Array | string) => {
  const bytes = typeof x === 'string' ? new TextEncoder().encode(x) : x;
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
};

async function rpc(name: string, args: unknown = {}) {
  const headers: Record<string, string> = { apikey: KEY, 'content-type': 'application/json' };
  if (KEY.startsWith('ey')) headers.authorization = `Bearer ${KEY}`;
  const res = await fetch(`${DB}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args) });
  if (!res.ok) throw new Error(`${name} ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function makeKey() {
  const pair = (await crypto.subtle.generateKey(EC, true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  await rpc('push_save_key', { public_key: b64(raw), jwk });
  return jwk;
}

const publicOf = (jwk: JsonWebKey) => {
  const un = (t: string) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  return b64(new Uint8Array([4, ...un(jwk.x!), ...un(jwk.y!)]));
};

Deno.serve(async (req) => {
  const secret = req.headers.get('x-cron') || '';
  if (req.method !== 'POST' || !/^[0-9a-f]{64}$/.test(secret)) return new Response(null, { status: 401 });
  try {
    const begin = await rpc('push_begin', { secret });
    if (!begin) return new Response(null, { status: 401 });
    const jwk: JsonWebKey = begin.jwk || (await makeKey());
    const key = await crypto.subtle.importKey('jwk', jwk, EC, false, ['sign']);
    const pub = publicOf(jwk);
    const tokens = new Map<string, Promise<string>>();
    const tokenFor = (aud: string) => {
      if (!tokens.has(aud))
        tokens.set(
          aud,
          (async () => {
            const head = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
            const claims = b64(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 6 * 3600, sub: SITE }));
            const sign = await crypto.subtle.sign(
              { name: 'ECDSA', hash: 'SHA-256' },
              key,
              new TextEncoder().encode(`${head}.${claims}`),
            );
            return `${head}.${claims}.${b64(new Uint8Array(sign))}`;
          })(),
        );
      return tokens.get(aud)!;
    };
    const jobs: { id: string; endpoint: string }[] = await rpc('push_claim');
    const count: Record<string, number> = {};
    const gone: string[] = [];
    await Promise.all(
      jobs
        .filter((j) => HOSTS.test(j.endpoint))
        .map(async ({ id, endpoint }) => {
          let status = 0;
          try {
            const res = await fetch(endpoint, {
              method: 'POST',
              redirect: 'manual',
              headers: {
                authorization: `vapid t=${await tokenFor(new URL(endpoint).origin)}, k=${pub}`,
                ttl: '3600',
                urgency: 'high',
                'content-length': '0',
              },
              signal: AbortSignal.timeout(9000),
            });
            status = res.status;
            await res.body?.cancel();
          } catch {
            // เน็ตปลายทางมีปัญหา ปล่อยผ่าน ครั้งหน้ามีรอบใหม่
          }
          count[status] = (count[status] || 0) + 1;
          if (status === 404 || status === 410) gone.push(id);
        }),
    );
    if (gone.length) await rpc('push_drop', { ids: gone });
    // ตอบแค่จำนวน ไม่ log ปลายทางของใคร
    return Response.json({ sent: count });
  } catch (e) {
    console.error('remind', (e as Error).message);
    return new Response(null, { status: 500 });
  }
});
