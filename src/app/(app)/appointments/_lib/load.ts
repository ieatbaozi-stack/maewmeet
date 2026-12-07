// โหลดนัดฝั่งเซิร์ฟเวอร์ — เรียก service ตรง (authorize() บรรทัดแรกของ service ทำงานเหมือนผ่าน API)
// ไม่ใช่สมาชิก / ถูกลบออก / นัดไม่มี / id ผิดรูป → คืน null แล้วหน้าเรนเดอร์ not-found เอง (ไม่แยกจากไม่มีอยู่จริง)
import { cache } from "react";
import { z } from "zod";
import { dataCtx } from "@/lib/data/context";
import { getAppointment, getAppointmentForViewer, listGroupAppointments, type AppointmentViewDto } from "@/lib/data/services/appointments";
import type { AppointmentDetailDto } from "@/lib/data/serializers/appointments";
import type { AppointmentListDto } from "@/lib/data/services/appointments";
import { getRequestSession } from "@/lib/auth/page-session";
import { clock } from "@/lib/shared/clock";
import { AppError } from "@/lib/shared/errors";

async function scope() {
  const { req, actor } = await getRequestSession();
  return { actor, ctx: dataCtx(req, clock.now()) };
}

/** NOT_FOUND → null (หน้าเรนเดอร์หน้า not-found เอง — ไม่โยน notFound() ใต้ loading.tsx เพราะทำ Suspense boundary ล้มและเบราว์เซอร์รายงาน React #419 · ดู groups/_lib/load.ts) */
async function orNotFound<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") return null;
    throw e;
  }
}

const idSchema = z.uuid();

/** cache ต่อ request: generateMetadata + page อ่านครั้งเดียว */
export const loadAppointment = cache(async (id: string): Promise<AppointmentDetailDto | null> => {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return null;
  const { actor, ctx } = await scope();
  const r = await orNotFound(() => getAppointment(actor, parsed.data, ctx));
  return r === null ? null : r.appointment;
});

/**
 * R18 §S (ADR 0016 §4): มุมมองตามผู้ดู — สมาชิก = รายละเอียดเดิม · แขกที่มีผล = GuestAppointmentDto (ไม่มี groupId/รายชื่อ)
 * ไม่ใช่ทั้งสองแบบ → null (หน้าเรนเดอร์ not-found เอง) · cache ต่อ request (generateMetadata + page อ่านครั้งเดียว)
 */
export const loadAppointmentView = cache(async (id: string): Promise<AppointmentViewDto | null> => {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return null;
  const { actor, ctx } = await scope();
  return orNotFound(() => getAppointmentForViewer(actor, parsed.data, ctx));
});

/** หน้าแรกของ "กำลังจะถึง" ของกลุ่ม (หน้ารายการ) */
export async function loadGroupAppointments(gid: string): Promise<AppointmentListDto | null> {
  const parsed = idSchema.safeParse(gid);
  if (!parsed.success) return null;
  const { actor, ctx } = await scope();
  return orNotFound(() => listGroupAppointments(actor, parsed.data, { scope: "upcoming", limit: "50" }, ctx));
}
