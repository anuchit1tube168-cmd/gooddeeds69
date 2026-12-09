/* ประกาศกำหนดส่งความดี — แสดงบนหน้าแดชบอร์ดและหน้าส่งความดี จนถึงวันที่ until แล้วหายเอง
   แก้ข้อความ/วันที่ได้ที่นี่ที่เดียว */
(function () {
  var NOTICE = {
    text: '📢 ขยายเวลาบันทึกความดี ภาค 1/2569 ถึงวันพุธที่ 16 ธ.ค. 2569 เวลา 23.59 น. — ลงพร้อมหลักฐาน ลงวันที่ตามจริง',
    until: '2026-12-16T23:59:59+07:00'
  };
  function show() {
    if (Date.now() > Date.parse(NOTICE.until)) return;
    var main = document.querySelector('main.main-content');
    if (!main || document.getElementById('gd-deadline-notice')) return;
    var el = document.createElement('div');
    el.id = 'gd-deadline-notice';
    el.setAttribute('role', 'status');
    el.style.cssText = 'margin:0 0 16px;padding:12px 16px;border-radius:12px;border:1px solid rgba(201,162,39,.55);background:rgba(201,162,39,.14);color:var(--text-primary,#1f2937);font-weight:700;line-height:1.5;font-size:.95rem';
    el.textContent = NOTICE.text;
    main.insertBefore(el, main.firstChild);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
})();
