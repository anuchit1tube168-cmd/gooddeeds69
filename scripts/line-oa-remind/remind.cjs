#!/usr/bin/env node
// โปรแกรมเตือนชั่วโมงความดีรายคนผ่านหน้าแชต LINE OA (ไม่ใช้โควตาข้อความ API)
// วิธีใช้: ดับเบิลคลิก scripts/line-oa-remind.command (หรือ node scripts/line-oa-remind/remind.cjs [--send] [--only <รหัส7หลัก,รหัส7หลัก>] [--limit 5])
// ค่าเริ่มต้นเป็นโหมดดูรายชื่อ (ไม่ส่ง) — ส่งจริงเมื่อใส่ --send แล้วพิมพ์ยืนยันอีกครั้ง
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline/promises');
const { approvedHours, shortList, render, chatMatches } = require('./lib.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const PRIVATE = path.join(ROOT, 'data', 'private');
const CONFIG_FILE = path.join(PRIVATE, 'line_oa_remind.json');
const PROFILE_DIR = path.join(PRIVATE, 'line-oa-browser-profile'); // ล็อกอิน LINE ครั้งแรกครั้งเดียว
const LOG_DIR = path.join(PRIVATE, 'line_oa_remind_logs');

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : ''; };

function loadConfig() {
  const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.example.json'), 'utf8'));
  if (fs.existsSync(CONFIG_FILE)) Object.assign(base, JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')));
  return base;
}

function loadStudents() {
  const file = path.join(ROOT, 'frontend', 'data', 'students_data.js');
  const m = fs.readFileSync(file, 'utf8').match(/const STUDENTS_DATA = (\[[\s\S]*?\n\]);/);
  if (!m) throw new Error('อ่านรายชื่อนักเรียนไม่ได้: ' + file);
  return JSON.parse(m[1]);
}

async function loadDeeds(site) {
  const r = await fetch(site.replace(/\/+$/, '') + '/api/get_all_deeds?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('ดึงรายการความดีไม่สำเร็จ HTTP ' + r.status);
  const j = await r.json();
  const list = Array.isArray(j) ? j : (j.deeds || j.data || []);
  if (!list.length) throw new Error('ระบบคืนรายการความดีว่าง — หยุดเพื่อไม่ให้เตือนผิดคน');
  return list;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- ส่วนควบคุมเบราว์เซอร์ (หน้า chat.line.biz) ----------
async function openChat(page, cfg) {
  await page.goto('https://chat.line.biz/account/' + encodeURIComponent(cfg.account), { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 600; i++) { // รอสูงสุด 10 นาทีให้ล็อกอิน
    if (/chat\.line\.biz\/U[0-9a-f]{32}/.test(page.url())) return;
    if (i === 0) console.log('\n🔐 ล็อกอิน LINE ในหน้าต่างที่เปิดขึ้น (ทำครั้งแรกครั้งเดียว ระบบจำไว้) แล้วรอสักครู่...');
    await sleep(1000);
  }
  throw new Error('ยังไม่ได้ล็อกอิน LINE OA ภายใน 10 นาที');
}

async function chatTitle(page) {
  const t = await page.locator('body').innerText();
  const m = t.match(/Basic\n([^\n]+)\n/);
  return m ? m[1] : '';
}

async function sendOne(page, row, text) {
  // 1) ค้นห้องแชตด้วยรหัส นพอ. (ช่องค้นหาแสดงเมื่อหน้าต่างกว้างพอ — เปิดหน้าต่าง 1280px)
  const box = page.locator('input[placeholder="ค้นหา"]').first();
  await box.waitFor({ state: 'visible', timeout: 10000 });
  await box.fill('');
  await box.fill(row.sid);
  await box.press('Enter');
  const item = page.locator('.chatlist .list-group-item').filter({ hasText: row.sid }).first();
  try { await item.waitFor({ state: 'visible', timeout: 8000 }); }
  catch { return { ok: false, code: 'NO_CHAT' }; }
  await item.locator('a').first().click();
  await sleep(2500);

  // 2) ยืนยันว่าเป็นห้องของคนนี้จริง (ชื่อห้องขึ้นต้นด้วยรหัส 7 หลัก)
  const title = await chatTitle(page);
  if (!chatMatches(title, row.sid)) return { ok: false, code: 'CHAT_MISMATCH', title };

  // 3) เปิดแชทแบบแมนนวล (ช่วงตอบอัตโนมัติ) แล้วพิมพ์ข้อความ
  const manual = page.getByRole('button', { name: 'แชทแบบแมนนวล' });
  if (await manual.isVisible().catch(() => false)) { await manual.click(); await sleep(800); }
  // ช่องพิมพ์เป็น custom element <textarea-ex> — คลิกให้โฟกัสแล้วพิมพ์ผ่านคีย์บอร์ด
  const input = page.locator('[placeholder^="Command + Enter"]').first();
  await input.click();
  const valueOf = () => page.evaluate(() => {
    const v = document.activeElement && document.activeElement.value;
    return Array.isArray(v) ? String(v[0] || '') : String(v || '');
  });
  if ((await valueOf()).trim()) return { ok: false, code: 'BOX_NOT_EMPTY', title }; // มีข้อความค้าง — ไม่ส่งทับ
  // นับข้อความเตือนเดิมในห้องไว้ก่อน (เคยส่งแล้วจะมีอยู่) เพื่อยืนยันว่าข้อความใหม่ขึ้นจริง
  const marker = `(${row.sid})\n`;
  const count = async () => (await page.locator('body').innerText()).split(marker).length - 1;
  const before = await count();
  await page.keyboard.insertText(text);
  if (!(await valueOf()).includes(`(${row.sid})`)) return { ok: false, code: 'TYPE_FAILED', title };

  // 4) ส่ง (Command+Enter) แล้วตรวจว่าข้อความขึ้นในห้องและช่องพิมพ์ว่าง
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Enter' : 'Control+Enter');
  await sleep(1800);
  const sent = (await count()) > before && !(await valueOf()).trim();
  return sent ? { ok: true, title } : { ok: false, code: 'NOT_CONFIRMED', title };
}

async function main() {
  const cfg = loadConfig();
  const students = loadStudents();
  const deeds = await loadDeeds(cfg.site);
  let rows = shortList(students, approvedHours(deeds, cfg), cfg);
  const only = opt('--only').split(',').map((s) => s.trim()).filter(Boolean);
  if (only.length) rows = rows.filter((r) => only.includes(r.sid));
  const limit = Number(opt('--limit')) || 0;
  if (limit) rows = rows.slice(0, limit);

  console.log(`\n📋 ยังไม่ถึง ${cfg.target} ชม. (กิจกรรมตั้งแต่ ${cfg.from}) — ${rows.length} คน`);
  rows.forEach((r, i) => console.log(`${String(i + 1).padStart(2)}. รุ่น ${r.sid.slice(0, 2)}  ${r.sid}  ${r.name.padEnd(32)} ${r.hours} ชม. ขาด ${r.need}`));
  if (!rows.length) return;
  const vars = { target: cfg.target, deadline: cfg.deadline, term: cfg.term, signer: cfg.signer };
  console.log('\n--- ตัวอย่างข้อความ (คนแรก) ---\n' + render(cfg.template, rows[0], vars) + '\n------------------------------');

  if (!flag('--send')) { console.log('\nโหมดดูรายชื่อ — ยังไม่ส่ง (ใส่ --send เพื่อส่งจริง)'); return; }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ans = (await rl.question(`\nพิมพ์ ส่ง แล้วกด Enter เพื่อส่งถึง ${rows.length} คน (อย่างอื่น = ยกเลิก): `)).trim();
  rl.close();
  if (ans !== 'ส่ง') { console.log('ยกเลิกแล้ว ไม่ได้ส่ง'); return; }

  let chromium;
  try { ({ chromium } = require('playwright-core')); }
  catch { throw new Error('ยังไม่ได้ติดตั้ง playwright-core — ดับเบิลคลิก line-oa-remind.command (ติดตั้งให้เอง)'); }
  fs.mkdirSync(PROFILE_DIR, { recursive: true });
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const ctx = await chromium.launchPersistentContext(PROFILE_DIR, { channel: 'chrome', headless: false, viewport: { width: 1280, height: 860 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const log = [];
  try {
    await openChat(page, cfg);
    for (const [i, row] of rows.entries()) {
      let r;
      try { r = await sendOne(page, row, render(cfg.template, row, vars)); }
      catch (e) { r = { ok: false, code: 'ERROR', error: String(e.message || e).slice(0, 120) }; }
      log.push({ ...row, ...r, at: new Date().toISOString() });
      console.log(`${r.ok ? '✅' : '❌'} ${i + 1}/${rows.length} ${row.sid} ${row.name}${r.ok ? '' : '  → ' + r.code + (r.title ? ' [' + r.title + ']' : '')}`);
      await sleep((Number(cfg.delaySeconds) || 4) * 1000);
    }
  } finally {
    const file = path.join(LOG_DIR, `remind_${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    fs.writeFileSync(file, JSON.stringify(log, null, 2));
    const ok = log.filter((x) => x.ok).length;
    console.log(`\nสรุป: ส่งสำเร็จ ${ok}/${rows.length} คน · บันทึกผลที่ ${path.relative(ROOT, file)}`);
    const bad = log.filter((x) => !x.ok);
    if (bad.length) console.log('ส่งไม่สำเร็จ (ส่งเองในหน้าแชต หรือรันใหม่ด้วย --only):', bad.map((x) => x.sid).join(','));
    await ctx.close();
  }
}

main().catch((e) => { console.error('\n❌ ' + (e.message || e)); process.exitCode = 1; });
