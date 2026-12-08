// ADR 0018 Test requirements ข้อ 2–7 — Web Push ผ่าน route handler จริง + DB libSQL จริง + push service จำลอง (ห้ามยิงของจริง)
//  2 outbox · 3 dispatcher (ตาราง §5) · 4 วงจรชีวิต · 5 สิทธิ์ · 6 input/SSRF + rate limit · 7 ไม่มีความลับใน log/last_error
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateVAPIDKeys } from 'web-push';
import { DAY, GOOD_PIN, HOUR, MIN } from '../auth/harness';
import { Client, call, mustCreate, patch, post, setupHarness, world, type Harness, type Person, type World } from '../appointments/util';
import { dumpAllTables } from '../groups/harness';
import {
  VAPID,
  clearFakePush,
  disablePushEnv,
  enablePushEnv,
  fakePush,
  fakeSubscription,
  pushOutbox,
  put,
  runDailyCron,
  runRemindersCron,
  subscribe,
  type DeviceDto,
} from './push-util';
import { ROUTE_MANIFEST } from '@/app/api/_lib/manifest';
import { notify } from '@/lib/data/notifications/notify';
import { inTx } from '@/lib/data/tx';
import { dispatchWebPush } from '@/lib/integrations/push/dispatch';
import { vapidJwtMintCount } from '@/lib/integrations/push/client';
import { checkPushEndpoint, normalizePushKeys } from '@/lib/integrations/push/endpoint';
import { PUSH_DISPATCH, PUSH_MAX_DEVICES_PER_USER, PUSH_RATE_LIMITS } from '@/lib/shared/limits';

let h: Harness;
let w: World;

beforeEach(async () => {
  enablePushEnv();
  h = await setupHarness();
  w = await world(h);
  await h.rows('DELETE FROM notification');
});
afterEach(async () => {
  vi.restoreAllMocks();
  clearFakePush();
  disablePushEnv();
  await h.cleanup();
});

const del = <T = Record<string, unknown>>(p: Person, path: string) => call<T>(p.c, 'DELETE', path);
const myPush = (p: Person) => call<{ available: boolean; vapidPublicKey: string | null; preview: string; devices: DeviceDto[] }>(p.c, 'GET', '/api/me/push');
const dispatch = (opts: Parameters<typeof dispatchWebPush>[2] = {}) => dispatchWebPush(h.db, h.clock.now(), opts);

// ───────── 2. outbox ─────────
describe('ข้อ 2: notify() เขียน outbox web_push', () => {
  it('แถวละ (ผู้รับ × เครื่อง) ในธุรกรรมเดียวกับกระดิ่ง · ผู้ก่อเหตุ/ผู้ไม่มีเครื่องไม่มีแถว · payload = {kind}', async () => {
    await subscribe(w.a);
    await subscribe(w.a); // เครื่องที่สองของ a (endpoint ใหม่ — session เดียวกันได้ เช่นสองเบราว์เซอร์โปรไฟล์)
    await subscribe(w.m);
    await subscribe(w.b); // ผู้สร้างนัด — ไม่ได้รับของตัวเอง
    const ap = await mustCreate(w.b, w.gid);
    const rows = await pushOutbox(h);
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map((r) => r.user_id))).toEqual(new Set([w.a.id, w.m.id]));
    expect(rows.every((r) => r.status === 'pending' && r.notification_id !== null && r.push_subscription_id !== null)).toBe(true);
    const payloads = await h.rows<{ payload: string }>("SELECT payload FROM notification_outbox WHERE channel = 'web_push'");
    expect(payloads.map((p) => JSON.parse(p.payload))).toEqual(Array(3).fill({ kind: 'appointment.created' }));
    expect(JSON.stringify(payloads)).not.toContain(ap.title);
  });

  it('ไม่มี env VAPID = ไม่เขียน outbox (กระดิ่งยังได้)', async () => {
    await subscribe(w.a);
    disablePushEnv();
    await mustCreate(w.b, w.gid);
    expect(await pushOutbox(h)).toHaveLength(0);
    expect(await h.count("notification WHERE user_id = ? AND kind = 'appointment.created'", [w.a.id])).toBe(1);
  });

  it('ผู้รับที่ถูกตัดด้วยเพดาน unread = ไม่มีทั้งกระดิ่งและ push', async () => {
    await subscribe(w.a);
    const now = h.clock.now();
    await h.rows('DELETE FROM notification_outbox');
    // เติม unread ของกลุ่มนี้ให้ครบเพดาน (ค่าจาก limits)
    const { APPOINTMENT_NOTIFY_UNREAD_PER_GROUP_MAX: max } = await import('@/lib/shared/limits');
    for (let i = 0; i < max; i++) {
      await h.rows("INSERT INTO notification(id, user_id, kind, params, created_at) VALUES (?, ?, 'appointment.created', ?, ?)", [`seed-${i}`, w.a.id, JSON.stringify({ groupId: w.gid }), now]);
    }
    await mustCreate(w.b, w.gid);
    expect(await h.count("notification WHERE user_id = ? AND id NOT LIKE 'seed-%'", [w.a.id])).toBe(0);
    expect(await pushOutbox(h)).toHaveLength(0);
  });

  it('inject error ตอนเขียน outbox → rollback ทั้งเหตุการณ์ กระดิ่ง และ outbox', async () => {
    await subscribe(w.a);
    await h.rows("CREATE TRIGGER fail_push BEFORE INSERT ON notification_outbox WHEN NEW.channel = 'web_push' BEGIN SELECT RAISE(ABORT, 'SECRET-BOOM'); END");
    const r = await call(w.b.c, 'POST', `/api/groups/${w.gid}/appointments`, { title: 'จะไม่เกิด', startDate: '2026-10-24', startTime: '10:00', endDate: '2026-10-24', endTime: '11:00' });
    expect(r.status).toBe(500);
    expect(r.text).not.toContain('SECRET-BOOM');
    expect(await h.count('appointment')).toBe(0);
    expect(await h.count('notification')).toBe(0);
    expect(await h.count('notification_outbox')).toBe(0);
    await h.rows('DROP TRIGGER fail_push');
  });

  it('ทุกชนิดเข้า push (D5) — เช่น group.member.role_changed / pin_reset.cancelled_by_login ผ่าน notify() ตรง', async () => {
    await subscribe(w.a);
    await inTx(h.db, (tx) => notify(tx, { userIds: [w.a.id], kind: 'pin_reset.cancelled_by_login', params: {} }, h.clock.now()));
    const r = await patch(w.a.c, `/api/groups/${w.gid}/members/${w.c.id}`, { role: 'moderator' });
    expect(r.status).toBe(200);
    expect((await pushOutbox(h)).length).toBe(1); // c ไม่มีเครื่อง · a ได้แถวจาก pin_reset
    await subscribe(w.c);
    await patch(w.a.c, `/api/groups/${w.gid}/members/${w.c.id}`, { role: 'member' });
    expect((await pushOutbox(h)).length).toBe(2);
  });
});

// ───────── 3. dispatcher ─────────
describe('ข้อ 3: dispatcher (push service จำลอง · ตาราง §5)', () => {
  it('201 → sent · last_success_at · ส่งครั้งเดียว · header ครบ (TTL/Urgency/VAPID/aes128gcm) · ไม่ตาม redirect · body เข้ารหัส', async () => {
    const { id, sub } = await subscribe(w.a);
    await mustCreate(w.b, w.gid);
    const push = fakePush();
    const res = await runRemindersCron(h);
    expect(res.push).toMatchObject({ enabled: true, sent: 1 });
    expect(push.calls).toHaveLength(1);
    const c = push.calls[0]!;
    expect(c.url).toBe(sub.endpoint);
    expect(c.redirect).toBe('manual');
    expect(c.headers.TTL).toBe('86400');
    expect(c.headers.Urgency).toBe('normal');
    expect(c.headers['Content-Encoding']).toBe('aes128gcm');
    expect(c.headers.Authorization).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/);
    expect(c.headers.Authorization).toContain(`k=${VAPID.publicKey}`);
    expect(c.bodyBytes).toBeGreaterThan(100);
    expect((await pushOutbox(h))[0]).toMatchObject({ status: 'sent', attempts: 1, last_error: null });
    const s = await h.rows<{ last_success_at: number; failure_count: number }>('SELECT last_success_at, failure_count FROM push_subscription WHERE id = ?', [id]);
    expect(s[0]).toMatchObject({ last_success_at: h.clock.now(), failure_count: 0 });
    await runRemindersCron(h);
    expect(push.calls).toHaveLength(1);
  });

  it('404 / 410 → ลบ subscription + แถวค้างของเครื่องนั้น (cascade)', async () => {
    for (const status of [404, 410]) {
      const { id } = await subscribe(w.a);
      await mustCreate(w.b, w.gid, { title: `นัด ${status}` });
      await mustCreate(w.b, w.gid, { title: `นัดสอง ${status}`, startTime: '12:00', endTime: '13:00' });
      fakePush([{ status }]);
      await dispatch();
      expect(await h.count('push_subscription WHERE id = ?', [id])).toBe(0);
      expect(await h.count('notification_outbox WHERE push_subscription_id = ?', [id])).toBe(0);
    }
  });

  it('413 → dead PUSH_HTTP_413 · 400/403 → dead + รหัส + reason ของ Apple (คำล้วน)', async () => {
    await subscribe(w.a);
    await mustCreate(w.b, w.gid);
    fakePush([{ status: 413 }]);
    await dispatch();
    expect((await pushOutbox(h))[0]).toMatchObject({ status: 'dead', last_error: 'PUSH_HTTP_413' });

    await h.rows('DELETE FROM notification_outbox');
    await mustCreate(w.b, w.gid, { title: 'b', startTime: '12:00', endTime: '13:00' });
    fakePush([{ status: 403, body: JSON.stringify({ reason: 'BadJwtToken' }) }]);
    await dispatch();
    expect((await pushOutbox(h))[0]).toMatchObject({ status: 'dead', last_error: 'PUSH_HTTP_403:BadJwtToken' });

    await h.rows('DELETE FROM notification_outbox');
    await mustCreate(w.b, w.gid, { title: 'c', startTime: '14:00', endTime: '15:00' });
    fakePush([{ status: 400, body: JSON.stringify({ reason: 'https://evil.example/<script>' }) }]);
    await dispatch();
    expect((await pushOutbox(h))[0]).toMatchObject({ status: 'dead', last_error: 'PUSH_HTTP_400' });
  });

  it('429 เคารพ Retry-After (ไม่เร็วกว่า backoff) · ไม่นับ failure_count', async () => {
    const { id } = await subscribe(w.a);
    await mustCreate(w.b, w.gid);
    fakePush([{ status: 429, headers: { 'retry-after': '600' } }]);
    const t0 = h.clock.now();
    await dispatch();
    let row = (await pushOutbox(h))[0]!;
    expect(row).toMatchObject({ status: 'pending', attempts: 1, last_error: 'PUSH_HTTP_429' });
    expect(Number(row.next_attempt_at)).toBe(t0 + 600_000);
    // Retry-After สั้นกว่า backoff → ใช้ backoff
    h.clock.set(t0 + 600_000);
    const t1 = h.clock.now();
    fakePush([{ status: 429, headers: { 'retry-after': '1' } }]);
    await dispatch();
    row = (await pushOutbox(h))[0]!;
    expect(Number(row.next_attempt_at)).toBe(t1 + 4 * MIN);
    expect((await h.rows<{ f: number }>('SELECT failure_count AS f FROM push_subscription WHERE id = ?', [id]))[0]!.f).toBe(0);
  });

  it('5xx/timeout/เครือข่าย: retry ≤ 5 ครั้ง backoff 2^attempts นาที · failure_count += 1 · แล้ว dead', async () => {
    const { id } = await subscribe(w.a);
    await mustCreate(w.b, w.gid);
    fakePush([{ status: 500 }, 'timeout', 'network', { status: 503 }, { status: 502 }]);
    const expected = [2, 4, 8, 16];
    for (let i = 0; i < 5; i++) {
      const t = h.clock.now();
      await dispatch();
      const row = (await pushOutbox(h))[0]!;
      expect(Number(row.attempts)).toBe(i + 1);
      if (i < 4) {
        expect(row.status).toBe('pending');
        expect(Number(row.next_attempt_at)).toBe(t + expected[i]! * MIN);
        // ยังไม่ถึงเวลา = ไม่ลอง
        h.clock.set(Number(row.next_attempt_at) - 1);
        await dispatch();
        expect(Number((await pushOutbox(h))[0]!.attempts)).toBe(i + 1);
        h.clock.set(Number(row.next_attempt_at));
      } else {
        expect(row).toMatchObject({ status: 'dead', last_error: 'PUSH_HTTP_502' });
      }
    }
    expect((await pushOutbox(h))[0]!.last_error).toBe('PUSH_HTTP_502');
    expect((await h.rows<{ f: number }>('SELECT failure_count AS f FROM push_subscription WHERE id = ?', [id]))[0]!.f).toBe(5);
  });

  it('รหัสของ timeout/เครือข่าย', async () => {
    await subscribe(w.a);
    await mustCreate(w.b, w.gid);
    fakePush(['timeout']);
    await dispatch();
    expect((await pushOutbox(h))[0]!.last_error).toBe('PUSH_TIMEOUT');
    h.clock.advance(2 * MIN);
    fakePush(['network']);
    await dispatch();
    expect((await pushOutbox(h))[0]!.last_error).toBe('PUSH_NETWORK');
  });

  it('redirect ไม่ตาม → dead PUSH_REDIRECT', async () => {
    await subscribe(w.a);
    await mustCreate(w.b, w.gid);
    fakePush([{ status: 307, headers: { location: 'http://169.254.169.254/' } }]);
    await dispatch();
    expect((await pushOutbox(h))[0]).toMatchObject({ status: 'dead', last_error: 'PUSH_REDIRECT' });
  });

  it('S3: ตรวจ endpoint ซ้ำตอนส่งจริง — นอก allowlist / ผิดรูป → dead PUSH_HOST โดยไม่ยิง fetch (ทั้ง dispatch และ test)', async () => {
    const { id } = await subscribe(w.a);
    await mustCreate(w.b, w.gid);
    for (const badEndpoint of ['https://evil.example/wp/1', 'http://web.push.apple.com/1', 'https://169.254.169.254/latest']) {
      await h.rows('UPDATE push_subscription SET endpoint = ? WHERE id = ?', [badEndpoint, id]);
      await h.rows("UPDATE notification_outbox SET status = 'pending', attempts = 0, next_attempt_at = 0, last_error = NULL WHERE channel = 'web_push'");
      const push = fakePush();
      await dispatch();
      expect(push.calls, badEndpoint).toHaveLength(0);
      expect((await pushOutbox(h))[0]).toMatchObject({ status: 'dead', last_error: 'PUSH_HOST' });

      const testRes = await post<{ sent: number; failed: number }>(w.a.c, '/api/me/push/test');
      expect(testRes.status).toBe(200);
      expect(testRes.data).toEqual({ sent: 0, failed: 1 });
      expect(push.calls, badEndpoint).toHaveLength(0);
    }
  });

  it('อ่านในแอปแล้ว → ไม่ส่ง (dead READ) · ถูกแทนที่ → ไม่ส่ง (dead SUPERSEDED)', async () => {
    await subscribe(w.a);
    const ap = await mustCreate(w.b, w.gid);
    const r = await post(w.a.c, '/api/me/notifications/read', { all: true });
    expect(r.status).toBe(200);
    const push = fakePush();
    await dispatch();
    expect(push.calls).toHaveLength(0);
    expect((await pushOutbox(h))[0]).toMatchObject({ status: 'dead', last_error: 'READ' });

    // appointment.updated สองครั้งติด → แถวแรกถูกแทนที่ (notification_id = NULL)
    await h.rows('DELETE FROM notification_outbox');
    expect((await patch(w.b.c, `/api/appointments/${ap.id}`, { startDate: '2026-10-24', startTime: '12:00', endDate: '2026-10-24', endTime: '13:00' })).status).toBe(200);
    expect((await patch(w.b.c, `/api/appointments/${ap.id}`, { startDate: '2026-10-24', startTime: '14:00', endDate: '2026-10-24', endTime: '15:00' })).status).toBe(200);
    const before = await pushOutbox(h);
    const forA = before.filter((x) => x.user_id === w.a.id);
    expect(forA).toHaveLength(2);
    expect(forA.filter((x) => x.notification_id === null)).toHaveLength(1);
    await dispatch();
    const after = (await pushOutbox(h)).filter((x) => x.user_id === w.a.id);
    expect(after.map((x) => x.last_error).sort()).toEqual(['SUPERSEDED', null]);
    expect(push.calls).toHaveLength(1);
    expect(push.calls[0]!.headers.Topic).toMatch(/^[A-Za-z0-9_-]{1,32}$/);
  });

  it('เจ้าของไม่ควรเห็นแล้ว (ออกจากกลุ่มก่อนส่ง) → ไม่ส่ง (dead NOT_VISIBLE)', async () => {
    await subscribe(w.c);
    await mustCreate(w.b, w.gid);
    expect((await post(w.c.c, `/api/groups/${w.gid}/leave`)).status).toBe(200);
    const push = fakePush();
    await dispatch();
    expect(push.calls).toHaveLength(0);
    expect((await pushOutbox(h)).find((r) => r.user_id === w.c.id)).toMatchObject({ status: 'dead', last_error: 'NOT_VISIBLE' });
  });

  it('after() กับ cron พร้อมกัน (ids + ทั้งคิว) ไม่ส่งซ้ำ', async () => {
    await subscribe(w.a);
    await subscribe(w.m);
    await mustCreate(w.b, w.gid);
    const ids = (await pushOutbox(h)).map((r) => r.id);
    const push = fakePush();
    await Promise.all([dispatch({ ids }), dispatch(), runRemindersCron(h), dispatch({ ids })]);
    expect(push.calls).toHaveLength(2);
    expect((await pushOutbox(h)).every((r) => r.status === 'sent')).toBe(true);
  });

  it('เครื่องหนึ่งล้ม เครื่องอื่นยังได้', async () => {
    const one = await subscribe(w.a);
    const two = await subscribe(w.a, fakeSubscription('fcm.googleapis.com'));
    await mustCreate(w.b, w.gid);
    fakePush([], new Map([[one.sub.endpoint, { status: 500 }]]));
    await dispatch();
    const rows = await pushOutbox(h);
    expect(rows.find((r) => r.push_subscription_id === one.id)).toMatchObject({ status: 'pending', last_error: 'PUSH_HTTP_500' });
    expect(rows.find((r) => r.push_subscription_id === two.id)).toMatchObject({ status: 'sent' });
  });

  it('JWT ใช้ซ้ำภายใน 1 ชม. ต่อ aud · aud ต่างกัน = JWT แยก · ใกล้หมดอายุ (< 1 ชม.) สร้างใหม่', async () => {
    await subscribe(w.a);
    await subscribe(w.m);
    await subscribe(w.c, fakeSubscription('fcm.googleapis.com'));
    const push = fakePush();
    const base = vapidJwtMintCount();
    await mustCreate(w.b, w.gid);
    await dispatch();
    expect(push.calls).toHaveLength(3);
    expect(vapidJwtMintCount() - base).toBe(2); // apple 1 + fcm 1
    const apple = push.calls.filter((c) => c.url.includes('push.apple.com')).map((c) => c.headers.Authorization);
    expect(new Set(apple).size).toBe(1);

    h.clock.advance(HOUR);
    await mustCreate(w.b, w.gid, { title: 'อีกนัด', startTime: '12:00', endTime: '13:00' });
    await dispatch();
    expect(vapidJwtMintCount() - base).toBe(2); // ยังใช้ของเดิม (เหลืออายุ 11 ชม.)

    h.clock.advance(11 * HOUR + MIN); // เหลือ < 1 ชม.
    await mustCreate(w.b, w.gid, { title: 'นัดสาม', startTime: '14:00', endTime: '15:00' });
    await dispatch();
    expect(vapidJwtMintCount() - base).toBe(4);
  });

  it('เตือนนัด: นัดเลื่อน/ยกเลิก/เลยเวลา minLead → ไม่ส่ง · ปกติ Urgency high และ TTL ถึงเวลาเริ่ม', async () => {
    await subscribe(w.a);
    const ap = await mustCreate(w.b, w.gid);
    await post(w.a.c, '/api/me/notifications/read', { all: true });
    await h.rows('DELETE FROM notification_outbox');
    expect((await put(w.a.c, `/api/appointments/${ap.id}/rsvp`, { response: 'going' })).status).toBe(200);
    await h.rows('DELETE FROM notification_outbox');
    h.clock.set(ap.startAt - DAY);
    const push = fakePush();
    await runRemindersCron(h);
    const call1 = push.calls.find((c) => c.headers.Urgency === 'high');
    expect(call1, JSON.stringify(push.calls.map((c) => c.headers))).toBeDefined();
    expect(Number(call1!.headers.TTL)).toBe(DAY / 1000);

    // เตือน 1 ชม.: ยกเลิกนัดก่อนส่ง → STALE
    clearFakePush();
    await h.rows("UPDATE appointment SET status = 'cancelled' WHERE id = ?", [ap.id]);
    await h.rows("UPDATE notification_outbox SET status = 'pending', attempts = 0, next_attempt_at = 0, last_error = NULL WHERE channel = 'web_push'");
    await h.rows('UPDATE notification SET read_at = NULL');
    const push2 = fakePush();
    await dispatch();
    expect(push2.calls).toHaveLength(0);
    expect((await pushOutbox(h)).every((r) => r.last_error === 'STALE')).toBe(true);
  });

  it('คีย์ VAPID หมุน → แถวของ subscription คีย์เก่า dead VAPID_KEY_CHANGED (ไม่ส่ง)', async () => {
    await subscribe(w.a);
    await mustCreate(w.b, w.gid);
    enablePushEnv(generateVAPIDKeys());
    const push = fakePush();
    await dispatch();
    expect(push.calls).toHaveLength(0);
    expect((await pushOutbox(h))[0]).toMatchObject({ status: 'dead', last_error: 'VAPID_KEY_CHANGED' });
  });

  it('cron รายวัน: ลบ subscription ที่ล้ม ≥ 10 · outbox web_push sent/dead เก่ากว่า 90 วัน', async () => {
    const { id } = await subscribe(w.a);
    const ok = await subscribe(w.m);
    await h.rows('UPDATE push_subscription SET failure_count = ? WHERE id = ?', [PUSH_DISPATCH.deleteAfterFailures, id]);
    await h.rows('UPDATE push_subscription SET failure_count = ? WHERE id = ?', [PUSH_DISPATCH.deleteAfterFailures - 1, ok.id]);
    await mustCreate(w.b, w.gid);
    await h.rows("UPDATE notification_outbox SET status = 'sent', created_at = ? WHERE push_subscription_id = ?", [h.clock.now() - 91 * DAY, ok.id]);
    const r = await runDailyCron(h);
    expect(r.cleaned.deadPushSubscriptions).toBe(1);
    expect(r.cleaned.oldLineOutbox).toBe(1);
    expect(await h.count('push_subscription WHERE id = ?', [id])).toBe(0);
    expect(await h.count('push_subscription WHERE id = ?', [ok.id])).toBe(1);
    expect(await pushOutbox(h)).toHaveLength(0);
  });
});

// ───────── 4. วงจรชีวิต ─────────
describe('ข้อ 4: วงจรชีวิต subscription ผูก session', () => {
  it('logout ลบเฉพาะ subscription ของ session นั้น', async () => {
    const phone = await subscribe(w.a);
    const laptop = new Client();
    expect((await laptop.login('alice', GOOD_PIN)).status).toBe(200);
    const pa: Person = { ...w.a, c: laptop };
    const lap = await subscribe(pa);
    expect((await post(w.a.c, '/api/auth/logout')).status).toBe(200);
    expect(await h.count('push_subscription WHERE id = ?', [phone.id])).toBe(0);
    expect(await h.count('push_subscription WHERE id = ?', [lap.id])).toBe(1);
  });

  it('logout-all / เปลี่ยน PIN (เหลือเครื่องนี้) / ระงับ / ลบบัญชี / session หมดอายุ (cron)', async () => {
    // logout-all
    await subscribe(w.a);
    expect((await post(w.a.c, '/api/auth/logout-all')).status).toBe(200);
    expect(await h.count('push_subscription WHERE user_id = ?', [w.a.id])).toBe(0);

    // เปลี่ยน PIN: เครื่องอื่นหาย เครื่องที่เปลี่ยนอยู่ต่อ
    const other = new Client();
    expect((await other.login('mod', GOOD_PIN)).status).toBe(200);
    const mine = await subscribe(w.m);
    const theirs = await subscribe({ ...w.m, c: other });
    expect((await post(w.m.c, '/api/auth/pin', { newPin: '482915', newPinConfirm: '482915', currentPin: GOOD_PIN })).status).toBe(200);
    expect(await h.count('push_subscription WHERE id = ?', [mine.id])).toBe(1);
    expect(await h.count('push_subscription WHERE id = ?', [theirs.id])).toBe(0);

    // ระงับโดย super admin
    await subscribe(w.c);
    expect((await post(w.boss.c, `/api/admin/users/${w.c.id}/suspend`)).status).toBe(200);
    expect(await h.count('push_subscription WHERE user_id = ?', [w.c.id])).toBe(0);

    // ลบบัญชี
    await subscribe(w.b);
    const d = await post(w.b.c, '/api/me/delete', { pin: GOOD_PIN, confirmUsername: 'bob' });
    expect(d.status, d.text).toBe(200);
    expect(await h.count('push_subscription WHERE user_id = ?', [w.b.id])).toBe(0);

    // session หมดอายุ → แถวยังอยู่จนกว่า cron จะกวาด แต่ dispatcher ไม่ส่ง (STALE) · cron รายวันลบ session → subscription หาย
    const o = await subscribe(w.o);
    await h.rows('UPDATE session SET expires_at = ? WHERE user_id = ?', [h.clock.now() - 1, w.o.id]);
    await inTx(h.db, (tx) => notify(tx, { userIds: [w.o.id], kind: 'pin_reset.cancelled_by_login', params: {} }, h.clock.now()));
    const push = fakePush();
    await dispatch();
    expect(push.calls).toHaveLength(0);
    expect((await pushOutbox(h)).find((r) => r.push_subscription_id === o.id)).toMatchObject({ status: 'dead', last_error: 'STALE' });
    await runDailyCron(h);
    expect(await h.count('push_subscription WHERE id = ?', [o.id])).toBe(0);
  });

  it('endpoint เดิมสลับบัญชีบนเครื่องเดียว → เป็นของบัญชีใหม่คนเดียว · แถวค้างของบัญชีเดิมไม่ไปเครื่องนี้', async () => {
    const { sub } = await subscribe(w.a);
    await mustCreate(w.b, w.gid); // a มีแถวค้าง
    expect((await pushOutbox(h)).length).toBe(1);
    const r = await put<{ device: DeviceDto }>(w.c.c, '/api/me/push/subscription', sub);
    expect(r.status).toBe(200);
    const rows = await h.rows<{ user_id: string }>('SELECT user_id FROM push_subscription');
    expect(rows).toEqual([{ user_id: w.c.id }]);
    expect(await pushOutbox(h)).toHaveLength(0);
    expect((await myPush(w.a)).data.devices).toEqual([]);
  });

  it('upsert ซ้ำ = แถวเดิม (ไม่เพิ่ม) · isThisSession ถูก · เกินเพดานเครื่อง → ลบตัว last_seen_at เก่าสุด', async () => {
    const first = await subscribe(w.a);
    const again = await put<{ device: DeviceDto }>(w.a.c, '/api/me/push/subscription', first.sub);
    expect(again.data.device.id).toBe(first.id);
    expect(await h.count('push_subscription WHERE user_id = ?', [w.a.id])).toBe(1);
    const ids = [first.id];
    for (let i = 1; i < PUSH_MAX_DEVICES_PER_USER; i++) {
      h.clock.advance(MIN);
      ids.push((await subscribe(w.a)).id);
    }
    // ไม่ให้ rate limit ของการเขียนบัง: ล้างถัง
    await h.rows("DELETE FROM rate_limit_bucket WHERE key LIKE 'push:%'");
    h.clock.advance(MIN);
    const extra = await subscribe(w.a);
    const left = (await h.rows<{ id: string }>('SELECT id FROM push_subscription WHERE user_id = ?', [w.a.id])).map((r) => r.id);
    expect(left).toHaveLength(PUSH_MAX_DEVICES_PER_USER);
    expect(left).not.toContain(first.id);
    expect(left).toContain(extra.id);
    const me = await myPush(w.a);
    expect(me.data.devices.every((d) => d.isThisSession)).toBe(true);
    expect(JSON.stringify(me.json)).not.toMatch(/endpoint|p256dh|auth"/);
  });
});

// ───────── 5. สิทธิ์ ─────────
describe('ข้อ 5: สิทธิ์ (กฎ 6)', () => {
  const PUSH_ROUTES = [
    ['GET', '/api/me/push'],
    ['PATCH', '/api/me/push'],
    ['PUT', '/api/me/push/subscription'],
    ['DELETE', '/api/me/push/subscription/:id'],
    ['POST', '/api/me/push/test'],
  ] as const;

  it('ทุก endpoint อยู่ใน manifest (auth: actor · action self.*)', () => {
    for (const [method, path] of PUSH_ROUTES) {
      const e = ROUTE_MANIFEST.find((x) => x.method === method && x.path === path);
      expect(e, `${method} ${path}`).toBeDefined();
      expect(e!.auth).toBe('actor');
      expect(e!.action).toMatch(/^self\./);
    }
  });

  it('ไม่ล็อกอิน = 401 ทุก endpoint', async () => {
    const anon = { ...w.a, c: new Client() };
    const bodies: Record<string, unknown> = { PATCH: { preview: 'hidden' }, PUT: fakeSubscription(), POST: {}, DELETE: {} };
    for (const [method, path] of PUSH_ROUTES) {
      const r = await call(anon.c, method as 'GET', path.replace(':id', 'x'), bodies[method]);
      expect(r.status, `${method} ${path}`).toBe(401);
      expect(r.code).toBe('AUTH_REQUIRED');
    }
  });

  it('A ลบ subscription ของ B ไม่ได้ (404 เหมือนไม่มี) · ของ B ยังอยู่', async () => {
    const theirs = await subscribe(w.b);
    const r1 = await del(w.a, `/api/me/push/subscription/${theirs.id}`);
    const r2 = await del(w.a, '/api/me/push/subscription/not-exist');
    expect(r1.status).toBe(404);
    expect(r1.text).toBe(r2.text);
    expect(await h.count('push_subscription WHERE id = ?', [theirs.id])).toBe(1);
    expect((await del(w.b, `/api/me/push/subscription/${theirs.id}`)).status).toBe(200);
    expect(await h.count('push_subscription WHERE id = ?', [theirs.id])).toBe(0);
  });

  it('GET เห็นเฉพาะเครื่องของตัวเอง · ไม่รับ userId จาก client (คีย์แปลก = 400)', async () => {
    await subscribe(w.b);
    expect((await myPush(w.a)).data.devices).toEqual([]);
    const r = await put(w.a.c, '/api/me/push/subscription', { ...fakeSubscription(), userId: w.b.id });
    expect(r.status).toBe(400);
    expect(r.json.error?.params).toMatchObject({ fields: { userId: 'UNKNOWN_FIELD' } });
  });

  it('ไม่มี env: GET available false · PUT/test = FEATURE_DISABLED · PATCH preview ยังตั้งได้', async () => {
    disablePushEnv();
    const g = await myPush(w.a);
    expect(g.data).toMatchObject({ available: false, vapidPublicKey: null, preview: 'full', devices: [] });
    expect((await put(w.a.c, '/api/me/push/subscription', fakeSubscription())).code).toBe('FEATURE_DISABLED');
    expect((await post(w.a.c, '/api/me/push/test')).code).toBe('FEATURE_DISABLED');
    const p = await call<{ preview: string }>(w.a.c, 'PATCH', '/api/me/push', { preview: 'hidden' });
    expect(p.data).toEqual({ preview: 'hidden' });
  });

  it('PATCH preview hidden → push ถัดไปเป็นข้อความกลาง (ไม่มีชื่อนัด/กลุ่ม) · ค่านอกชุด = 400', async () => {
    expect((await call(w.a.c, 'PATCH', '/api/me/push', { preview: 'partial' })).status).toBe(400);
    expect((await call(w.a.c, 'PATCH', '/api/me/push', { preview: 'hidden' })).status).toBe(200);
    expect((await myPush(w.a)).data.preview).toBe('hidden');
  });

  it('POST test: ส่งไปเครื่องของ session นี้เท่านั้น · ไม่เขียนกระดิ่ง · ไม่มีเครื่อง = 404 · 410 = ลบ', async () => {
    expect((await post(w.a.c, '/api/me/push/test')).status).toBe(404);
    const mine = await subscribe(w.a);
    const other = new Client();
    await other.login('alice', GOOD_PIN);
    await subscribe({ ...w.a, c: other });
    const push = fakePush();
    const r = await post<{ sent: number; failed: number }>(w.a.c, '/api/me/push/test');
    expect(r.status, r.text).toBe(200);
    expect(r.data).toEqual({ sent: 1, failed: 0 });
    expect(push.calls.map((c) => c.url)).toEqual([mine.sub.endpoint]);
    expect(await h.count('notification')).toBe(0);
    fakePush([{ status: 410 }]);
    expect((await post<{ sent: number; failed: number }>(w.a.c, '/api/me/push/test')).data).toEqual({ sent: 0, failed: 1 });
    expect(await h.count('push_subscription WHERE id = ?', [mine.id])).toBe(0);
  });
});

// ───────── 6. input / SSRF / rate limit ─────────
describe('ข้อ 6: ตรวจ input กัน SSRF + rate limit', () => {
  const ok = fakeSubscription();
  const bad: [string, unknown][] = [
    ['http:', { ...ok, endpoint: ok.endpoint.replace('https:', 'http:') }],
    ['IP ตรง', { ...ok, endpoint: 'https://169.254.169.254/latest' }],
    ['IPv6', { ...ok, endpoint: 'https://[::1]/x' }],
    ['localhost', { ...ok, endpoint: 'https://localhost/x' }],
    ['userinfo', { ...ok, endpoint: 'https://user:pw@web.push.apple.com/x' }],
    ['พอร์ตแปลก', { ...ok, endpoint: 'https://web.push.apple.com:8443/x' }],
    ['นอก allowlist', { ...ok, endpoint: 'https://evil.example/x' }],
    ['คล้าย allowlist', { ...ok, endpoint: 'https://push.apple.com.evil.example/x' }],
    ['ต่อท้ายไม่ขอบ label', { ...ok, endpoint: 'https://evilpush.apple.com/x' }],
    ['fragment', { ...ok, endpoint: `${ok.endpoint}#x` }],
    ['ยาวเกิน', { ...ok, endpoint: `https://web.push.apple.com/${'a'.repeat(1100)}` }],
    ['p256dh ผิดขนาด', { ...ok, keys: { ...ok.keys, p256dh: Buffer.alloc(33, 4).toString('base64url') } }],
    ['p256dh ไม่ขึ้นต้น 0x04', { ...ok, keys: { ...ok.keys, p256dh: Buffer.alloc(65, 2).toString('base64url') } }],
    ['auth ผิดขนาด', { ...ok, keys: { ...ok.keys, auth: Buffer.alloc(15).toString('base64url') } }],
    ['ไม่มี keys', { endpoint: ok.endpoint }],
  ];
  for (const [name, body] of bad) {
    it(`400: ${name}`, async () => {
      const r = await put(w.a.c, '/api/me/push/subscription', body);
      expect(r.status, r.text).toBe(400);
      expect(r.code).toBe('VALIDATION');
      expect(r.text).not.toContain('169.254');
      expect(await h.count('push_subscription')).toBe(0);
    });
  }

  it('allowlist: Apple/FCM/Mozilla/WNS ผ่าน', () => {
    for (const host of ['web.push.apple.com', 'api.push.apple.com', 'fcm.googleapis.com', 'updates.push.services.mozilla.com', 'wns2-sg2p.notify.windows.com']) {
      expect(checkPushEndpoint(`https://${host}/abc`).ok, host).toBe(true);
    }
    expect(normalizePushKeys(ok.keys)).toEqual(ok.keys);
  });

  it('rate limit: PUT/DELETE/PATCH 20 ครั้ง/10 นาที · test 3 ครั้ง/10 นาที → 429 + Retry-After', async () => {
    for (let i = 0; i < PUSH_RATE_LIMITS.write.limit; i++) expect((await call(w.a.c, 'PATCH', '/api/me/push', { preview: 'full' })).status).toBe(200);
    const r = await put(w.a.c, '/api/me/push/subscription', fakeSubscription());
    expect(r.status).toBe(429);
    expect(Number(r.headers.get('retry-after'))).toBeGreaterThan(0);
    await subscribe(w.m);
    fakePush();
    for (let i = 0; i < PUSH_RATE_LIMITS.test.limit; i++) expect((await post(w.m.c, '/api/me/push/test')).status).toBe(200);
    expect((await post(w.m.c, '/api/me/push/test')).status).toBe(429);
  });
});

// ───────── 7. ไม่มีความลับใน log / last_error ─────────
describe('ข้อ 7: ไม่มี endpoint/p256dh/auth/JWT/private key ใน log และนอกตาราง push_subscription', () => {
  it('ทั้ง flow (ลงทะเบียน → ส่งสำเร็จ/ล้มทุกแบบ → ทดสอบ → ลบ) ไม่รั่ว', async () => {
    const logs: string[] = [];
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logs.push(a.map(String).join(' ')));
    const a1 = await subscribe(w.a);
    const m1 = await subscribe(w.m);
    const c1 = await subscribe(w.c, fakeSubscription('fcm.googleapis.com'));
    const push = fakePush([], new Map([[m1.sub.endpoint, { status: 403, body: JSON.stringify({ reason: 'VapidPkHashMismatch' }) }], [c1.sub.endpoint, { status: 500, body: 'oops' }]]));
    await mustCreate(w.b, w.gid);
    await dispatch();
    fakePush([{ status: 410 }]);
    await post(w.a.c, '/api/me/push/test');
    const jwts = push.calls.map((c) => c.headers.Authorization!.match(/t=([^,]+)/)![1]!);
    expect(jwts.length).toBeGreaterThan(0);
    const secrets = [a1.sub.endpoint, m1.sub.endpoint, c1.sub.endpoint, a1.sub.keys.p256dh, a1.sub.keys.auth, m1.sub.keys.auth, VAPID.privateKey, ...jwts];
    const joined = logs.join('\n');
    for (const s of secrets) expect(joined).not.toContain(s);
    const lastErrors = (await h.rows<{ e: string | null }>('SELECT last_error AS e FROM notification_outbox')).map((r) => r.e).filter((e): e is string => e !== null);
    for (const e of lastErrors) expect(e).toMatch(/^[A-Z0-9_:a-zA-Z]+$/);
    // ฐาน: ค่าลับต้องไม่อยู่นอกตาราง push_subscription
    await h.rows('DELETE FROM push_subscription');
    const dump = await dumpAllTables(h);
    for (const s of secrets) expect(dump).not.toContain(s);
  });
});

