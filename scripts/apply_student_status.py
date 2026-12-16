#!/usr/bin/env python3
"""ใส่สถานะนักเรียน (เช่น ลาออก) ลงในรายชื่อที่ขึ้นเว็บ frontend/data/students_data.js

รายชื่อผู้ลาออกเป็นข้อมูลส่วนบุคคล เก็บที่ data/private/student_status_2569.json (ไม่ขึ้น GitHub)
รูปแบบ: {"<รหัสนักเรียน 7 หลัก>": {"status": "ลาออก", "note": "..."}}
หน้าเว็บจะตัดคนที่มี status ออกจากรายชื่อ/สรุปชั่วโมง/การแจ้งเตือน แต่ข้อมูลความดีเดิมยังอยู่ครบ
รันซ้ำได้ (idempotent) — deploy.command เรียกทุกครั้งหลังตัดข้อมูลส่วนตัว
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATUS_FILE = ROOT / "data" / "private" / "student_status_2569.json"
TARGETS = [ROOT / "frontend" / "data" / "students_data.js", ROOT / "data" / "students_data.js"]
ALLOWED = {"ลาออก", "พ้นสภาพ", "พักการศึกษา"}


def load_status():
    if not STATUS_FILE.exists():
        return {}
    raw = json.loads(STATUS_FILE.read_text(encoding="utf-8"))
    out = {}
    for sid, v in raw.items():
        sid = str(sid).strip()
        st = str((v or {}).get("status", "")).strip()
        if not re.fullmatch(r"\d{7}", sid):
            sys.exit(f"รหัสนักเรียนไม่ถูกต้องใน {STATUS_FILE.name}: {sid}")
        if st not in ALLOWED:
            sys.exit(f"สถานะไม่รองรับ ({sid}): {st} — ใช้ได้: {', '.join(sorted(ALLOWED))}")
        out[sid] = st
    return out


def apply(path, status):
    text = path.read_text(encoding="utf-8")
    m = re.search(r"const STUDENTS_DATA = (\[.*?\n\]);", text, re.S)
    if not m:
        sys.exit(f"ไม่พบ STUDENTS_DATA ใน {path} — หยุดเพื่อไม่ให้ไฟล์เสีย")
    rows = json.loads(m.group(1))
    found = set()
    for r in rows:
        sid = str(r.get("student_id", ""))
        if sid in status:
            r["status"] = status[sid]
            found.add(sid)
        elif r.get("status") in ALLOWED:
            # เอาออกจากไฟล์สถานะแล้ว (เช่น กลับเข้าศึกษา) → ล้างสถานะ
            r.pop("status", None)
    new = text[:m.start(1)] + json.dumps(rows, ensure_ascii=False, indent=2) + text[m.end(1):]
    path.write_text(new, encoding="utf-8")
    return found


def main():
    status = load_status()
    for p in TARGETS:
        if not p.exists():
            continue
        found = apply(p, status)
        missing = set(status) - found
        print(f"✅ {p.relative_to(ROOT)}: ทำเครื่องหมาย {len(found)} คน" + (f" (ไม่พบในรายชื่อ {len(missing)} รหัส)" if missing else ""))


if __name__ == "__main__":
    main()
