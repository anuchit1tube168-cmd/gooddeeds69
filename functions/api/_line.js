// รหัส LINE Messaging API ฝั่ง Cloudflare — ใช้ร่วมระหว่าง API (ไฟล์ขึ้นต้น _ จึงไม่เป็น route)
// มี LINE_CHANNEL_ACCESS_TOKEN ใช้เลย · ไม่มีแต่มี channel id + secret → ขอ token อายุสั้นจาก LINE (เหมือน approve_deed.js)
// รหัสส่งข้อความ LINE ของระบบ
// 1) มี LINE_CHANNEL_SECRET → ออกรหัสอายุสั้นเอง (ไม่ต้องเข้า LINE Developers Console, ไม่หมดอายุค้าง)
//    แอดมินบัญชี LINE OA เห็นรหัสลับแชนแนลได้ที่ OA Manager > ตั้งค่า > Messaging API
// 2) ไม่มี/ออกไม่ได้ → ใช้ LINE_CHANNEL_ACCESS_TOKEN (รหัสระยะยาว) ถ้าตั้งไว้
let cached = { token: '', exp: 0, key: '' };
async function issueFromSecret(id, secret) {
  // stateless (15 นาที ออกได้ไม่จำกัด) ก่อน แล้วค่อย short-lived (30 วัน จำกัด 30 รหัส/แชนแนล)
  for (const [url, ttl] of [['https://api.line.me/oauth2/v3/token', 12 * 60e3], ['https://api.line.me/v2/oauth/accessToken', 24 * 3600e3]]) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret }).toString(),
      });
      if (!r.ok) continue;
      const j = await r.json();
      if (j.access_token) return { token: j.access_token, ttl };
    } catch (_) {}
  }
  return null;
}
export async function lineToken(env) {
  const id = (env && env.LINE_CHANNEL_ID) || '1654464250';
  const secret = (env && env.LINE_CHANNEL_SECRET) || '';
  if (secret) {
    const key = id + ':' + secret.length;
    if (cached.token && cached.key === key && Date.now() < cached.exp) return { token: cached.token, source: 'secret' };
    const got = await issueFromSecret(id, secret);
    if (got) { cached = { token: got.token, exp: Date.now() + got.ttl, key }; return { token: got.token, source: 'secret' }; }
  }
  if (env && env.LINE_CHANNEL_ACCESS_TOKEN) return { token: env.LINE_CHANNEL_ACCESS_TOKEN, source: 'token' };
  return { token: '', source: secret ? 'secret_failed' : 'none' };
}
// ใช้ในไฟล์เดิมที่ต้องการแค่ข้อความรหัส
export async function effectiveLineToken(env) { return (await lineToken(env)).token; }

export async function linePush(env, to, text) {
  const { token } = await lineToken(env);
  if (!token) return { ok: false, code: 'LINE_NOT_CONFIGURED' };
  const r = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ to, messages: [{ type: 'text', text: String(text).slice(0, 4900) }] }),
  });
  return r.ok ? { ok: true } : { ok: false, code: 'LINE_HTTP_' + r.status };
}
