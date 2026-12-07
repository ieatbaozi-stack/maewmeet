// โหลดข้อมูลหน้ากลุ่มฝั่งเซิร์ฟเวอร์ — เรียก service ตรง (authorize() บรรทัดแรกของ service ยังทำงานเหมือนผ่าน API)
// สิทธิ์ตัดสินที่ service เสมอ: ไม่ใช่สมาชิก / กลุ่มไม่มี / ถูกลบ → NOT_FOUND → คืน null แล้วหน้าเรนเดอร์ not-found เอง (ไม่ยืนยันว่ากลุ่มมีอยู่)
import { cache } from "react";
import { dataCtx } from "@/lib/data/context";
import { getGroup, getGroupPage, groupParamsSchema, listMyGroups } from "@/lib/data/services/groups";
import type { AppointmentListDto } from "@/lib/data/services/appointments";
import { listInvites, listMyInvites } from "@/lib/data/services/invites";
import type { GroupDetailDto, GroupSummaryDto, InviteDto, PendingInviteDto } from "@/lib/data/serializers/groups";
import { getRequestSession } from "@/lib/auth/page-session";
import { clock } from "@/lib/shared/clock";
import { AppError } from "@/lib/shared/errors";

async function scope() {
  const { req, actor } = await getRequestSession();
  return { actor, ctx: dataCtx(req, clock.now()) };
}

/**
 * NOT_FOUND จาก service (รวมคนนอกกลุ่ม/กลุ่มที่ลบแล้ว) → null · อื่นๆ ปล่อยให้ error boundary
 * ทำไมคืน null ไม่ใช่ notFound(): หน้าอยู่ใต้ loading.tsx (streaming) — notFound() ที่โยนหลังโครงหน้าถูกส่งแล้วทำให้ Suspense boundary "ล้มฝั่งเซิร์ฟเวอร์"
 * (`<!--$!-->` + data-dgst=NEXT_HTTP_ERROR_FALLBACK;404) แล้วเบราว์เซอร์รายงาน React #419 เป็น pageerror เป็นระยะ (ขึ้นกับจังหวะ)
 * หน้าจึง "เรนเดอร์หน้า not-found เอง" เมื่อได้ null (เนื้อหา/สถานะเท่าเดิม — HTTP 200 ใต้ streaming อยู่แล้ว · ไม่มีข้อมูลกลุ่มใดๆ ในเนื้อหา)
 */
async function orNull<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") return null;
    throw e;
  }
}

/** gid ที่ไม่ใช่ uuid ก็คือ "ไม่มีหน้านี้" → null */
function validGid(gid: string): string | null {
  const parsed = groupParamsSchema.safeParse({ gid });
  return parsed.success ? parsed.data.gid : null;
}

export async function loadGroupsTab(): Promise<{ groups: GroupSummaryDto[]; invites: PendingInviteDto[] }> {
  const { actor, ctx } = await scope();
  const [{ groups }, { invites }] = await Promise.all([listMyGroups(actor, ctx), listMyInvites(actor, ctx)]);
  return { groups, invites };
}

/** cache ต่อ request: generateMetadata + page เรียกซ้ำได้โดยอ่าน DB/audit ครั้งเดียว */
export const loadGroup = cache(async (gid: string): Promise<GroupDetailDto | null> => {
  const id = validGid(gid);
  if (id === null) return null;
  const { actor, ctx } = await scope();
  const r = await orNull(() => getGroup(actor, id, ctx));
  return r === null ? null : r.group;
});

/**
 * R15b §3: หน้า /groups/[gid] (page + generateMetadata · cache ต่อ request) — ด่านกลุ่มครั้งเดียวได้ทั้งกลุ่มและนัดที่กำลังจะถึง 50 รายการ
 * upcoming = null เมื่อกลุ่มมีคนเดียว หรือโหลดรายการนัดไม่ได้ (หน้าไม่ล้ม — เหมือน loadGroupAppointments().catch(() => null) เดิม)
 */
export const loadGroupPage = cache(async (gid: string): Promise<{ group: GroupDetailDto; upcoming: AppointmentListDto | null } | null> => {
  const id = validGid(gid);
  if (id === null) return null;
  const { actor, ctx } = await scope();
  return orNull(() => getGroupPage(actor, id, { scope: "upcoming", limit: "50" }, ctx));
});

export async function loadGroupSettings(gid: string): Promise<{ group: GroupDetailDto; invites: InviteDto[] } | null> {
  const id = validGid(gid);
  if (id === null) return null;
  const { actor, ctx } = await scope();
  const g = await orNull(() => getGroup(actor, id, ctx));
  if (g === null) return null;
  const i = await orNull(() => listInvites(actor, id, ctx));
  if (i === null) return null;
  return { group: g.group, invites: i.invites };
}
