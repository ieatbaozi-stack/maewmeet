// busy ของสมาชิกกลุ่ม = busy_block (ADR 0006) ∪ นัดที่ตอบ "ไป" จากทุกกลุ่ม (ADR 0009 §1–2) — ที่เดียวที่ปฏิทิน/วันว่าง/เตือนนัดทับใช้
//  - 2 แหล่ง (busy ฝั่งแชร์ + going[สมาชิก + แขก]) · เพดานแยกกัน · truncated = busyTruncated || goingTruncated
//  - Perf/UX P1: สมาชิก + busy ฝั่งแชร์ + going ของแขก ส่งใน db.batch เดียว ∥ going ของสมาชิก (คิวรี "vm" แยก — tests/appointments/r6d-query-count นับคิวรีนี้ผ่าน execute)
//    → 2 round trip ขนานกัน (เดิม 4) · ทุกคิวรีเป็นคิวรีเดิม ผลแปลงด้วยฟังก์ชันเดิม (ผลเท่าเดิมทุกไบต์)
//  - going → มุมมองตามชนิด (serializer) → รวมช่วงกลุ่มอื่นของคนเดียวกัน → BusyInput timed ให้ lib (คีย์ภายใน 'g:<ลำดับ>' ไม่ออกนอกเซิร์ฟเวอร์)
//  - วันท้องถิ่นของ going คำนวณด้วย toLocal ของ src/lib/calendar ใน tz กลุ่ม (กฎ 9) · lib commonFreeTime/membersBlockedDuring ไม่ต้องแก้
import { toLocal, type FreeTimeBusyInput } from '@/lib/calendar';
import type { DbOrTx } from '@/db/client';
import { goingBusyInGroupQuery, mergeGoingBusy, sharedBusyInGroupQuery, trimSharedBusy } from '@/lib/data/repos/busy';
import { guestGoingBusyInGroupQuery, guestGoingBusyRowsOf } from '@/lib/data/repos/appointment-guest';
import { membersOf, membersQuery, type MemberWithUser } from '@/lib/data/repos/group-member';
import { CALENDAR_MAX_ITEMS } from '@/lib/shared/limits';
import { readBatch } from '../batch';
import { compareBusyViews, mergeOtherGroupViews, toBusyForViewers, toGoingForViewers, type MemberBusyView } from '../serializers/busy';

/** ชิ้นเดียว: `input` = สิ่งที่ lib ใช้ (ภายใน) · `view` = สิ่งที่ส่งออก (ผ่าน serializer แล้ว) */
export type MemberBusyItem = { key: string; input: FreeTimeBusyInput; view: MemberBusyView };

/**
 * สมาชิกปัจจุบันทั้งกลุ่ม (= listMembers) + busy ทั้งหมดของพวกเขาที่ทับ [fromMs, toMs) เรียงตาม compareBusyViews
 * `excludeAppointmentId`: ตัดนัดนี้ (ของกลุ่มนี้เท่านั้น) ออกจาก going — ใช้ตอนเตือนนัดทับของนัดเดิม (ADR 0009 §4)
 * ผู้เรียกต้องผ่านด่านกลุ่มมาแล้ว (ทุกคิวรีในนี้อ่านข้อมูลของกลุ่ม — ห้ามเรียกก่อน authorize)
 */
export async function loadMembersAndBusy(
  db: DbOrTx,
  groupId: string,
  tz: string,
  fromMs: number,
  toMs: number,
  excludeAppointmentId?: string,
  /** เพดานแถวต่อแหล่ง (busy / going) — ปฏิทินที่ส่งรายการ = CALENDAR_MAX_ITEMS (ดีฟอลต์) · ทางคำนวณ = FREE_TIME_MAX_ITEMS (R14 B11) */
  max: number = CALENDAR_MAX_ITEMS,
): Promise<{ members: MemberWithUser[]; items: MemberBusyItem[]; truncated: boolean }> {
  const [[memberRows, sharedRows, guestRaw], goingRaw] = await Promise.all([
    readBatch(db, [membersQuery(db, groupId), sharedBusyInGroupQuery(db, groupId, fromMs, toMs, max + 1), guestGoingBusyInGroupQuery(db, groupId, fromMs, toMs, max + 1)] as const),
    goingBusyInGroupQuery(db, groupId, fromMs, toMs, max + 1, excludeAppointmentId),
  ]);
  const busy = trimSharedBusy(sharedRows, max);
  const going = mergeGoingBusy(goingRaw, guestGoingBusyRowsOf(guestRaw), max);
  const items: MemberBusyItem[] = busy.rows.map((r) => ({ key: r.id, input: r, view: toBusyForViewers(r) }));
  mergeOtherGroupViews(going.rows.map(toGoingForViewers)).forEach((view, i) => {
    const key = `g:${i}`;
    items.push({
      key,
      view,
      input: {
        id: key,
        userId: view.userId,
        allDay: false,
        startAt: view.startAt,
        endAt: view.endAt,
        localStartDate: toLocal(view.startAt, tz).date,
        localEndDate: toLocal(view.endAt - 1, tz).date,
      },
    });
  });
  items.sort((a, b) => compareBusyViews(a.view, b.view));
  return { members: membersOf(memberRows), items, truncated: busy.truncated || going.truncated };
}
