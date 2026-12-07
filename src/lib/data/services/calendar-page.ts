// service: เปิดหน้า /calendar ในรอบเดียว (Perf/UX P2 · PERF_UX_CONTRACT §3) — รายชื่อกลุ่มของฉัน ∥ ด่านกลุ่มของกลุ่มที่ "น่าจะ" ถูกเลือก
//
// เดิม (loader ของหน้า): listMyGroups → chooseCalendarGroup → openGroupCalendar/openGroupAvailability = 2 round trip ต่อกัน
// ใหม่: กลุ่มที่ถูกเลือกเกือบทุกครั้งเดาได้ก่อนรู้รายชื่อ (?g= ถ้าเป็น uuid · ไม่งั้นคุกกี้ mm_group) → เปิดด่านกลุ่มนั้นพร้อม listMyGroups
//  - ผลสุดท้ายเลือกด้วย chooseCalendarGroup ตัวเดิม (ADR 0009 §5) จากรายชื่อกลุ่มจริงเสมอ — ด่านที่เดาไว้ถูกใช้ก็ต่อเมื่อ gid ตรงกับที่เลือกจริง
//  - เดาผิด (?g= ไม่ใช่กลุ่มของฉัน · คุกกี้ค้าง) → ทิ้งผลที่เดา แล้วเปิดด่านของกลุ่มที่เลือกจริงตามลำดับเดิม (ช้าเท่าเดิม ไม่ผิด)
//  - ความปลอดภัย: การเปิดที่เดา = openGroupCalendar/openGroupAvailability ตัวเดียวกับทางปกติ — loadGroupCtx (กลุ่ม + role ใน query เดียว) → authorize ก่อนคืนอะไร
//    ไม่อ่านข้อมูลอื่นของกลุ่ม (สมาชิก/busy อ่านใน load() หลังเลือกแล้วเท่านั้น) · ไม่มี audit ตอนเปิด (audit ของ SA อยู่ใน load) · ผลที่ทิ้งไม่ถูกส่งออก/ไม่ log
//    ผู้ใช้เรียก GET /api/groups/:gid/calendar ด้วย gid เดียวกันได้อยู่แล้ว → ไม่เปิดช่องใหม่ (NOT_FOUND เท่ากันทุกกรณี)
//  - handle ผูกกับ request เดียว — ห้ามเก็บข้าม request
import { z } from 'zod';
import { authorize } from '@/lib/rbac/can';
import type { Actor } from '@/lib/rbac/types';
import { chooseCalendarGroup, parseCurrentGroupCookie, type CalendarGroupChoice } from '@/lib/shared/current-group-cookie';
import type { DataCtx } from '../context';
import type { GroupSummaryDto } from '../serializers/groups';
import { openGroupAvailability, type GroupAvailabilityHandle } from './availability';
import { openGroupCalendar, type GroupCalendarHandle } from './calendar';
import { listMyGroups } from './groups';

/** ผลการเปิดด่านกลุ่ม — `error` = สิ่งที่ openGroup* โยน (ผู้เรียกจัดการ NOT_FOUND → "gone" / อื่น ๆ โยนต่อ เหมือนเดิม) */
export type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };

export type CalendarPageOpen<H> =
  | { kind: 'no-group' }
  | {
      kind: 'ready';
      groups: GroupSummaryDto[];
      /** = chooseCalendarGroup(groups.map(id), g, rawCookie) */
      choice: CalendarGroupChoice;
      /** ด่านกลุ่มของ choice.gid */
      handle: Settled<H>;
    };

const uuid = z.uuid();

const settle = <T>(p: Promise<T>): Promise<Settled<T>> => p.then((value) => ({ ok: true as const, value }), (error: unknown) => ({ ok: false as const, error }));

/** gid ที่น่าจะถูกเลือก: ?g= (ไม่ว่าง) ไม่งั้นคุกกี้ที่เป็น uuid · ไม่มี → null (ไม่เดา — กลุ่มแรกรู้ได้หลังมีรายชื่อเท่านั้น) */
function likelyGid(g: string | undefined, rawCookie: string | null | undefined): string | null {
  if (g !== undefined && g !== '') return g;
  return parseCurrentGroupCookie(rawCookie);
}

async function openCalendarPageWith<H>(
  actor: Actor,
  input: { g?: string | undefined; rawCookie: string | null | undefined },
  ctx: DataCtx,
  open: (gid: string) => Promise<H>,
): Promise<CalendarPageOpen<H>> {
  const guess = likelyGid(input.g, input.rawCookie);
  // ?g= ที่ไม่ใช่ uuid → ไม่ใช่กลุ่มของใคร (ด่านจะตอบ NOT_FOUND อยู่แล้ว) — ไม่ต้องเปิดล่วงหน้า
  const early = guess !== null && uuid.safeParse(guess).success ? settle(open(guess)) : null;
  const { groups } = await listMyGroups(actor, ctx);
  if (groups.length === 0) return { kind: 'no-group' };
  const choice = chooseCalendarGroup(
    groups.map((x) => x.id),
    input.g,
    input.rawCookie,
  );
  const handle = early !== null && choice.gid === guess ? await early : await settle(open(choice.gid));
  return { kind: 'ready', groups, choice, handle };
}

/** มุมมองเดือน/วัน/ของฉัน (ด่าน group.calendar.view) — เท่ากับ listMyGroups → chooseCalendarGroup → openGroupCalendar(choice.gid) */
export async function openCalendarPage(actor: Actor, input: { g?: string | undefined; rawCookie: string | null | undefined }, ctx: DataCtx): Promise<CalendarPageOpen<GroupCalendarHandle>> {
  // ด่านบัญชี/สิทธิ์ของ listMyGroups ก่อนแตะ DB ใด ๆ (รวมการเปิดที่เดา) — ลำดับ "ตรวจก่อน อ่านทีหลัง" เท่าเดิม (listMyGroups/openGroupCalendar ตรวจของตัวเองซ้ำอีกชั้น)
  authorize(actor, 'group.list.mine', { type: 'none' });
  return openCalendarPageWith(actor, input, ctx, (gid) => openGroupCalendar(actor, gid, ctx));
}

/** มุมมองว่างตรงกัน (ด่าน group.availability.view) — เท่ากับ listMyGroups → chooseCalendarGroup → openGroupAvailability(choice.gid) */
export async function openAvailabilityPage(actor: Actor, input: { g?: string | undefined; rawCookie: string | null | undefined }, ctx: DataCtx): Promise<CalendarPageOpen<GroupAvailabilityHandle>> {
  // ด่านเดียวกับ openCalendarPage (ก่อนแตะ DB ใด ๆ)
  authorize(actor, 'group.list.mine', { type: 'none' });
  return openCalendarPageWith(actor, input, ctx, (gid) => openGroupAvailability(actor, gid, ctx));
}
