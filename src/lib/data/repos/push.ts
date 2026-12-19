// repo: Web Push — push_subscription + outbox ช่องทาง web_push (ADR 0018 §3–§5)
// endpoint/p256dh/auth ห้ามออกไปยัง DTO และห้าม log (กฎ 7) — ฟังก์ชันที่คืนค่าเหล่านี้มีเฉพาะ loadPushSendContext (ใช้ส่งเท่านั้น)
import { and, asc, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import { notificationOutbox, pushSubscription, user } from '@/db/schema';
import type { DbOrTx } from '@/db/client';

export type PushDeviceRow = { id: string; sessionId: string; createdAt: number; lastSuccessAt: number | null };

// ───────── subscription ─────────
export async function listPushDevicesOfUser(db: DbOrTx, userId: string): Promise<PushDeviceRow[]> {
  return db
    .select({ id: pushSubscription.id, sessionId: pushSubscription.sessionId, createdAt: pushSubscription.createdAt, lastSuccessAt: pushSubscription.lastSuccessAt })
    .from(pushSubscription)
    .where(eq(pushSubscription.userId, userId))
    .orderBy(asc(pushSubscription.createdAt), asc(pushSubscription.id));
}

/**
 * upsert ตาม endpoint (unique) — เรียกใน tx · คืน id ของแถว
 *  - endpoint เดิมของผู้ใช้อื่น (สลับบัญชีบนเครื่องเดียว) → ลบแถวเดิมก่อน (outbox ค้างของเจ้าของเดิมหายตาม cascade — ไม่ส่งของคนเดิมเข้าเครื่องคนใหม่) แล้วสร้างใหม่
 *  - ของผู้ใช้เดิม → ผูก session ปัจจุบัน + คีย์/fingerprint ใหม่ + last_seen_at · คีย์เปลี่ยน = เริ่มนับล้มใหม่
 */
export async function upsertPushSubscription(
  db: DbOrTx,
  input: { id: string; userId: string; sessionId: string; endpoint: string; p256dh: string; auth: string; vapidKeyFp: string },
  now: number,
): Promise<{ id: string; created: boolean }> {
  await db.delete(pushSubscription).where(and(eq(pushSubscription.endpoint, input.endpoint), ne(pushSubscription.userId, input.userId)));
  const existing = await db.select({ id: pushSubscription.id, p256dh: pushSubscription.p256dh, auth: pushSubscription.auth }).from(pushSubscription).where(eq(pushSubscription.endpoint, input.endpoint)).limit(1);
  const row = existing[0];
  if (row) {
    const keysChanged = row.p256dh !== input.p256dh || row.auth !== input.auth;
    await db
      .update(pushSubscription)
      .set({ sessionId: input.sessionId, p256dh: input.p256dh, auth: input.auth, vapidKeyFp: input.vapidKeyFp, lastSeenAt: now, ...(keysChanged ? { failureCount: 0 } : {}) })
      .where(eq(pushSubscription.id, row.id));
    return { id: row.id, created: false };
  }
  await db.insert(pushSubscription).values({
    id: input.id,
    userId: input.userId,
    sessionId: input.sessionId,
    endpoint: input.endpoint,
    p256dh: input.p256dh,
    auth: input.auth,
    vapidKeyFp: input.vapidKeyFp,
    createdAt: now,
    lastSeenAt: now,
    failureCount: 0,
  });
  return { id: input.id, created: true };
}

/** เพดานเครื่องต่อผู้ใช้ — เกิน = ลบแถว last_seen_at เก่าสุด (ไม่ลบแถว keepId) · คืนจำนวนที่ลบ */
export async function trimPushDevicesOfUser(db: DbOrTx, userId: string, max: number, keepId: string): Promise<number> {
  const rows = await db
    .select({ id: pushSubscription.id })
    .from(pushSubscription)
    .where(and(eq(pushSubscription.userId, userId), ne(pushSubscription.id, keepId)))
    .orderBy(sql`${pushSubscription.lastSeenAt} desc`, sql`${pushSubscription.id} desc`);
  const drop = rows.slice(Math.max(0, max - 1)).map((r) => r.id);
  if (drop.length === 0) return 0;
  await db.delete(pushSubscription).where(inArray(pushSubscription.id, drop));
  return drop.length;
}

/** ลบเครื่องของตัวเอง — แถวของคนอื่น/ไม่มี = false (ผู้เรียกตอบ 404 เหมือนกัน) */
export async function deleteOwnPushSubscription(db: DbOrTx, userId: string, id: string): Promise<boolean> {
  const rows = await db.delete(pushSubscription).where(and(eq(pushSubscription.id, id), eq(pushSubscription.userId, userId))).returning({ id: pushSubscription.id });
  return rows.length === 1;
}

export async function deletePushSubscription(db: DbOrTx, id: string): Promise<void> {
  await db.delete(pushSubscription).where(eq(pushSubscription.id, id));
}

/** ลบบัญชี: ทุกเครื่องของผู้ใช้ (session ถูกลบด้วยอยู่แล้ว — ชั้นสำรอง) */
export async function deletePushSubscriptionsOfUser(db: DbOrTx, userId: string): Promise<number> {
  const rows = await db.delete(pushSubscription).where(eq(pushSubscription.userId, userId)).returning({ id: pushSubscription.id });
  return rows.length;
}

/** subscription ของ session นี้ (ส่งทดสอบ) — ใช้ส่งเท่านั้น */
export async function listPushTargetsOfSession(db: DbOrTx, userId: string, sessionId: string) {
  return db
    .select({ id: pushSubscription.id, endpoint: pushSubscription.endpoint, p256dh: pushSubscription.p256dh, auth: pushSubscription.auth, vapidKeyFp: pushSubscription.vapidKeyFp })
    .from(pushSubscription)
    .where(and(eq(pushSubscription.userId, userId), eq(pushSubscription.sessionId, sessionId)));
}

export async function markPushSuccess(db: DbOrTx, subscriptionId: string, now: number): Promise<void> {
  await db.update(pushSubscription).set({ lastSuccessAt: now, failureCount: 0 }).where(eq(pushSubscription.id, subscriptionId));
}

export async function markPushFailure(db: DbOrTx, subscriptionId: string): Promise<void> {
  await db.update(pushSubscription).set({ failureCount: sql`${pushSubscription.failureCount} + 1` }).where(eq(pushSubscription.id, subscriptionId));
}

/** สถานะสวิตช์ซ่อนรายละเอียด (D2) */
export async function findPushPreview(db: DbOrTx, userId: string): Promise<'full' | 'hidden' | null> {
  const rows = await db.select({ p: user.pushPreview }).from(user).where(eq(user.id, userId)).limit(1);
  return rows[0]?.p ?? null;
}

export async function setPushPreview(db: DbOrTx, userId: string, preview: 'full' | 'hidden', now: number): Promise<boolean> {
  const rows = await db.update(user).set({ pushPreview: preview, updatedAt: now }).where(and(eq(user.id, userId), eq(user.status, 'active'))).returning({ id: user.id });
  return rows.length === 1;
}

// ───────── outbox (channel = 'web_push') ─────────
/** เครื่องของผู้รับ (บัญชี active เท่านั้น) — ใช้ใน notify() */
export async function pushSubscriptionsOfUsers(db: DbOrTx, userIds: readonly string[]): Promise<{ id: string; userId: string }[]> {
  if (userIds.length === 0) return [];
  return db
    .select({ id: pushSubscription.id, userId: pushSubscription.userId })
    .from(pushSubscription)
    .innerJoin(user, eq(user.id, pushSubscription.userId))
    .where(and(inArray(pushSubscription.userId, [...userIds]), eq(user.status, 'active')));
}

export type PushOutboxInsert = { id: string; notificationId: string; userId: string; pushSubscriptionId: string; kind: string };

/** payload = {kind} เท่านั้น — เนื้อหาอ่านจากแถวกระดิ่งตอนส่ง (ADR 0018 §5 · ไม่คัด params ซ้ำ) */
export async function insertPushOutboxRows(db: DbOrTx, rows: readonly PushOutboxInsert[], now: number): Promise<void> {
  if (rows.length === 0) return;
  await db.insert(notificationOutbox).values(
    rows.map((r) => ({
      id: r.id,
      notificationId: r.notificationId,
      userId: r.userId,
      channel: 'web_push' as const,
      payload: { kind: r.kind },
      status: 'pending' as const,
      attempts: 0,
      nextAttemptAt: now,
      createdAt: now,
      pushSubscriptionId: r.pushSubscriptionId,
    })),
  );
}

export type PushOutboxRow = { id: string; attempts: number; lastError: string | null };

/** ids = เฉพาะแถวเหล่านี้ (after() ของคำขอที่เขียน) · ไม่ระบุ = ทุกแถวที่ถึงกำหนด (cron เก็บตก) */
export async function listDuePushOutbox(db: DbOrTx, now: number, limit: number, ids?: readonly string[]): Promise<PushOutboxRow[]> {
  if (ids !== undefined && ids.length === 0) return [];
  return db
    .select({ id: notificationOutbox.id, attempts: notificationOutbox.attempts, lastError: notificationOutbox.lastError })
    .from(notificationOutbox)
    .where(
      and(
        eq(notificationOutbox.status, 'pending'),
        eq(notificationOutbox.channel, 'web_push'),
        lte(notificationOutbox.nextAttemptAt, now),
        ...(ids !== undefined ? [inArray(notificationOutbox.id, [...ids])] : []),
      ),
    )
    .orderBy(notificationOutbox.nextAttemptAt, notificationOutbox.id)
    .limit(limit);
}

/**
 * จองรอบส่ง (ADR 0018 §5): attempts + 1 และตั้งเวลาลองใหม่ล่วงหน้า — UPDATE มีเงื่อนไขคำสั่งเดียว
 * after() กับ cron (หรือสอง instance) แข่งกันได้ผู้ชนะคนเดียว → ไม่ส่งซ้ำ · ล้มกลางทาง = รอบถัดไปลองใหม่ตาม next_attempt_at
 */
export async function claimPushOutboxRow(db: DbOrTx, row: PushOutboxRow, nextAttemptAt: number, now: number): Promise<boolean> {
  const rows = await db
    .update(notificationOutbox)
    .set({ attempts: row.attempts + 1, nextAttemptAt })
    .where(
      and(
        eq(notificationOutbox.id, row.id),
        eq(notificationOutbox.channel, 'web_push'),
        eq(notificationOutbox.status, 'pending'),
        eq(notificationOutbox.attempts, row.attempts),
        lte(notificationOutbox.nextAttemptAt, now),
      ),
    )
    .returning({ id: notificationOutbox.id });
  return rows.length === 1;
}

/** lastError = รหัสล้วน (กฎ 7) */
export async function finishPushOutboxRow(db: DbOrTx, id: string, status: 'sent' | 'dead', lastError: string | null, now: number): Promise<void> {
  await db
    .update(notificationOutbox)
    .set({ status, lastError, sentAt: status === 'sent' ? now : null })
    .where(and(eq(notificationOutbox.id, id), eq(notificationOutbox.status, 'pending')));
}

/** ลองใหม่: เวลาที่จองไว้ตอน claim (backoff) หรือช้ากว่านั้นตาม Retry-After */
export async function markPushOutboxRetry(db: DbOrTx, id: string, lastError: string, notBefore: number | null): Promise<void> {
  await db
    .update(notificationOutbox)
    .set({ lastError, ...(notBefore !== null ? { nextAttemptAt: sql`max(${notificationOutbox.nextAttemptAt}, ${notBefore})` } : {}) })
    .where(and(eq(notificationOutbox.id, id), eq(notificationOutbox.status, 'pending')));
}

export type PushSendContext = {
  outboxUserId: string;
  notificationId: string | null;
  kind: string | null;
  params: Record<string, unknown> | null;
  readAt: number | null;
  subscriptionId: string;
  subscriptionUserId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  vapidKeyFp: string;
  sessionExpiresAt: number | null;
  userStatus: string;
  locale: 'th' | 'en';
  preview: 'full' | 'hidden';
};

/** ข้อมูลตรวจซ้ำ + ส่ง (ใช้ส่งเท่านั้น — ห้ามส่งออกนอก dispatcher/ห้าม log) · ไม่มี subscription แล้ว = null */
export async function loadPushSendContext(db: DbOrTx, outboxId: string): Promise<PushSendContext | null> {
  const rows = await db.all<{
    user_id: string;
    notification_id: string | null;
    kind: string | null;
    params: string | null;
    read_at: number | null;
    sub_id: string;
    sub_user_id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    vapid_key_fp: string;
    expires_at: number | null;
    user_status: string;
    locale: 'th' | 'en';
    push_preview: 'full' | 'hidden';
  }>(sql`
    SELECT o.user_id AS user_id, o.notification_id AS notification_id, n.kind AS kind, n.params AS params, n.read_at AS read_at,
           ps.id AS sub_id, ps.user_id AS sub_user_id, ps.endpoint AS endpoint, ps.p256dh AS p256dh, ps.auth AS auth, ps.vapid_key_fp AS vapid_key_fp,
           s.expires_at AS expires_at, u.status AS user_status, u.locale AS locale, u.push_preview AS push_preview
      FROM notification_outbox o
      INNER JOIN push_subscription ps ON ps.id = o.push_subscription_id
      INNER JOIN user u ON u.id = o.user_id
      LEFT JOIN session s ON s.id = ps.session_id
      LEFT JOIN notification n ON n.id = o.notification_id
     WHERE o.id = ${outboxId} AND o.channel = 'web_push'`);
  const r = rows[0];
  if (!r) return null;
  let params: Record<string, unknown> | null = null;
  if (r.params !== null) {
    try {
      const p = JSON.parse(r.params) as unknown;
      params = p !== null && typeof p === 'object' && !Array.isArray(p) ? (p as Record<string, unknown>) : null;
    } catch {
      params = null;
    }
  }
  return {
    outboxUserId: r.user_id,
    notificationId: r.notification_id,
    kind: r.kind,
    params,
    readAt: r.read_at === null ? null : Number(r.read_at),
    subscriptionId: r.sub_id,
    subscriptionUserId: r.sub_user_id,
    endpoint: r.endpoint,
    p256dh: r.p256dh,
    auth: r.auth,
    vapidKeyFp: r.vapid_key_fp,
    sessionExpiresAt: r.expires_at === null ? null : Number(r.expires_at),
    userStatus: r.user_status,
    locale: r.locale,
    preview: r.push_preview,
  };
}

/** นัดของเตือนนัด — ตรวจว่ายัง active และเวลาเริ่มตรงกับในแถวกระดิ่ง */
export async function findAppointmentForPush(db: DbOrTx, appointmentId: string): Promise<{ status: string; startAt: number } | null> {
  const rows = await db.all<{ status: string; start_at: number }>(sql`SELECT status, start_at FROM appointment WHERE id = ${appointmentId}`);
  const r = rows[0];
  return r ? { status: r.status, startAt: Number(r.start_at) } : null;
}

// ───────── cron รายวัน ─────────
/** subscription ที่ล้มติดกัน ≥ threshold (ADR 0018 §5) — คืน statement ให้ maintenance รวม batch */
export function deadPushSubscriptionsStatement(db: DbOrTx, threshold: number) {
  return db.delete(pushSubscription).where(gte(pushSubscription.failureCount, threshold));
}
