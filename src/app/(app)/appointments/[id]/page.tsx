import type { Metadata } from "next";
import { getPageUser, requireUser } from "@/app/_lib/session";
import { Aurora } from "@/components/brand";
import { AppointmentDetail } from "@/components/appointments/AppointmentDetail";
import { headers } from "next/headers";
import { clock } from "@/lib/shared/clock";
import { configuredAppOrigin, getEnv } from "@/lib/shared/env";
import { memberAppearance } from "@/lib/shared/member-color";
import { GuestAppointmentView } from "@/components/share/GuestAppointmentView";
import { loadAppointmentView } from "../_lib/load";
import AppointmentGone from "./not-found";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  // ชื่อนัดเป็นข้อมูลของสมาชิก: ไม่ล็อกอิน/ต้องเปลี่ยน PIN → title เริ่มต้น (หน้าเองจะ redirect)
  const user = await getPageUser().catch(() => null);
  if (!user || user.mustChangePin) return {};
  const { id } = await params;
  try {
    const view = await loadAppointmentView(id);
    return view ? { title: view.appointment.title } : { robots: { index: false, follow: false } }; // not-found: noindex เหมือน notFound() · ไม่มีชื่อนัด
  } catch {
    return {}; // 404/ผิดพลาดอื่น: ให้ตัวหน้าตัดสินเอง
  }
}

/** origin ของแอป (ไม่มี `/` ท้าย): ค่าที่ตั้งไว้ก่อน · dev ที่ไม่ตั้ง = origin ของ request */
async function appOrigin(): Promise<string> {
  const configured = configuredAppOrigin(getEnv());
  if (configured) return configured;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** รายละเอียดนัด (UX §9 W21) — โหลดฝั่งเซิร์ฟเวอร์ผ่าน service (สิทธิ์ตัดสินที่ service) */
export default async function AppointmentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  // P2: origin ของแอปไม่ขึ้นต่อข้อมูลนัด (ไม่ใช่ข้อมูลลับ) → คู่ขนานกับการโหลดนัด · สิทธิ์ตัดสินที่ loadAppointmentView เหมือนเดิม
  const [view, origin] = await Promise.all([loadAppointmentView(id), appOrigin()]);
  // นัดไม่มี/ไม่ใช่สมาชิก/id เพี้ยน → หน้า "นัดนี้ไม่อยู่แล้ว" ตัวเดิม · เรนเดอร์เองแทน notFound() (โยนใต้ loading.tsx ทำ Suspense boundary ล้ม → React #419 เป็นระยะ · ดู groups/_lib/load.ts)
  if (view === null) return <AppointmentGone />;
  if (view.viewerKind === "guest") {
    // R18 §S4: แขก — มุมมองแขก (ไม่มีลิงก์กลุ่ม/รายชื่อ/แก้ไข) · ข้อมูลที่แขกไม่ควรเห็นไม่ได้ถูกส่งมา
    return (
      <>
        <Aurora intensity="soft" />
        <GuestAppointmentView initial={view.appointment} nowMs={clock.now()} appOrigin={origin} />
      </>
    );
  }
  const appointment = view.appointment;
  return (
    <>
      <Aurora intensity="soft" />
      <AppointmentDetail
        initial={appointment}
        me={{ userId: user.id, displayName: user.displayName, ...(appointment.myAppearance ?? memberAppearance(appointment.groupId, user.id)) }}
        nowMs={clock.now()}
        appOrigin={origin}
      />
    </>
  );
}
