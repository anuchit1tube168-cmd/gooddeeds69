// นักเรียนที่ลาออก/พ้นสภาพ: ต้องหายจากรายชื่อที่ใช้งาน (สรุปชั่วโมง/อันดับ) แต่ยังค้นด้วยรหัสได้ และข้อมูลไม่ถูกลบ
// ใช้รหัสสังเคราะห์ 7000000+ เท่านั้น
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const APP = fs.readFileSync(path.join(ROOT, 'frontend/app.js'), 'utf8');

function roster(n = 60) {
  return Array.from({ length: n }, (_, i) => ({ student_id: String(7000000 + i), first_name: 'นักเรียน' + i, last_name: 'ทดสอบ' }));
}

function load(rows, store = {}) {
  const context = vm.createContext({
    console, URL,
    window: { location: { hostname: 'example.pages.dev', protocol: 'https:' }, addEventListener() {}, dispatchEvent() {} },
    document: { addEventListener() {} },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    module: { exports: {} },
    CustomEvent: function () {},
    setTimeout: () => 0,
    fetch: () => Promise.reject(new Error('offline')),
  });
  vm.runInContext('const STUDENTS_DATA = ' + JSON.stringify(rows) + ';', context);
  vm.runInContext(APP, context);
  return { context, App: context.module.exports.App, store };
}

test('ลาออกแล้วไม่อยู่ในรายชื่อที่ใช้งาน แต่ค้นด้วยรหัสยังเจอ', () => {
  const rows = roster();
  rows[3].status = 'ลาออก';
  const { context, App } = load(rows);
  assert.strictEqual(vm.runInContext('STUDENTS_DATA.length', context), 59);
  assert.ok(!vm.runInContext('STUDENTS_DATA.some(s => s.student_id === "7000003")', context));
  const s = App.getStudentById('7000003');
  assert.ok(s && s.first_name === 'นักเรียน3', 'ยังหาชื่อของรายการเก่าได้');
  assert.strictEqual(s.status, 'ลาออก');
});

test('รายชื่อจากแคช/คลาวด์ที่ไม่มีช่องสถานะ ยังถูกกรองตามสถานะที่จำไว้', () => {
  const rows = roster();
  rows[5].status = 'ลาออก';
  const store = {};
  load(rows, store);                                   // ครั้งแรก: จำสถานะไว้ในเครื่อง
  assert.deepStrictEqual(JSON.parse(store.gooddeeds_student_status), { '7000005': 'ลาออก' });
  store.gooddeeds_cached_students = JSON.stringify(roster()); // แคชเก่าไม่มีสถานะ
  const { context } = load(roster(10), store);         // หน้าเว็บที่ยังไม่โหลดไฟล์เต็ม
  assert.ok(!vm.runInContext('STUDENTS_DATA.some(s => s.student_id === "7000005")', context));
});

test('apply_student_status.py ใส่/ล้างสถานะตามไฟล์ส่วนตัว และปฏิเสธสถานะที่ไม่รู้จัก', () => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'gd-status-'));
  fs.mkdirSync(path.join(tmp, 'scripts'));
  fs.mkdirSync(path.join(tmp, 'frontend/data'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'data/private'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'scripts/apply_student_status.py'), path.join(tmp, 'scripts/apply_student_status.py'));
  const js = path.join(tmp, 'frontend/data/students_data.js');
  const rows = roster(3);
  rows[2].status = 'ลาออก'; // เคยลาออก แต่ไม่อยู่ในไฟล์แล้ว → ต้องล้าง
  fs.writeFileSync(js, 'const STUDENTS_DATA = ' + JSON.stringify(rows, null, 2) + ';\n');
  const statusFile = path.join(tmp, 'data/private/student_status_2569.json');
  fs.writeFileSync(statusFile, JSON.stringify({ '7000001': { status: 'ลาออก' } }));
  execFileSync('python3', [path.join(tmp, 'scripts/apply_student_status.py')]);
  const out = JSON.parse(fs.readFileSync(js, 'utf8').match(/const STUDENTS_DATA = (\[[\s\S]*?\n\]);/)[1]);
  assert.strictEqual(out[1].status, 'ลาออก');
  assert.strictEqual(out[2].status, undefined);
  assert.strictEqual(out.length, 3, 'ไม่ลบใครออกจากไฟล์');
  fs.writeFileSync(statusFile, JSON.stringify({ '7000001': { status: 'หายไป' } }));
  assert.throws(() => execFileSync('python3', [path.join(tmp, 'scripts/apply_student_status.py')], { stdio: 'pipe' }));
});
