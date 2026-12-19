// ส่ง notification_outbox ช่องทาง web_push — ADR 0018 §5 (ตารางผลตอบกลับ) · ADR 0007 §2 (retry ≤ 5 · backoff 2^attempts นาที)
//  - จองแถวก่อนส่ง (claimPushOutboxRow) → after() กับ cron รันพร้อมกันไม่ส่งซ้ำ
//  - ตรวจก่อนส่งทุกแถว: แถวกระดิ่งยังอยู่ (ถูกแทนที่/ลบ → dead SUPERSEDED) · อ่านแล้ว → dead READ · เจ้าของไม่ควรเห็นแล้ว → dead NOT_VISIBLE
//    บัญชีไม่ active / session หมดอายุ / subscription ไม่ใช่ของผู้รับ → dead STALE · คีย์ VAPID เปลี่ยนหลัง subscribe → dead VAPID_KEY_CHANGED
//    เตือนนัด: นัด active + เวลาเริ่มตรง + เหลือเวลา ≥ minLead (กติกา ADR 0011 §5 · lib เวลากลาง) ไม่งั้น dead STALE
//  - 2xx sent · 404/410 ลบ subscription (outbox ของเครื่องนั้นหายตาม cascade) · 413 dead · 429 ลองใหม่ตาม Retry-After (ไม่เร็วกว่า backoff)
//    5xx/timeout/เครือข่าย ลองใหม่ + failure_count += 1 · 4xx อื่น dead + รหัส(+reason)
//  - log จำนวนเท่านั้น (ไม่มี endpoint/คีย์/JWT/id ผู้ใช้/เนื้อหา — กฎ 7)
import type { Db } from '@/db/client';
import { reminderStillSendable } from '@/lib/calendar';
import { isNotificationVisibleToOwner } from '@/lib/data/repos/notification';
import {
  claimPushOutboxRow,
  deletePushSubscription,
  findAppointmentForPush,
  finishPushOutboxRow,
  listDuePushOutbox,
  loadPushSendContext,
  markPushFailure,
  markPushOutboxRetry,
  markPushSuccess,
  type PushOutboxRow,
  type PushSendContext,
} from '@/lib/data/repos/push';
import { serialized } from '@/lib/data/tx';
import { MINUTE_MS } from '@/lib/shared/clock';
import { configuredAppOrigin, getEnv } from '@/lib/shared/env';
import { PUSH_DISPATCH } from '@/lib/shared/limits';
import { sendPush } from './client';
import { vapidConfig, type VapidConfig } from './config';
import { pushTopic, pushTtlSec, pushUrgency, renderPushMessage } from './payload';

export type PushDispatchResult = { enabled: boolean; sent: number; retried: number; dead: number; stale: number; gone: number; more: boolean };

type RowOutcome = 'sent' | 'retried' | 'dead' | 'stale' | 'gone' | 'skipped';

const REMINDER_KINDS = new Set(['appointment.reminder_1d', 'appointment.reminder_1h', 'appointment.rsvp_nudge']);

/** เหตุที่ไม่ส่ง (รหัส) หรือ null = ส่งได้ */
async function staleReason(db: Db, ctx: PushSendContext, config: VapidConfig, now: number): Promise<string | null> {
  if (ctx.notificationId === null || ctx.kind === null || ctx.params === null) return 'SUPERSEDED';
  if (ctx.readAt !== null) return 'READ';
  if (ctx.userStatus !== 'active' || ctx.subscriptionUserId !== ctx.outboxUserId) return 'STALE';
  if (ctx.sessionExpiresAt === null || ctx.sessionExpiresAt <= now) return 'STALE';
  if (ctx.vapidKeyFp !== config.keyFingerprint) return 'VAPID_KEY_CHANGED';
  if (!(await isNotificationVisibleToOwner(db, ctx.notificationId))) return 'NOT_VISIBLE';
  if (REMINDER_KINDS.has(ctx.kind)) {
    const apptId = ctx.params.appointmentId;
    const startAt = ctx.params.startAt;
    if (typeof apptId !== 'string' || typeof startAt !== 'number') return 'STALE';
    const appt = await findAppointmentForPush(db, apptId);
    if (!appt || appt.status !== 'active' || appt.startAt !== startAt) return 'STALE';
    if (!reminderStillSendable(ctx.kind as 'appointment.reminder_1d', startAt, now)) return 'STALE';
  }
  if (pushTtlSec(ctx.kind, ctx.params, now) <= 0) return 'STALE';
  return null;
}

async function processRow(db: Db, config: VapidConfig, row: PushOutboxRow, now: number, appSecret: string, appOrigin: string | null): Promise<RowOutcome> {
  if (row.attempts >= PUSH_DISPATCH.maxAttempts) {
    await serialized(db, () => finishPushOutboxRow(db, row.id, 'dead', row.lastError ?? 'PUSH_MAX_ATTEMPTS', now));
    return 'dead';
  }
  const attempt = row.attempts + 1;
  const backoffAt = now + 2 ** attempt * MINUTE_MS;
  if (!(await serialized(db, () => claimPushOutboxRow(db, row, backoffAt, now)))) return 'skipped';

  const ctx = await loadPushSendContext(db, row.id);
  if (ctx === null) return 'skipped'; // subscription ถูกลบระหว่างทาง → แถวหายตาม cascade แล้ว
  const reason = await staleReason(db, ctx, config, now);
  if (reason !== null) {
    await serialized(db, () => finishPushOutboxRow(db, row.id, 'dead', reason, now));
    return 'stale';
  }
  const kind = ctx.kind!;
  const params = ctx.params!;
  const topic = pushTopic(kind, params, appSecret);
  const msg = renderPushMessage({ kind, params, locale: ctx.locale, preview: ctx.preview, tag: topic ?? `n-${ctx.notificationId}`, appOrigin });
  const res = await sendPush(
    config,
    { endpoint: ctx.endpoint, p256dh: ctx.p256dh, auth: ctx.auth },
    msg.json,
    { ttlSec: pushTtlSec(kind, params, now), urgency: pushUrgency(kind), ...(topic ? { topic } : {}) },
    now,
  );
  switch (res.outcome) {
    case 'sent':
      await serialized(db, async () => {
        await finishPushOutboxRow(db, row.id, 'sent', null, now);
        await markPushSuccess(db, ctx.subscriptionId, now);
      });
      return 'sent';
    case 'gone':
      await serialized(db, () => deletePushSubscription(db, ctx.subscriptionId));
      return 'gone';
    case 'rate_limited': {
      if (attempt >= PUSH_DISPATCH.maxAttempts) {
        await serialized(db, () => finishPushOutboxRow(db, row.id, 'dead', res.code, now));
        return 'dead';
      }
      const notBefore = res.retryAfterSec === null ? null : now + res.retryAfterSec * 1000;
      await serialized(db, () => markPushOutboxRetry(db, row.id, res.code, notBefore));
      return 'retried';
    }
    case 'retry':
      await serialized(db, async () => {
        await markPushFailure(db, ctx.subscriptionId);
        if (attempt >= PUSH_DISPATCH.maxAttempts) await finishPushOutboxRow(db, row.id, 'dead', res.code, now);
        else await markPushOutboxRetry(db, row.id, res.code, null);
      });
      return attempt >= PUSH_DISPATCH.maxAttempts ? 'dead' : 'retried';
    case 'dead':
      await serialized(db, () => finishPushOutboxRow(db, row.id, 'dead', res.code, now));
      return 'dead';
  }
}

/**
 * ส่งแถว web_push ที่ถึงกำหนด · ids = เฉพาะแถวของคำขอนี้ (after()) · ไม่ระบุ = ทั้งคิว (cron)
 * ไม่มี env VAPID = ไม่ทำอะไร (enabled: false)
 */
export async function dispatchWebPush(db: Db, now: number, opts: { ids?: readonly string[]; shouldStop?: () => boolean } = {}): Promise<PushDispatchResult> {
  const result: PushDispatchResult = { enabled: false, sent: 0, retried: 0, dead: 0, stale: 0, gone: 0, more: false };
  const env = getEnv();
  const config = vapidConfig(env);
  if (!config) return result;
  result.enabled = true;
  const appOrigin = configuredAppOrigin(env) ?? null;

  const rows = await listDuePushOutbox(db, now, PUSH_DISPATCH.perRun + 1, opts.ids);
  result.more = rows.length > PUSH_DISPATCH.perRun;
  for (const row of rows.slice(0, PUSH_DISPATCH.perRun)) {
    if (opts.shouldStop?.()) {
      result.more = true;
      break;
    }
    let outcome: RowOutcome;
    try {
      outcome = await processRow(db, config, row, now, env.APP_SECRET, appOrigin);
    } catch (e) {
      console.error(`[push] dispatch failed ${e instanceof Error ? e.name : typeof e}`);
      continue;
    }
    if (outcome !== 'skipped') result[outcome] += 1;
  }
  if (result.dead > 0 || result.gone > 0) console.warn(`[push] dispatch sent=${result.sent} retried=${result.retried} dead=${result.dead} gone=${result.gone} stale=${result.stale}`);
  return result;
}
