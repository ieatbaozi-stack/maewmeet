"use client";

import { useEffect } from "react";
import { useLinkStatus } from "next/link";

/**
 * F1: วางไว้ใน <Link> — ระหว่างรอหน้าใหม่ตั้ง html[data-nav-pending] ให้ CSS (globals.css) จาง <main> เดิมลง
 * ไม่ render อะไร และไม่เพิ่มเวลารอ (แค่สถานะ pending ของ Next) · ถอดออกเมื่อเสร็จ/ยกเลิก/ถอด component
 */
export function NavPending() {
  const { pending } = useLinkStatus();
  useEffect(() => {
    if (!pending) return;
    const root = document.documentElement;
    root.setAttribute("data-nav-pending", "");
    return () => root.removeAttribute("data-nav-pending");
  }, [pending]);
  return null;
}
