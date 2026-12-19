// เครื่องมือเทสต์ Web Push (ADR 0018): env VAPID · push service จำลอง (ห้ามยิงของจริง) · subscription ที่ถูกรูป (คีย์ P-256 จริง) · ยิง API/cron ผ่าน route handler จริง
import { createECDH, randomBytes } from 'node:crypto';
import { expect } from 'vitest';
import { generateVAPIDKeys } from 'web-push';
import { call, type Harness, type Person } from '../groups/harness';
import { Client } from '../auth/harness';
import { resetPushFetch, resetVapidJwtCache, setPushFetch } from '@/lib/integrations/push/client';
import { resetEnvCache } from '@/lib/shared/env';
import type { ReminderCronResult } from '@/lib/data/services/reminders';

export const VAPID = generateVAPIDKeys();
export const VAPID_SUBJECT = 'https://maewmeet.test';

export function enablePushEnv(keys: { publicKey: string; privateKey: string } = VAPID): void {
  process.env.VAPID_PUBLIC_KEY = keys.publicKey;
  process.env.VAPID_PRIVATE_KEY = keys.privateKey;
  process.env.VAPID_SUBJECT = VAPID_SUBJECT;
  resetEnvCache();
  resetVapidJwtCache();
}

export function disablePushEnv(): void {
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  delete process.env.VAPID_SUBJECT;
  resetEnvCache();
  resetVapidJwtCache();
}

/** subscription ที่ถูกรูปเหมือนที่เบราว์เซอร์สร้าง (คีย์ของ "เครื่อง" เป็นคีย์ P-256 จริง → เข้ารหัสได้) */
export function fakeSubscription(host = 'web.push.apple.com') {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    endpoint: `https://${host}/${randomBytes(24).toString('base64url')}`,
    keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') },
    expirationTime: null,
  };
}

export type PushCall = { url: string; headers: Record<string, string>; bodyBytes: number; redirect: RequestRedirect | undefined };
type FakeReply = { status: number; body?: string; headers?: Record<string, string> } | 'network' | 'timeout';

/** push service จำลอง: คิวคำตอบ (หมดคิว = 201) · เก็บทุกคำขอ · byEndpoint = คำตอบตายตัวต่อ endpoint */
export function fakePush(queue: FakeReply[] = [], byEndpoint: Map<string, FakeReply> = new Map()) {
  const calls: PushCall[] = [];
  setPushFetch(async (url, init) => {
    const body = init.body as Uint8Array | null;
    calls.push({ url, headers: init.headers as Record<string, string>, bodyBytes: body ? body.byteLength : 0, redirect: init.redirect });
    const next = byEndpoint.get(url) ?? queue.shift() ?? { status: 201 };
    if (next === 'network') throw new TypeError('fetch failed');
    if (next === 'timeout') throw new DOMException('timed out', 'TimeoutError');
    return new Response(next.body ?? null, { status: next.status, headers: next.headers });
  });
  return { calls, queue };
}

export const clearFakePush = resetPushFetch;

export const put = <T = Record<string, unknown>>(c: Client, p: string, b?: unknown) => call<T>(c, 'PUT' as 'POST', p, b);

export type DeviceDto = { id: string; createdAt: number; lastSuccessAt: number | null; isThisSession: boolean };

export async function subscribe(p: Person, sub = fakeSubscription()): Promise<{ id: string; sub: ReturnType<typeof fakeSubscription> }> {
  const r = await put<{ device: DeviceDto }>(p.c, '/api/me/push/subscription', sub);
  expect(r.status, r.text).toBe(200);
  return { id: r.data.device.id, sub };
}

export async function runRemindersCron(h: Harness): Promise<ReminderCronResult> {
  const r = await new Client().call<ReminderCronResult>('GET', '/api/cron/reminders', undefined, { headers: { authorization: `Bearer ${h.t.env.CRON_SECRET}` }, noCookie: true });
  expect(r.status, r.text).toBe(200);
  return r.data;
}

export async function runDailyCron(h: Harness): Promise<{ cleaned: Record<string, number> }> {
  const r = await new Client().call<{ cleaned: Record<string, number> }>('GET', '/api/cron/daily', undefined, { headers: { authorization: `Bearer ${h.t.env.CRON_SECRET}` }, noCookie: true });
  expect(r.status, r.text).toBe(200);
  return r.data;
}

export type OutboxRow = { id: string; status: string; attempts: number; next_attempt_at: number; last_error: string | null; push_subscription_id: string | null; notification_id: string | null; user_id: string };
export const pushOutbox = (h: Harness) =>
  h.rows<OutboxRow>("SELECT id, status, attempts, next_attempt_at, last_error, push_subscription_id, notification_id, user_id FROM notification_outbox WHERE channel = 'web_push' ORDER BY created_at, id");
