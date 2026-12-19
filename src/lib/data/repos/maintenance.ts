// repo: งานเก็บกวาดของ cron รายวัน — ARCHITECTURE §8 ข้อ 1–3 · ทุกคำสั่ง idempotent (รันซ้ำได้ผลเท่าเดิม)
// คืน statement ที่ยังไม่รัน เพื่อให้ service รวมเป็น batch เดียว (atomic บน libSQL/Turso)
import { and, eq, inArray, isNotNull, isNull, lt, lte, or } from 'drizzle-orm';
import {
  busyBlock,
  busyRoutine,
  groupInvite,
  lineLinkCode,
  loginThrottle,
  notification,
  notificationOutbox,
  pinResetRequest,
  rateLimitBucket,
  session,
} from '@/db/schema';
import type { Db } from '@/db/client';
import { addDays, DEFAULT_TZ, todayIn } from '@/lib/calendar';
import { DAY_MS } from '@/lib/shared/clock';
import { BUSY_RETENTION_DAYS, PUSH_DISPATCH } from '@/lib/shared/limits';
import { deadPushSubscriptionsStatement } from './push';

export const RETENTION = {
  rateLimitBucketMs: 2 * DAY_MS, // §8.1
  loginThrottleIdleMs: 30 * DAY_MS, // §8.1
  notificationMs: 90 * DAY_MS, // §8.3
  lineOutboxMs: 90 * DAY_MS, // R10 §1.4: sent/dead เท่าอายุกระดิ่ง (ADR 0007) · pending ไม่แตะ · ใช้กับทุกช่องทาง (LINE + web_push — ADR 0018 §5)
  lineLinkCodeMs: DAY_MS, // R10: โค้ดหมดอายุ/ใช้แล้ว
  busyEndedMs: BUSY_RETENTION_DAYS * DAY_MS, // R3 H1: busy ที่จบนานกว่านี้ (เกินหน้าต่างแก้ย้อนหลังมาก) ลบถาวร
  routineMarginDays: 3, // R14: กฎ routine ลบเมื่อ end_date < วันนี้ − (90 + 3) วัน — ดู oldBusyRoutines
} as const;

/** วันท้องถิ่น (DEFAULT_TZ) ที่กฎ routine ซึ่ง end_date ก่อนวันนี้ถูกลบ — คำนวณด้วย lib เวลา (กฎ 9) */
export function routineRetentionCutoff(now: number): string {
  return addDays(todayIn(DEFAULT_TZ, now), -(BUSY_RETENTION_DAYS + RETENTION.routineMarginDays));
}

export function maintenanceStatements(db: Db, now: number) {
  return {
    // §8.1
    expiredSessions: db.delete(session).where(lte(session.expiresAt, now)),
    staleRateLimitBuckets: db
      .delete(rateLimitBucket)
      .where(lt(rateLimitBucket.windowStart, now - RETENTION.rateLimitBucketMs)),
    idleLoginThrottles: db
      .delete(loginThrottle)
      .where(
        and(
          or(isNull(loginThrottle.lockedUntil), lte(loginThrottle.lockedUntil, now)),
          lt(loginThrottle.updatedAt, now - RETENTION.loginThrottleIdleMs),
        ),
      ),
    // §8.2 (สำรอง — กลไกหลักคือตรวจ lazy ตอนอ่าน)
    expiredPendingPinResets: db
      .update(pinResetRequest)
      .set({ status: 'expired' })
      .where(and(eq(pinResetRequest.status, 'pending'), lte(pinResetRequest.pendingExpiresAt, now))),
    expiredApprovedPinResets: db
      .update(pinResetRequest)
      .set({ status: 'expired' })
      .where(and(eq(pinResetRequest.status, 'approved'), lte(pinResetRequest.expiresAt, now))),
    expiredInvites: db
      .update(groupInvite)
      .set({ status: 'expired' })
      .where(and(eq(groupInvite.status, 'active'), lte(groupInvite.expiresAt, now))),
    // §8.3
    oldNotifications: db.delete(notification).where(lt(notification.createdAt, now - RETENTION.notificationMs)),
    oldLineOutbox: db
      .delete(notificationOutbox)
      .where(and(inArray(notificationOutbox.status, ['sent', 'dead']), lt(notificationOutbox.createdAt, now - RETENTION.lineOutboxMs))),
    // Web Push (ADR 0018 §5): subscription ที่ล้มติดกัน ≥ 10 ครั้ง (outbox ของเครื่องนั้นหายตาม cascade)
    deadPushSubscriptions: deadPushSubscriptionsStatement(db, PUSH_DISPATCH.deleteAfterFailures),
    staleLineLinkCodes: db
      .delete(lineLinkCode)
      .where(or(lt(lineLinkCode.expiresAt, now - RETENTION.lineLinkCodeMs), and(isNotNull(lineLinkCode.usedAt), lt(lineLinkCode.usedAt, now - RETENTION.lineLinkCodeMs)))),
    oldBusyBlocks: db.delete(busyBlock).where(lt(busyBlock.endAt, now - RETENTION.busyEndedMs)),
    // R14 (ADR 0012 §8): กฎ routine ที่จบเกิน 90 วัน (+ RETENTION.routineMarginDays) — รันหลัง oldBusyBlocks ใน batch เดียวกัน
    // busy_block.routine_id ไม่มี FK: ส่วนเผื่อทำให้แถวของกฎนั้น (วันสุดท้ายข้ามคืนจบได้ถึงเที่ยงคืน end_date + 2 ใน tz ใดก็ได้) จบเกิน 90 วันแล้วและถูกลบด้วยคำสั่งบน → ไม่เหลือแถวกำพร้า
    // skip ตาม FK cascade ของ busy_routine
    oldBusyRoutines: db.delete(busyRoutine).where(lt(busyRoutine.endDate, routineRetentionCutoff(now))),
    // R15 (ADR 0013): งาน stalePlaceSearchCache ถูกลบพร้อมตาราง place_search_cache (migration 0006)
  };
}

export type MaintenanceTask = keyof ReturnType<typeof maintenanceStatements>;
