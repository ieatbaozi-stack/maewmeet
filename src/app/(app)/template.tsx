import { ViewTransition, type ReactNode } from "react";
import { headers } from "next/headers";
import { isWebKitUA } from "./_lib/webkit";

/**
 * F1: สลับหน้าแบบนุ่ม — template ถูกสร้างใหม่ทุกครั้งที่เปลี่ยนหน้า (layout คงอยู่) · TabBar อยู่ใน layout จึงไม่ถูกแตะ
 * - เบราว์เซอร์ทั่วไป: crossfade (หน้าเก่าจางออก + หน้าใหม่จางเข้า) ด้วย React <ViewTransition> (เอกสาร Next 01-app/02-guides/view-transitions.md · ไม่ต้องเปิด flag)
 *   exit/enter = สลับหน้า · update = loading.tsx (แมว) ถูกแทนด้วยเนื้อหาจริง · default="none" ไม่ให้แอนิเมชันมั่วตอน router.refresh() · เวลา/คีย์เฟรมอยู่ท้าย globals.css
 *   ไม่รองรับ View Transitions = เปลี่ยนหน้าปกติ ไม่พัง
 * - WebKit (Safari/iOS): ViewTransition ทำให้ WebKit crash (ดู _lib/webkit.ts) → ใช้ CSS fade-in ที่ wrapper (.mm-fade ใน globals.css) แทน
 */
export default async function AppTemplate({ children }: { children: ReactNode }) {
  const webkit = isWebKitUA((await headers()).get("user-agent"));
  if (webkit) return <div className="mm-fade">{children}</div>;
  return (
    <ViewTransition enter="mm-vt-in" exit="mm-vt-out" update="mm-vt-in" default="none">
      {children}
    </ViewTransition>
  );
}
