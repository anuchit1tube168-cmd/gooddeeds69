// ตรรกะล้วนของโปรแกรมเตือนรายคนทาง LINE OA (ไม่มีเบราว์เซอร์/เครือข่าย เพื่อทดสอบได้)
'use strict';

const SID = /^\d{7}$/;

// แปลงรายการความดีจาก /api/get_all_deeds เป็นชั่วโมงที่อนุมัติแล้วรายคน (เฉพาะช่วงวันที่ที่กำหนด)
function approvedHours(deeds, { from = '0000-00-00', to = '9999-99-99' } = {}) {
  const out = new Map();
  for (const d of Array.isArray(deeds) ? deeds : []) {
    if (!d || d.status !== 'approved') continue;
    const sid = String(d.studentId || d.student_id || '');
    const date = String(d.activityDate || '').slice(0, 10);
    if (!SID.test(sid) || date < from || date > to) continue;
    const h = Number(d.hours);
    if (!Number.isFinite(h) || h <= 0) continue;
    out.set(sid, (out.get(sid) || 0) + h);
  }
  return out;
}

// รายชื่อที่ยังไม่ถึงเกณฑ์ — ข้ามคนที่มีสถานะ (ลาออก/พ้นสภาพ/พักการศึกษา) และแถวที่ไม่มีชื่อ
function shortList(students, hours, { target = 25, cohorts = [] } = {}) {
  const rows = [];
  for (const s of Array.isArray(students) ? students : []) {
    const sid = String(s && s.student_id || '');
    if (!SID.test(sid) || s.status) continue;
    if (cohorts.length && !cohorts.includes(sid.slice(0, 2))) continue;
    const first = String(s.first_name || '').trim();
    if (!first) continue;
    const got = Math.round((hours.get(sid) || 0) * 10) / 10;
    if (got >= target) continue;
    const name = `${s.rank || 'นพอ.'}${first} ${String(s.last_name || '').trim()}`.trim();
    rows.push({ sid, name, hours: got, need: Math.round((target - got) * 10) / 10 });
  }
  return rows.sort((a, b) => a.sid.slice(0, 2).localeCompare(b.sid.slice(0, 2)) || a.hours - b.hours);
}

// เติมแม่แบบ {name} {sid} {hours} {need} {target} {deadline} {term} {signer}
function render(template, row, vars = {}) {
  const all = { ...vars, ...row };
  return String(template).replace(/\{(\w+)\}/g, (m, k) => (k in all ? String(all[k]) : m));
}

// ห้องแชตต้องเป็นของคนนี้จริง: ชื่อห้องใน LINE OA ตั้งไว้ขึ้นต้นด้วยรหัส 7 หลัก
function chatMatches(chatTitle, sid) {
  const m = String(chatTitle || '').trim().match(/^(\d{7})\b/);
  return !!m && m[1] === sid;
}

module.exports = { approvedHours, shortList, render, chatMatches };
