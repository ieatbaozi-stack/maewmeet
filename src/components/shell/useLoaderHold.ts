"use client";

import { useEffect, useState } from "react";
import { clock } from "@/lib/shared/clock";

/** ค่าสำรองของ --loader-delay / --loader-hold (tokens.css) — ใช้เมื่ออ่าน CSS var ไม่ได้ (เช่น เทสต์/SSR) */
export const LOADER_DELAY_MS = 200;
export const LOADER_HOLD_MS = 200;

function cssMs(name: string, fallback: number): number {
  if (typeof document === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return fallback;
  return raw.endsWith("ms") ? n : raw.endsWith("s") ? n * 1000 : fallback;
}

/**
 * ล้วน: โหลดเริ่มที่ since จบที่ now — แมวโผล่ที่ since+delay · ถ้าจบหลังจุดนั้น (แมวเคยโผล่แล้ว) ให้ค้างจนถึง since+delay+hold
 * คืน epoch ms ที่ต้องค้างถึง หรือ 0 = ไม่ต้องค้าง (จบก่อน delay = ไม่เคยเห็นแมว จึงไม่มีอะไรให้แวบ)
 * เหตุผลของค่า (ตัดสินร่วมกับสเปก ux PERF_UX_LOADER §5): 200 ms = ต่ำกว่านี้คนรู้สึกว่า "ทันที" · 200 ms = ไม่ช้ากว่าก่อนแก้ (ขั้นต่ำเมื่อโชว์ 400 ms จากเริ่ม = delay 200 + hold 200)
 */
export function loaderHoldUntil(since: number, now: number, delay: number = LOADER_DELAY_MS, hold: number = LOADER_HOLD_MS): number {
  const shownAt = since + delay;
  if (now <= shownAt) return 0;
  const until = shownAt + hold;
  return now >= until ? 0 : until;
}

/**
 * true = ควรแสดงแมวโหลด: กำลังโหลด หรือเพิ่งโหลดเสร็จแต่แมวที่เคยโผล่ยังค้างไม่ครบ --loader-hold (L3 · เฉพาะจุดที่ client คุมการ unmount เอง)
 * เปลี่ยนสถานะระหว่าง render (รูปแบบ "ปรับ state ตาม prop" ของ React) จึงไม่เห็นเนื้อหาแวบเดียวก่อนกลับเป็นแมว
 * ส่วนดีเลย์ก่อนโผล่ทำด้วย CSS (.mm-loader เริ่ม opacity 0) — hook นี้แค่ไม่ถอดแมวออกเร็วเกินไป
 */
export function useLoaderHold(loading: boolean): boolean {
  const [s, setS] = useState(() => ({ loading, since: loading ? clock.now() : 0, until: 0 }));
  if (s.loading !== loading) {
    setS(
      loading
        ? { loading: true, since: clock.now(), until: 0 }
        : { loading: false, since: s.since, until: loaderHoldUntil(s.since, clock.now(), cssMs("--loader-delay", LOADER_DELAY_MS), cssMs("--loader-hold", LOADER_HOLD_MS)) },
    );
  }
  const until = s.until;
  useEffect(() => {
    if (until === 0) return;
    const id = setTimeout(() => setS((cur) => (cur.until === until ? { ...cur, until: 0 } : cur)), Math.max(0, until - clock.now()));
    return () => clearTimeout(id);
  }, [until]);
  return loading || until !== 0;
}
