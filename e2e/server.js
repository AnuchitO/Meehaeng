// ให้คำขอของแอปวิ่งเข้าโค้ด API จริง โดยใช้ฐานข้อมูลจำลองแทน Supabase
export const serve = (handlers, db) => async (route) => {
  const r = route.request(),
    real = globalThis.fetch;
  globalThis.fetch = db.fetch;
  try {
    const res = await handlers[r.method()](
      new Request(r.url(), {
        method: r.method(),
        headers: { ...(await r.allHeaders()), host: new URL(r.url()).host },
        body: r.postData() || undefined,
      }),
    );
    await route.fulfill({ status: res.status, contentType: 'application/json', body: await res.text() });
  } finally {
    globalThis.fetch = real;
  }
};
