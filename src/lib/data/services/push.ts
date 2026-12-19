// service: Web Push ของฉัน — ADR 0018 §3/§7 · ทุกฟังก์ชัน authorize ก่อน (self.read / self.update — เป็นของตัวเองเสมอ userId มาจาก session ไม่รับจาก client)
//  - ไม่คืน endpoint/คีย์ออก API · ของคนอื่น/ไม่มี = 404 เหมือนกัน · ไม่มี env VAPID = available: false (GET) / FEATURE_DISABLED (เขียน/ทดสอบ)
//  - rate limit ด้วย takeSlots ต่อผู้ใช้ (PUSH_RATE_LIMITS) · ห้าม log endpoint/p256dh/auth (กฎ 7)
import { z } from 'zod';
import { readSessionId } from '@/lib/auth/session';
import { rateKey } from '@/lib/auth/throttle';
import {
  deleteOwnPushSubscription,
  deletePushSubscription,
  findPushPreview,
  listPushDevicesOfUser,
  listPushTargetsOfSession,
  markPushSuccess,
  setPushPreview,
  trimPushDevicesOfUser,
  upsertPushSubscription,
} from '@/lib/data/repos/push';
import { findUserById } from '@/lib/data/repos/user';
import { sendPush } from '@/lib/integrations/push/client';
import { vapidConfig } from '@/lib/integrations/push/config';
import { checkPushEndpoint, normalizePushKeys, PUSH_ENDPOINT_MAX } from '@/lib/integrations/push/endpoint';
import { renderTestPushMessage } from '@/lib/integrations/push/payload';
import { authorize } from '@/lib/rbac/can';
import type { Actor } from '@/lib/rbac/types';
import type { RateSpec } from '@/lib/auth/throttle';
import { configuredAppOrigin, getEnv } from '@/lib/shared/env';
import { AppError } from '@/lib/shared/errors';
import { newId } from '@/lib/shared/id';
import { PUSH_DISPATCH, PUSH_MAX_DEVICES_PER_USER, PUSH_RATE_LIMITS } from '@/lib/shared/limits';
import type { DataCtx } from '../context';
import { takeSlots } from '../rate-slots';
import { inTx, serialized } from '../tx';
import { asUser } from './group-common';

export type PushDeviceDto = { id: string; createdAt: number; lastSuccessAt: number | null; isThisSession: boolean };
export type PushPreview = 'full' | 'hidden';
export type MyPushDto = {
  /** false = ไม่มี env VAPID → /me ไม่แสดงการ์ด */
  available: boolean;
  /** VAPID public key (base64url) · null เมื่อ available = false — ปกติ client ได้จาก server component (getVapidPublicKey) อยู่แล้ว */
  vapidPublicKey: string | null;
  preview: PushPreview;
  devices: PushDeviceDto[];
};

export const pushSubscriptionInputSchema = z
  .object({
    endpoint: z.string().min(1).max(PUSH_ENDPOINT_MAX),
    keys: z.object({ p256dh: z.string().min(1).max(128), auth: z.string().min(1).max(64) }).strict(),
    // PushSubscription.toJSON() มี expirationTime (ปกติ null) — รับได้แต่ไม่ใช้
    expirationTime: z.number().nullable().optional(),
  })
  .strict();
export type PushSubscriptionInput = z.output<typeof pushSubscriptionInputSchema>;

export const pushPreviewInputSchema = z.object({ preview: z.enum(['full', 'hidden']) }).strict();
export type PushPreviewInput = z.output<typeof pushPreviewInputSchema>;

export const pushSubscriptionIdParamsSchema = z.object({ id: z.string().min(1).max(64) });

const slot = (spec: RateSpec, userId: string) => [{ spec, key: rateKey(spec, userId) }];

function requireConfig() {
  const config = vapidConfig(getEnv());
  if (!config) throw new AppError('FEATURE_DISABLED');
  return config;
}

async function requireActiveUser(ctx: DataCtx, userId: string): Promise<void> {
  const row = await findUserById(ctx.db, userId);
  if (!row || row.status !== 'active') throw new AppError('AUTH_REQUIRED');
}

/** GET /api/me/push */
export async function getMyPush(actor: Actor, ctx: DataCtx): Promise<MyPushDto> {
  authorize(actor, 'self.read', { type: 'none' });
  const me = asUser(actor);
  const config = vapidConfig(getEnv());
  const sessionId = readSessionId(ctx.req);
  const [preview, devices] = await Promise.all([findPushPreview(ctx.db, me.id), listPushDevicesOfUser(ctx.db, me.id)]);
  return {
    available: config !== null,
    vapidPublicKey: config?.publicKey ?? null,
    preview: preview ?? 'full',
    devices: devices.map((d) => ({ id: d.id, createdAt: d.createdAt, lastSuccessAt: d.lastSuccessAt, isThisSession: sessionId !== null && d.sessionId === sessionId })),
  };
}

/** PUT /api/me/push/subscription — upsert เครื่องนี้ ผูก session ปัจจุบัน */
export async function upsertMyPushSubscription(actor: Actor, input: PushSubscriptionInput, ctx: DataCtx): Promise<{ device: PushDeviceDto }> {
  authorize(actor, 'self.update', { type: 'none' });
  const me = asUser(actor);
  const config = requireConfig();
  const sessionId = readSessionId(ctx.req);
  if (sessionId === null) throw new AppError('AUTH_REQUIRED');
  await takeSlots(ctx.db, slot(PUSH_RATE_LIMITS.write, me.id), ctx.now);
  const endpoint = checkPushEndpoint(input.endpoint);
  if (!endpoint.ok) throw new AppError('VALIDATION', { fields: { endpoint: endpoint.reason } });
  const keys = normalizePushKeys(input.keys);
  if (!keys) throw new AppError('VALIDATION', { fields: { keys: 'INVALID' } });
  await requireActiveUser(ctx, me.id);
  const { id, createdAt, lastSuccessAt } = await inTx(ctx.db, async (tx) => {
    const r = await upsertPushSubscription(
      tx,
      { id: newId(), userId: me.id, sessionId, endpoint: endpoint.url.href, p256dh: keys.p256dh, auth: keys.auth, vapidKeyFp: config.keyFingerprint },
      ctx.now,
    );
    await trimPushDevicesOfUser(tx, me.id, PUSH_MAX_DEVICES_PER_USER, r.id);
    const row = (await listPushDevicesOfUser(tx, me.id)).find((d) => d.id === r.id)!;
    return row;
  });
  return { device: { id, createdAt, lastSuccessAt, isThisSession: true } };
}

/** DELETE /api/me/push/subscription/:id — ของตัวเองเท่านั้น · ของคนอื่น/ไม่มี = 404 */
export async function deleteMyPushSubscription(actor: Actor, id: string, ctx: DataCtx): Promise<{ deleted: true }> {
  authorize(actor, 'self.update', { type: 'none' });
  const me = asUser(actor);
  await takeSlots(ctx.db, slot(PUSH_RATE_LIMITS.write, me.id), ctx.now);
  const ok = await serialized(ctx.db, () => deleteOwnPushSubscription(ctx.db, me.id, id));
  if (!ok) throw new AppError('NOT_FOUND');
  return { deleted: true };
}

/** PATCH /api/me/push — สวิตช์ "ซ่อนรายละเอียดบนหน้าจอล็อก" (D2) · ใช้ได้แม้ช่องทางปิด (เป็นค่าตั้งของบัญชี) */
export async function setMyPushPreview(actor: Actor, input: PushPreviewInput, ctx: DataCtx): Promise<{ preview: PushPreview }> {
  authorize(actor, 'self.update', { type: 'none' });
  const me = asUser(actor);
  await takeSlots(ctx.db, slot(PUSH_RATE_LIMITS.write, me.id), ctx.now);
  const ok = await serialized(ctx.db, () => setPushPreview(ctx.db, me.id, input.preview, ctx.now));
  if (!ok) throw new AppError('AUTH_REQUIRED');
  return { preview: input.preview };
}

export type PushTestResultDto = { sent: number; failed: number };

/**
 * POST /api/me/push/test — ส่งไปเครื่องของ session นี้ทันที (ไม่เขียนกระดิ่ง ไม่ผ่าน outbox) · rate limit เข้ม
 * ไม่มีเครื่องของ session นี้ = 404 · 404/410 จาก push service = ลบ subscription (นับเป็น failed)
 */
export async function sendMyTestPush(actor: Actor, ctx: DataCtx): Promise<PushTestResultDto> {
  authorize(actor, 'self.update', { type: 'none' });
  const me = asUser(actor);
  const config = requireConfig();
  const sessionId = readSessionId(ctx.req);
  if (sessionId === null) throw new AppError('AUTH_REQUIRED');
  await takeSlots(ctx.db, slot(PUSH_RATE_LIMITS.test, me.id), ctx.now);
  const user = await findUserById(ctx.db, me.id);
  if (!user || user.status !== 'active') throw new AppError('AUTH_REQUIRED');
  const targets = (await listPushTargetsOfSession(ctx.db, me.id, sessionId)).filter((t) => t.vapidKeyFp === config.keyFingerprint);
  if (targets.length === 0) throw new AppError('NOT_FOUND');
  const env = getEnv();
  let sent = 0;
  let failed = 0;
  for (const t of targets) {
    const msg = renderTestPushMessage(user.locale, `test-${t.id}`, configuredAppOrigin(env) ?? null);
    const res = await sendPush(config, t, msg.json, { ttlSec: PUSH_DISPATCH.defaultTtlSec, urgency: 'normal' }, ctx.now);
    if (res.outcome === 'sent') {
      sent += 1;
      await serialized(ctx.db, () => markPushSuccess(ctx.db, t.id, ctx.now));
    } else {
      failed += 1;
      if (res.outcome === 'gone') await serialized(ctx.db, () => deletePushSubscription(ctx.db, t.id));
    }
  }
  return { sent, failed };
}
