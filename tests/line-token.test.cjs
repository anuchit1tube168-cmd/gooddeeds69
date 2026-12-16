// รหัสส่ง LINE: มีรหัสลับแชนแนล → ออกรหัสเองก่อน (รหัสระยะยาวเก่าหมดอายุแล้วไม่ทำให้ส่งไม่ได้)
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

test('ใช้รหัสลับแชนแนลออกรหัสก่อน แม้มีรหัสระยะยาวตั้งไว้', async () => {
  const calls = [];
  global.fetch = async (url, init) => { calls.push(url); return { ok: true, json: async () => ({ access_token: 'issued-synthetic' }) }; };
  const { lineToken } = await import(path.join(__dirname, '../functions/api/_line.js') + '?a');
  const r = await lineToken({ LINE_CHANNEL_SECRET: 'synthetic-secret', LINE_CHANNEL_ACCESS_TOKEN: 'stale-synthetic' });
  assert.deepStrictEqual(r, { token: 'issued-synthetic', source: 'secret' });
  assert.match(calls[0], /oauth2\/v3\/token$/);
});

test('ออกรหัสไม่ได้ → ใช้รหัสระยะยาวสำรอง; ไม่มีอะไรเลย → ว่าง', async () => {
  global.fetch = async () => ({ ok: false, json: async () => ({}) });
  const { lineToken } = await import(path.join(__dirname, '../functions/api/_line.js') + '?b');
  assert.deepStrictEqual(await lineToken({ LINE_CHANNEL_SECRET: 'x', LINE_CHANNEL_ACCESS_TOKEN: 'fallback' }), { token: 'fallback', source: 'token' });
  assert.deepStrictEqual(await lineToken({}), { token: '', source: 'none' });
});
