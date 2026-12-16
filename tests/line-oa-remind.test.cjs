// โปรแกรมเตือนรายคนทาง LINE OA: คำนวณรายชื่อถูก, ข้ามผู้ลาออก, ส่งเฉพาะห้องที่รหัสตรง (ข้อมูลสังเคราะห์ 7000000+)
const test = require('node:test');
const assert = require('node:assert');
const { approvedHours, shortList, render, chatMatches } = require('../scripts/line-oa-remind/lib.cjs');

const deeds = [
  { studentId: '7000001', status: 'approved', hours: 20, activityDate: '2026-06-01' },
  { studentId: '7000001', status: 'approved', hours: 8, activityDate: '2026-04-30' }, // ก่อนช่วงที่นับ
  { studentId: '7000001', status: 'pending', hours: 8, activityDate: '2026-06-02' },  // ยังไม่อนุมัติ
  { studentId: '7000002', status: 'approved', hours: 25, activityDate: '2026-07-01' },
  { studentId: '7000003', status: 'rejected', hours: 30, activityDate: '2026-07-01' },
];
const students = [
  { student_id: '7000001', rank: 'นพอ.', first_name: 'หนึ่ง', last_name: 'ทดสอบ' },
  { student_id: '7000002', first_name: 'สอง', last_name: 'ทดสอบ' },
  { student_id: '7000003', first_name: 'สาม', last_name: 'ทดสอบ' },
  { student_id: '7000004', first_name: 'สี่', last_name: 'ทดสอบ', status: 'ลาออก' },
  { student_id: '7000005', first_name: '', last_name: '' },
];

test('นับเฉพาะที่อนุมัติในช่วงวันที่ และข้ามผู้ลาออก/แถวไม่มีชื่อ', () => {
  const rows = shortList(students, approvedHours(deeds, { from: '2026-05-01' }), { target: 25 });
  assert.deepStrictEqual(rows.map((r) => [r.sid, r.hours, r.need]), [['7000003', 0, 25], ['7000001', 20, 5]]);
  assert.strictEqual(rows.find((r) => r.sid === '7000001').name, 'นพอ.หนึ่ง ทดสอบ');
});

test('แม่แบบข้อความเติมค่าครบ และค่าที่ไม่รู้จักคงไว้', () => {
  assert.strictEqual(render('{name} ({sid}) ขาด {need}/{target} {x}', { name: 'ก', sid: '7000001', need: 5 }, { target: 25 }), 'ก (7000001) ขาด 5/25 {x}');
});

test('ส่งเฉพาะห้องที่ชื่อขึ้นต้นด้วยรหัสตรงตัว', () => {
  assert.ok(chatMatches('7000001 มิว', '7000001'));
  assert.ok(!chatMatches('7000011 มิว', '7000001'));
  assert.ok(!chatMatches('มิว 7000001', '7000001'));
  assert.ok(!chatMatches('', '7000001'));
});
