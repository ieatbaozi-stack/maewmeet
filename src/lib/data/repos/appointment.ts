// repo: appointment + appointment_rsvp — U10/U11 · query ล้วน ไม่รู้จัก actor · เวลา = now ที่ผู้เรียก inject
// การเขียนที่แข่งกันได้เป็นคำสั่ง SQL เดียวที่มีเงื่อนไขในตัว (ไม่มี check-then-act):
//   - สร้างนัด: INSERT … SELECT … WHERE (กลุ่มยังอยู่ AND ผู้สร้างยังถือ role เดิม AND นัด active ที่ยังไม่จบ < cap)
//   - แก้นัด: UPDATE … WHERE (active AND กลุ่มยังอยู่ AND ผู้แก้ยังถือ role เดิม AND (ไม่เพิ่มจำนวนที่นับ OR ยังมีที่ว่าง))
//   - ยกเลิก: UPDATE … WHERE status = 'active' AND …
//   - RSVP: INSERT … SELECT … ON CONFLICT DO UPDATE (เปิดเฉพาะนัด active ที่ยังไม่จบ + ผู้ตอบยังเป็นสมาชิก)
// "นัดที่ยังนับเพดาน/ยังเป็น upcoming" = status active AND end_at > now (นัดที่กำลังเกิดอยู่ยังไม่ถือว่าผ่านไป)
import { and, asc, desc, eq, gt, inArray, lte, sql, type SQL } from 'drizzle-orm';
import { appointment, appointmentRsvp, groupMember, groups, user } from '@/db/schema';
import type { DbOrTx } from '@/db/client';
import { actorGuardClause, type ActorGuard, type MemberWithUser } from './group-member';
import type { GroupRole } from './group';
import { DAY_MS } from '@/lib/shared/clock';

export type AppointmentRow = typeof appointment.$inferSelect;
export type RsvpResponse = (typeof appointmentRsvp.$inferSelect)['response'];

/** ฟิลด์ที่ผู้ใช้กำหนดได้ (ผ่านการตรวจ/normalize ของ service แล้ว) */
export type AppointmentWrite = {
  title: string;
  description: string | null;
  placeName: string | null;
  lat: number | null;
  lng: number | null;
  mapUrl: string | null;
  startAt: number;
  endAt: number;
  tz: string;
  localDate: string;
};

const groupAlive = (groupId: string) => sql`EXISTS (SELECT 1 FROM groups WHERE id = ${groupId} AND deleted_at IS NULL)`;

/** จำนวนนัดที่นับเพดานของกลุ่ม (active AND ยังไม่จบ) */
export async function countActiveFutureAppointments(db: DbOrTx, groupId: string, now: number): Promise<number> {
  const rows = await db.all<{ n: number }>(
    sql`SELECT count(*) AS n FROM appointment WHERE group_id = ${groupId} AND status = 'active' AND end_at > ${now}`,
  );
  return Number(rows[0]?.n ?? 0);
}

/** นัดที่สร้างในกลุ่มภายใน 24 ชม.ล่าสุด รวมที่ยกเลิกแล้ว */
export async function countCreatedLastDay(db: DbOrTx, groupId: string, now: number): Promise<number> {
  const rows = await db.all<{ n: number }>(sql`SELECT count(*) AS n FROM appointment WHERE group_id = ${groupId} AND created_at > ${now - DAY_MS}`);
  return Number(rows[0]?.n ?? 0);
}

/**
 * สร้างนัดถ้า: กลุ่มยังไม่ถูกลบ + ผู้สร้างยังถือ role เดิม (ActorGuard) + นัด active ที่ยังไม่จบในกลุ่ม < cap + นัดที่สร้างใน 24 ชม.ล่าสุด (รวมที่ยกเลิก) < dailyCap — คำสั่งเดียวอะตอมมิก
 * คืน null = ถูกปฏิเสธ (ผู้เรียกวินิจฉัยต่อด้วยการอ่าน — ไม่มีผลต่อความปลอดภัย)
 */
export async function insertAppointmentIfUnderCap(
  db: DbOrTx,
  input: AppointmentWrite & { id: string; groupId: string; createdBy: string; cap: number; dailyCap: number },
  guard: ActorGuard,
  now: number,
): Promise<AppointmentRow | null> {
  const rows = await db.all<{ id: string }>(sql`
    INSERT INTO appointment (id, group_id, title, description, place_name, lat, lng, map_url, start_at, end_at, tz, local_date, status, created_by, created_at, updated_at, scheduled_at)
    SELECT ${input.id}, ${input.groupId}, ${input.title}, ${input.description}, ${input.placeName}, ${input.lat}, ${input.lng}, ${input.mapUrl},
           ${input.startAt}, ${input.endAt}, ${input.tz}, ${input.localDate}, 'active', ${input.createdBy}, ${now}, ${now}, ${now}
    WHERE ${groupAlive(input.groupId)}
      AND EXISTS (SELECT 1 FROM user WHERE id = ${input.createdBy} AND status = 'active')
      AND ${actorGuardClause(input.groupId, guard)}
      AND (SELECT count(*) FROM appointment WHERE group_id = ${input.groupId} AND status = 'active' AND end_at > ${now}) < ${input.cap}
      AND (SELECT count(*) FROM appointment WHERE group_id = ${input.groupId} AND created_at > ${now - DAY_MS}) < ${input.dailyCap}
    RETURNING id`);
  if (rows.length !== 1) return null;
  return findAppointmentById(db, input.id);
}

export async function findAppointmentById(db: DbOrTx, id: string): Promise<AppointmentRow | null> {
  const rows = await db.select().from(appointment).where(eq(appointment.id, id)).limit(1);
  return rows[0] ?? null;
}

export type AppointmentAccessRow = {
  appointment: AppointmentRow;
  groupName: string;
  /** R15: groups.icon ดิบ (serializer normalize) */
  groupIcon: string | null;
  groupDeleted: boolean;
  /** role ของผู้ดูในกลุ่ม · null = ไม่ใช่สมาชิก */
  role: GroupRole | null;
  /**
   * R15b §3: ผู้สร้างนัดยังเป็นสมาชิกของกลุ่มนี้และบัญชี active (กติกาเดียวกับ listActiveMemberIds) — ใช้เลือกผู้รับแจ้ง rsvp_changed เท่านั้น
   * อ่านพร้อมด่านสิทธิ์ (ก่อน transaction ของ RSVP) · ผู้สร้างออกจากกลุ่มระหว่างนั้น → แถวแจ้งเตือนที่เขียนไปถูกซ่อนตอนอ่านอยู่แล้ว (visibleToOwner)
   */
  creatorActive: boolean;
  /** R18 §S (ADR 0016 §5.1): ผู้ดูมีแถว appointment_guest ที่มีผล (removed_at IS NULL) ของนัดนี้ — มากับ query เดียวกัน (+0 query) */
  isGuest: boolean;
  /**
   * R18 §S perf (r7-baseline): แขกที่มีผล + ลิงก์ที่ยังไม่ถูกยกเลิก ของนัดนี้ — มากับ query เดียวกันเมื่อผู้เรียกขอ (`withShare`) · ไม่ขอ = undefined
   * ใช้เฉพาะหลัง authorize ผ่านแล้ว (รายละเอียดนัดของสมาชิก) · ผู้เรียกเรียงเอง
   */
  share?: { guests: AccessGuestRow[]; links: AccessLinkRow[] };
};

export type AccessGuestRow = { userId: string; displayName: string; response: RsvpResponse | null; invitedBy: string | null; joinedAt: number };
export type AccessLinkRow = { id: string; appointmentId: string; createdBy: string; createdAt: number; guestsJoined: number };

const parseJsonArray = <T>(raw: unknown): T[] => {
  if (typeof raw !== 'string') return [];
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
};

/** นัด + กลุ่ม + role ของ user ในกลุ่ม + ผู้สร้างยัง active (R15b) + ผู้ดูเป็นแขก (R18) ใน query เดียว (policy-context) · ไม่มีนัด = null */
export async function findAppointmentAccess(db: DbOrTx, id: string, userId: string, opts: { withShare?: boolean } = {}): Promise<AppointmentAccessRow | null> {
  const creatorActive = sql<number>`EXISTS (SELECT 1 FROM group_member cm JOIN user cu ON cu.id = cm.user_id
    WHERE cm.group_id = ${appointment.groupId} AND cm.user_id = ${appointment.createdBy} AND cu.status = 'active')`;
  const isGuest = sql<number>`EXISTS (SELECT 1 FROM appointment_guest ag WHERE ag.appointment_id = ${appointment.id} AND ag.user_id = ${userId} AND ag.removed_at IS NULL)`;
  // R18 §S: แขก/ลิงก์เป็น JSON ใน query เดียวกัน (ไม่มี UNION — ไม่ปนกับตัวนับ R6D) · ไม่ขอ = NULL ไม่แตะตาราง
  const guestsJson = opts.withShare
    ? sql<string | null>`(SELECT json_group_array(json_object('userId', sg.user_id, 'displayName', su.display_name, 'response', sg.response, 'invitedBy', sg.invited_by, 'joinedAt', sg.joined_at))
        FROM appointment_guest sg JOIN "user" su ON su.id = sg.user_id WHERE sg.appointment_id = ${appointment.id} AND sg.removed_at IS NULL)`
    : sql<string | null>`NULL`;
  const linksJson = opts.withShare
    ? sql<string | null>`(SELECT json_group_array(json_object('id', sl.id, 'appointmentId', sl.appointment_id, 'createdBy', sl.created_by, 'createdAt', sl.created_at,
          'guestsJoined', (SELECT count(*) FROM appointment_guest slg WHERE slg.link_id = sl.id AND slg.removed_at IS NULL)))
        FROM appointment_share_link sl WHERE sl.appointment_id = ${appointment.id} AND sl.revoked_at IS NULL)`
    : sql<string | null>`NULL`;
  const rows = await db
    .select({ a: appointment, groupName: groups.name, groupIcon: groups.icon, deletedAt: groups.deletedAt, role: groupMember.role, creatorActive, isGuest, guestsJson, linksJson })
    .from(appointment)
    .innerJoin(groups, eq(groups.id, appointment.groupId))
    .leftJoin(groupMember, and(eq(groupMember.groupId, appointment.groupId), eq(groupMember.userId, userId)))
    .where(eq(appointment.id, id))
    .limit(1);
  const r = rows[0];
  return r
    ? {
        appointment: r.a,
        groupName: r.groupName,
        groupIcon: r.groupIcon,
        groupDeleted: r.deletedAt !== null,
        role: r.role,
        creatorActive: Number(r.creatorActive) === 1,
        isGuest: Number(r.isGuest) === 1,
        ...(opts.withShare
          ? {
              share: {
                guests: parseJsonArray<AccessGuestRow>(r.guestsJson).sort((x, y) => x.joinedAt - y.joinedAt || (x.userId < y.userId ? -1 : x.userId > y.userId ? 1 : 0)),
                links: parseJsonArray<AccessLinkRow>(r.linksJson).sort((x, y) => x.createdAt - y.createdAt || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0)),
              },
            }
          : {}),
      }
    : null;
}

/** ฟิลด์ที่แก้ได้ (ส่งเฉพาะที่เปลี่ยน) — เวลา 3 ตัวไปด้วยกันเสมอ */
export type AppointmentPatch = Partial<Omit<AppointmentWrite, 'startAt' | 'endAt' | 'tz' | 'localDate'>> &
  Partial<Pick<AppointmentWrite, 'startAt' | 'endAt' | 'tz' | 'localDate'>>;

/**
 * แก้นัด (เฉพาะ active + ยังไม่จบ + กลุ่มยังอยู่ + ผู้แก้ยังถือ role เดิม) — คำสั่งเดียว
 * เพดาน: ถ้านัดเดิมไม่ถูกนับ (end_at <= now) แต่ค่าใหม่ถูกนับ (ย้ายเข้าอนาคต) ต้องมีที่ว่าง: นัดอื่นที่นับ < cap ·
 * นัดเดิมถูกนับอยู่แล้ว หรือค่าใหม่ไม่ถูกนับ ไม่เพิ่มจำนวน → ไม่ตรวจ
 * คืน null = ไม่มี/ไม่ active/กลุ่มถูกลบ/ผู้แก้ไม่ถือ role เดิม/เต็มเพดาน (ผู้เรียกวินิจฉัยต่อ)
 */
export async function updateAppointmentGuarded(
  db: DbOrTx,
  input: { id: string; groupId: string; patch: AppointmentPatch; cap: number },
  guard: ActorGuard,
  now: number,
): Promise<AppointmentRow | null> {
  const p = input.patch;
  const set: Partial<Omit<typeof appointment.$inferInsert, 'scheduledAt'>> & { scheduledAt?: SQL } = { updatedAt: now };
  if (p.title !== undefined) set.title = p.title;
  if (p.description !== undefined) set.description = p.description;
  if (p.placeName !== undefined) set.placeName = p.placeName;
  if (p.lat !== undefined) set.lat = p.lat;
  if (p.lng !== undefined) set.lng = p.lng;
  if (p.mapUrl !== undefined) set.mapUrl = p.mapUrl;
  if (p.startAt !== undefined) {
    set.startAt = p.startAt;
    // R10 §4: อัปเดตเฉพาะเมื่อ startAt เปลี่ยนจริง — ตัดสินในคำสั่งเดียวกับการแก้ (ค่าเก่าอ่านจากแถว)
    set.scheduledAt = sql`CASE WHEN ${appointment.startAt} <> ${p.startAt} THEN ${now} ELSE ${appointment.scheduledAt} END`;
  }
  if (p.endAt !== undefined) set.endAt = p.endAt;
  if (p.tz !== undefined) set.tz = p.tz;
  if (p.localDate !== undefined) set.localDate = p.localDate;

  const newEnd = p.endAt === undefined ? sql`${appointment.endAt}` : sql`${p.endAt}`;
  const rows = await db
    .update(appointment)
    .set(set)
    .where(
      and(
        eq(appointment.id, input.id),
        eq(appointment.groupId, input.groupId),
        eq(appointment.status, 'active'),
        gt(appointment.endAt, now), // นัดที่จบแล้วแก้ไม่ได้ (QA L1)
        groupAlive(input.groupId),
        actorGuardClause(input.groupId, guard),
        sql`(${appointment.endAt} > ${now} OR ${newEnd} <= ${now} OR (SELECT count(*) FROM appointment o WHERE o.group_id = ${input.groupId} AND o.status = 'active' AND o.end_at > ${now} AND o.id <> ${input.id}) < ${input.cap})`,
      ),
    )
    .returning();
  return rows[0] ?? null;
}

/** ยกเลิก (เก็บแถว) — เฉพาะ active + ยังไม่จบ + กลุ่มยังอยู่ + ผู้ยกเลิกยังถือ role เดิม · คืน null = ไม่ผ่านเงื่อนไข */
export async function cancelAppointmentGuarded(
  db: DbOrTx,
  input: { id: string; groupId: string; cancelledBy: string },
  guard: ActorGuard,
  now: number,
): Promise<AppointmentRow | null> {
  const rows = await db
    .update(appointment)
    .set({ status: 'cancelled', cancelledAt: now, cancelledBy: input.cancelledBy, updatedAt: now })
    .where(
      and(
        eq(appointment.id, input.id),
        eq(appointment.groupId, input.groupId),
        eq(appointment.status, 'active'),
        gt(appointment.endAt, now), // นัดที่จบแล้วยกเลิกไม่ได้ (QA L1)
        groupAlive(input.groupId),
        actorGuardClause(input.groupId, guard),
      ),
    )
    .returning();
  return rows[0] ?? null;
}

// ───────── รายการ ─────────
export type AppointmentScope = 'upcoming' | 'past' | 'all';
export type AppointmentCursor = { startAt: number; id: string };

/** แถวรายการ + "ผู้ดูตอบ going นัดนี้" (R7 B-4: ให้ service เริ่มคิวรีคำมั่นของฉันได้โดยไม่รอ listCurrentRsvps) */
export type ListedAppointment = { row: AppointmentRow; viewerGoing: boolean; /** R18 §S perf: ผู้ดูมีแถวแขกที่มีผลอย่างน้อย 1 แถว (เฉพาะ listMyUpcomingAppointmentRows) */ viewerHasGuestRows?: boolean };

/**
 * ผู้ดูตอบ going นัดแถวนี้ ตามกติกาเดียวกับ listCurrentRsvps (ADR 0009 §1): เป็นสมาชิกปัจจุบันของกลุ่มของนัด และ updated_at >= joined_at
 * อ้าง appointment.id / appointment.group_id ด้วยชื่อตารางตรง ๆ (คิวรีภายนอกต้อง FROM/JOIN appointment โดยไม่ตั้ง alias)
 */
const viewerGoing = (viewerId: string) =>
  sql<number>`EXISTS (SELECT 1 FROM appointment_rsvp vg_r JOIN group_member vg_m ON vg_m.group_id = appointment.group_id AND vg_m.user_id = vg_r.user_id AND vg_r.updated_at >= vg_m.joined_at WHERE vg_r.appointment_id = appointment.id AND vg_r.user_id = ${viewerId} AND vg_r.response = 'going')`;

/**
 * นัดของกลุ่ม (ผู้เรียกผ่านด่านกลุ่มมาแล้ว) — keyset (start_at, id) · ขอ limit+1 เพื่อรู้ว่ามีหน้าถัดไป
 *   upcoming: end_at > now (รวมที่ยกเลิก — แสดงสถานะ) เรียงเริ่มเร็วสุดก่อน · past: end_at <= now ใหม่สุดก่อน · all: ทั้งหมด ใหม่สุดก่อน
 */
export async function listGroupAppointmentRows(
  db: DbOrTx,
  groupId: string,
  q: { scope: AppointmentScope; now: number; limit: number; cursor: AppointmentCursor | null; viewerId: string },
): Promise<ListedAppointment[]> {
  const asc_ = q.scope === 'upcoming';
  const conds: SQL[] = [eq(appointment.groupId, groupId)];
  if (q.scope === 'upcoming') conds.push(gt(appointment.endAt, q.now));
  if (q.scope === 'past') conds.push(lte(appointment.endAt, q.now));
  if (q.cursor) {
    conds.push(
      asc_
        ? sql`(${appointment.startAt}, ${appointment.id}) > (${q.cursor.startAt}, ${q.cursor.id})`
        : sql`(${appointment.startAt}, ${appointment.id}) < (${q.cursor.startAt}, ${q.cursor.id})`,
    );
  }
  const rows = await db
    .select({ a: appointment, going: viewerGoing(q.viewerId) })
    .from(appointment)
    .where(and(...conds))
    .orderBy(...(asc_ ? [asc(appointment.startAt), asc(appointment.id)] : [desc(appointment.startAt), desc(appointment.id)]))
    .limit(q.limit);
  return rows.map((r) => ({ row: r.a, viewerGoing: Number(r.going) === 1 }));
}

/**
 * นัด active ที่ยังไม่จบ ข้ามทุกกลุ่มที่ฉันเป็นสมาชิก (กลุ่มที่ลบแล้วไม่รวม) เรียงเริ่มเร็วสุดก่อน
 * `onlyGoing` (R6D แท็บ "ของฉัน"): เฉพาะนัดที่ฉันตอบ going ตามกติกา ADR 0009 §1 (updated_at >= joined_at ของสมาชิกภาพปัจจุบัน) — กรองในคิวรีเดิม (+0 query)
 */
export async function listMyUpcomingAppointmentRows(db: DbOrTx, userId: string, now: number, limit: number, opts: { onlyGoing?: boolean } = {}): Promise<ListedAppointment[]> {
  const conds: SQL[] = [eq(groupMember.userId, userId), eq(appointment.status, 'active'), gt(appointment.endAt, now)];
  if (opts.onlyGoing) {
    conds.push(sql`EXISTS (SELECT 1 FROM appointment_rsvp r WHERE r.appointment_id = ${appointment.id} AND r.user_id = ${userId} AND r.response = 'going' AND r.updated_at >= ${groupMember.joinedAt})`);
  }
  // R18 §S perf: ธงราคาถูก (index appointment_guest_user_idx) — ไม่มีแถวแขก → service ไม่ต้องยิงคิวรีนัดแขก
  const hasGuest = sql<number>`EXISTS (SELECT 1 FROM appointment_guest hg WHERE hg.user_id = ${userId} AND hg.removed_at IS NULL)`;
  const rows = await db
    .select({ a: appointment, going: viewerGoing(userId), hasGuest })
    .from(groupMember)
    .innerJoin(groups, and(eq(groups.id, groupMember.groupId), sql`${groups.deletedAt} IS NULL`))
    .innerJoin(appointment, eq(appointment.groupId, groupMember.groupId))
    .where(and(...conds))
    .orderBy(asc(appointment.startAt), asc(appointment.id))
    .limit(limit);
  return rows.map((r) => ({ row: r.a, viewerGoing: Number(r.going) === 1, viewerHasGuestRows: Number(r.hasGuest) === 1 }));
}

export type GroupNameCount = { name: string; icon: string | null; memberCount: number };

/**
 * R7 B-4: ชื่อกลุ่ม + จำนวนสมาชิกปัจจุบัน ใน query เดียว (เดิม groupNames ∥ memberCountsByGroup) · กลุ่มที่ไม่มีอยู่ไม่อยู่ใน Map
 * ไม่กรองกลุ่มที่ลบ (เหมือนเดิม — ผู้เรียกส่งเฉพาะกลุ่มของแถวนัดที่อ่านมาแล้ว) · กลุ่มไม่มีสมาชิก → 0
 */
export async function groupNamesAndMemberCounts(db: DbOrTx, groupIds: string[]): Promise<Map<string, GroupNameCount>> {
  if (groupIds.length === 0) return new Map();
  return groupNameCountsOf(await groupNamesAndMemberCountsQuery(db, groupIds));
}

/** Perf/UX P1: คิวรีของ groupNamesAndMemberCounts แบบยังไม่รัน (ใส่ใน db.batch ได้) — groupIds ต้องไม่ว่าง · แปลงผลด้วย groupNameCountsOf */
export function groupNamesAndMemberCountsQuery(db: DbOrTx, groupIds: string[]) {
  return db
    .select({ id: groups.id, name: groups.name, icon: groups.icon, n: sql<number>`(SELECT count(*) FROM group_member gm WHERE gm.group_id = groups.id)` })
    .from(groups)
    .where(inArray(groups.id, groupIds));
}

export const groupNameCountsOf = (rows: readonly { id: string; name: string; icon: string | null; n: number }[]): Map<string, GroupNameCount> =>
  new Map(rows.map((r) => [r.id, { name: r.name, icon: r.icon, memberCount: Number(r.n) }]));

export type MemberName = { groupId: string; userId: string; displayName: string; colorSlot: number | null; shapeSlot: number | null };

/** สมาชิกปัจจุบันของกลุ่มที่ระบุ (กรองคู่ group/user ที่ผู้เรียก) — ใช้หาชื่อผู้สร้าง/ผู้ยกเลิกที่ "ยังอยู่ในกลุ่ม" */
export async function currentMemberNames(db: DbOrTx, groupIds: string[], userIds: string[]): Promise<MemberName[]> {
  if (groupIds.length === 0 || userIds.length === 0) return [];
  return currentMemberNamesQuery(db, groupIds, userIds);
}

/** Perf/UX P1: คิวรีของ currentMemberNames แบบยังไม่รัน (ใส่ใน db.batch ได้) — groupIds/userIds ต้องไม่ว่าง */
export function currentMemberNamesQuery(db: DbOrTx, groupIds: string[], userIds: string[]) {
  return db
    .select({ groupId: groupMember.groupId, userId: groupMember.userId, displayName: user.displayName, colorSlot: groupMember.colorSlot, shapeSlot: groupMember.shapeSlot })
    .from(groupMember)
    .innerJoin(user, eq(user.id, groupMember.userId))
    .where(and(inArray(groupMember.groupId, groupIds), inArray(groupMember.userId, userIds)));
}

// ───────── RSVP ─────────
/** colorSlot/shapeSlot: หน้าตาที่ผู้ตอบเลือกในกลุ่มของนัด (R6C) — มาจาก group_member ที่ join อยู่แล้ว */
export type RsvpRow = { appointmentId: string; userId: string; response: RsvpResponse; displayName: string; colorSlot: number | null; shapeSlot: number | null };

/** คำตอบของ "สมาชิกปัจจุบัน" ของกลุ่มที่นัดสังกัดเท่านั้น (คนที่ออก/ถูกลบไม่นับ ไม่แสดง · คำตอบก่อน joined_at ปัจจุบันไม่นับ) — counts/members/mine/home ทุกที่มาจากฟังก์ชันนี้ */
export async function listCurrentRsvps(db: DbOrTx, appointmentIds: string[]): Promise<RsvpRow[]> {
  if (appointmentIds.length === 0) return [];
  return currentRsvpsQuery(db, appointmentIds);
}

/** Perf/UX P1: คิวรีของ listCurrentRsvps แบบยังไม่รัน (ใส่ใน db.batch ได้) — appointmentIds ต้องไม่ว่าง */
export function currentRsvpsQuery(db: DbOrTx, appointmentIds: string[]) {
  return db
    .select({
      appointmentId: appointmentRsvp.appointmentId,
      userId: appointmentRsvp.userId,
      response: appointmentRsvp.response,
      displayName: user.displayName,
      colorSlot: groupMember.colorSlot,
      shapeSlot: groupMember.shapeSlot,
    })
    .from(appointmentRsvp)
    .innerJoin(appointment, eq(appointment.id, appointmentRsvp.appointmentId))
    // updated_at >= joined_at: คำตอบที่ให้ไว้ก่อนเข้ากลุ่มรอบปัจจุบัน (ออกแล้วกลับมา) ไม่นับ/ไม่แสดง/ไม่เป็น `mine` — ไม่ลบแถวตอนออก (QA M1)
    .innerJoin(
      groupMember,
      and(eq(groupMember.groupId, appointment.groupId), eq(groupMember.userId, appointmentRsvp.userId), sql`${appointmentRsvp.updatedAt} >= ${groupMember.joinedAt}`),
    )
    .innerJoin(user, eq(user.id, appointmentRsvp.userId))
    .where(inArray(appointmentRsvp.appointmentId, appointmentIds))
    .orderBy(asc(appointmentRsvp.updatedAt), asc(appointmentRsvp.userId));
}

/**
 * R15b §3: สมาชิกทั้งกลุ่ม (รูปและลำดับเดียวกับ listMembers) + คำตอบของสมาชิกปัจจุบันต่อนัดหนึ่ง (กติกาเดียวกับ listCurrentRsvps) — **query เดียว**
 * LEFT JOIN คำตอบเข้าแถวสมาชิก: listCurrentRsvps นับเฉพาะคำตอบที่มีแถว group_member ของกลุ่มนัด (updated_at >= joined_at) + user
 * จึงมีคำตอบได้ไม่เกินหนึ่งต่อสมาชิกหนึ่งคน (PK appointment_id+user_id) → ได้ชุดเดียวกันทุกแถว · groupId ต้องเป็นกลุ่มของนัด (ผู้เรียกส่ง row.groupId)
 * rsvps เรียง (updated_at, user_id) ใน JS — user_id เป็น uuid ASCII: `<` ของ JS = BINARY collation ของ SQLite
 */
export async function listMembersWithRsvps(db: DbOrTx, groupId: string, appointmentId: string): Promise<{ members: MemberWithUser[]; rsvps: RsvpRow[] }> {
  const rank = sql`CASE ${groupMember.role} WHEN 'admin' THEN 0 WHEN 'moderator' THEN 1 ELSE 2 END`;
  const rows = await db
    .select({ m: groupMember, displayName: user.displayName, response: appointmentRsvp.response, answeredAt: appointmentRsvp.updatedAt })
    .from(groupMember)
    .innerJoin(user, eq(user.id, groupMember.userId))
    .leftJoin(
      appointmentRsvp,
      and(eq(appointmentRsvp.appointmentId, appointmentId), eq(appointmentRsvp.userId, groupMember.userId), sql`${appointmentRsvp.updatedAt} >= ${groupMember.joinedAt}`),
    )
    .where(eq(groupMember.groupId, groupId))
    .orderBy(asc(rank), asc(groupMember.joinedAt), asc(groupMember.userId));
  const members: MemberWithUser[] = rows.map((r) => ({ ...r.m, displayName: r.displayName }));
  const answered: { at: number; row: RsvpRow }[] = [];
  for (const r of rows) {
    if (r.response === null || r.answeredAt === null) continue;
    answered.push({
      at: r.answeredAt,
      row: { appointmentId, userId: r.m.userId, response: r.response, displayName: r.displayName, colorSlot: r.m.colorSlot, shapeSlot: r.m.shapeSlot },
    });
  }
  answered.sort((x, y) => x.at - y.at || (x.row.userId < y.row.userId ? -1 : x.row.userId > y.row.userId ? 1 : 0));
  return { members, rsvps: answered.map((a) => a.row) };
}

/**
 * ตอบ/แก้คำตอบ — upsert คำสั่งเดียว เปิดเฉพาะ: นัด active + ยังไม่จบ + กลุ่มยังอยู่ + ผู้ตอบเป็นสมาชิกปัจจุบัน
 * คืน false = ไม่ผ่านเงื่อนไข (ผู้เรียกวินิจฉัยต่อ)
 */
export async function upsertRsvpIfOpen(
  db: DbOrTx,
  input: { appointmentId: string; userId: string; response: RsvpResponse },
  now: number,
): Promise<boolean> {
  const rows = await db.all<{ response: string }>(sql`
    INSERT INTO appointment_rsvp (appointment_id, user_id, response, updated_at)
    SELECT a.id, ${input.userId}, ${input.response}, ${now}
    FROM appointment a
    WHERE a.id = ${input.appointmentId}
      AND a.status = 'active'
      AND a.end_at > ${now}
      AND EXISTS (SELECT 1 FROM groups g WHERE g.id = a.group_id AND g.deleted_at IS NULL)
      AND EXISTS (SELECT 1 FROM group_member m WHERE m.group_id = a.group_id AND m.user_id = ${input.userId})
    ON CONFLICT (appointment_id, user_id) DO UPDATE SET response = excluded.response, updated_at = excluded.updated_at
    RETURNING response`);
  return rows.length === 1;
}

/**
 * R11: คำตอบเดิมของผู้ตอบ ก่อน upsert — นับตามกติกาเดียวกับ listCurrentRsvps (ADR 0009 §1: สมาชิกปัจจุบัน + updated_at >= joined_at)
 * คำตอบจากสมาชิกภาพรอบก่อน = ยังไม่ตอบ (null) · อ่านใน transaction เดียวกับการเขียน
 */
export async function findCurrentRsvpResponse(db: DbOrTx, input: { appointmentId: string; userId: string; groupId: string }): Promise<RsvpResponse | null> {
  const rows = await db.all<{ response: RsvpResponse }>(sql`
    SELECT r.response AS response
    FROM appointment_rsvp r
    JOIN group_member gm ON gm.group_id = ${input.groupId} AND gm.user_id = r.user_id AND r.updated_at >= gm.joined_at
    WHERE r.appointment_id = ${input.appointmentId} AND r.user_id = ${input.userId}`);
  return rows[0]?.response ?? null;
}

// ───────── R6D: นัด/busy ของฉันที่ทับช่วงเวลา (ADR 0009 §3) ─────────
/**
 * แถวคำมั่นของ session user ที่ทับช่วง — ใช้เฉพาะ "ของฉัน" (WHERE user_id = me ทั้งสองฝั่ง) จึงส่งชื่อ/กลุ่มของตัวเองได้
 * ฝั่ง busy **ไม่ SELECT note** (ADR 0006) · title ของ busy ที่ซ่อนรายละเอียดส่งได้ (เป็นของเจ้าตัว)
 */
export type MyCommitmentRow =
  | { kind: 'appointment'; id: string; title: string; groupId: string; groupName: string; startAt: number; endAt: number; tz: string }
  | { kind: 'busy'; id: string; title: string | null; allDay: boolean; startAt: number; endAt: number; localStartDate: string; localEndDate: string; tz: string };

/**
 * SQL ของ myCommitmentsOverlapping (แยกออกมาให้เทสต์ตรวจว่าไม่มี `note`) — UNION ALL คำสั่งเดียว:
 *  (ก) rsvp going ของฉัน ตามกติกา ADR 0009 §1 (นัด active · กลุ่มไม่ถูกลบ · ยังเป็นสมาชิก · updated_at >= joined_at) ยกเว้น excludeAppointmentId
 *  (ข) busy_block ของฉัน (start_at/end_at ที่เก็บ — ทั้งวัน = เที่ยงคืนใน tz เจ้าของ)
 *  (ค) R18 §S (ADR 0016 §5.3): นัดที่ฉันเป็นแขก (แถวที่มีผล) และตอบ going · นัด active · กลุ่มไม่ถูกลบ · ยกเว้น excludeAppointmentId — ของฉันเองจึงมีชื่อนัด/กลุ่มได้
 * ทับ = start_at < :endAt AND end_at > :startAt (ครึ่งเปิด ชนขอบไม่นับ)
 */
export function myCommitmentsSql(userId: string, startAt: number, endAt: number, excludeAppointmentId: string | null, limit: number): SQL {
  const exclude = excludeAppointmentId === null ? sql`` : sql` AND a.id <> ${excludeAppointmentId}`;
  return sql`
    SELECT * FROM (
      SELECT 'appointment' AS kind, a.id AS id, a.title AS title, a.group_id AS group_id, g.name AS group_name, 0 AS all_day,
             a.start_at AS start_at, a.end_at AS end_at, NULL AS local_start_date, NULL AS local_end_date, a.tz AS tz
      FROM appointment_rsvp r
      JOIN appointment a ON a.id = r.appointment_id AND a.status = 'active' AND a.start_at < ${endAt} AND a.end_at > ${startAt}
      JOIN groups g ON g.id = a.group_id AND g.deleted_at IS NULL
      JOIN group_member am ON am.group_id = a.group_id AND am.user_id = r.user_id AND r.updated_at >= am.joined_at
      WHERE r.user_id = ${userId} AND r.response = 'going'${exclude}
      UNION ALL
      SELECT 'appointment' AS kind, a.id AS id, a.title AS title, a.group_id AS group_id, g.name AS group_name, 0 AS all_day,
             a.start_at AS start_at, a.end_at AS end_at, NULL AS local_start_date, NULL AS local_end_date, a.tz AS tz
      FROM appointment_guest ag
      JOIN appointment a ON a.id = ag.appointment_id AND a.status = 'active' AND a.start_at < ${endAt} AND a.end_at > ${startAt}
      JOIN groups g ON g.id = a.group_id AND g.deleted_at IS NULL
      WHERE ag.user_id = ${userId} AND ag.removed_at IS NULL AND ag.response = 'going'${exclude}
      UNION ALL
      SELECT 'busy' AS kind, b.id AS id, b.title AS title, NULL AS group_id, NULL AS group_name, b.all_day AS all_day,
             b.start_at AS start_at, b.end_at AS end_at, b.local_start_date AS local_start_date, b.local_end_date AS local_end_date, b.tz AS tz
      FROM busy_block b
      WHERE b.user_id = ${userId} AND b.start_at < ${endAt} AND b.end_at > ${startAt}
    )
    ORDER BY start_at, end_at, kind, id
    LIMIT ${limit}`;
}

type CommitmentRaw = {
  kind: string;
  id: string;
  title: string | null;
  group_id: string | null;
  group_name: string | null;
  all_day: number;
  start_at: number;
  end_at: number;
  local_start_date: string | null;
  local_end_date: string | null;
  tz: string;
};

/** นัดที่ฉันตอบ going + busy ของฉัน ที่ทับ [startAt, endAt) — คิวรีเดียว · ผู้เรียกขอ limit = เพดาน+1 เพื่อรู้ว่าถูกตัด */
export async function myCommitmentsOverlapping(
  db: DbOrTx,
  userId: string,
  startAt: number,
  endAt: number,
  excludeAppointmentId: string | null,
  limit: number,
): Promise<MyCommitmentRow[]> {
  const rows = await db.all<CommitmentRaw>(myCommitmentsSql(userId, startAt, endAt, excludeAppointmentId, limit));
  return rows.map((r): MyCommitmentRow =>
    r.kind === 'appointment'
      ? { kind: 'appointment', id: r.id, title: r.title ?? '', groupId: r.group_id ?? '', groupName: r.group_name ?? '', startAt: Number(r.start_at), endAt: Number(r.end_at), tz: r.tz }
      : {
          kind: 'busy',
          id: r.id,
          title: r.title,
          allDay: Number(r.all_day) === 1,
          startAt: Number(r.start_at),
          endAt: Number(r.end_at),
          localStartDate: r.local_start_date ?? '',
          localEndDate: r.local_end_date ?? '',
          tz: r.tz,
        },
  );
}
