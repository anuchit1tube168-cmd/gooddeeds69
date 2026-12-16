#!/bin/bash
# ดับเบิลคลิกเพื่อเตือน นพอ. ที่ชั่วโมงความดียังไม่ถึงเกณฑ์ ทีละคนผ่านหน้าแชต LINE OA
# ขั้นแรกแสดงรายชื่อให้ตรวจ แล้วถามยืนยันก่อนส่ง (พิมพ์ "ส่ง")
cd "$(dirname "$0")/line-oa-remind" || exit 1
if [ ! -d node_modules/playwright-core ]; then
  echo "📦 ติดตั้งตัวควบคุมเบราว์เซอร์ (ครั้งแรกครั้งเดียว)..."
  npm install --no-audit --no-fund --silent || { echo "ติดตั้งไม่สำเร็จ"; read -r; exit 1; }
fi
node remind.cjs --send "$@"
echo; echo "กด Enter เพื่อปิดหน้าต่าง"; read -r
