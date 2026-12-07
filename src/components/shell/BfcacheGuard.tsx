"use client";

import { useEffect } from "react";

/** pageshow ที่มาจาก bfcache (persisted) = เบราว์เซอร์คืนหน้าเก่าจากหน่วยความจำ โดยไม่ถามเซิร์ฟเวอร์ → ต้องโหลดใหม่ */
export function shouldReloadOnPageshow(e: { persisted?: boolean }): boolean {
  return e.persisted === true;
}

/**
 * ป้องกันหน้าของผู้ใช้เดิมถูกกู้คืนจาก bfcache หลังออกจากระบบ/ลบบัญชี (กดปุ่มย้อนกลับ) · โหลดใหม่ = เซิร์ฟเวอร์ตรวจ session อีกครั้ง (→ /login)
 * ไม่ render อะไร · โหลดปกติ persisted = false จึงไม่ทำอะไร · ไม่ใช้ inline script (CSP เดิม)
 */
export function BfcacheGuard() {
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (shouldReloadOnPageshow(e)) window.location.reload();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
  return null;
}
