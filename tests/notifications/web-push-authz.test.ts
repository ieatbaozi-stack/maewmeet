// Web Push (ADR 0018 ข้อ 5 · กฎ 6) — ช่องว่างของเมทริกซ์สิทธิ์ที่ web-push.test.ts ยังไม่ครอบ
// (ไม่ทำซ้ำ: ไม่ล็อกอิน 401 · A ลบของ B · userId แปลก · manifest — อยู่ใน web-push.test.ts แล้ว · must_change_pin 403 + CSRF — sweep ใน must-change-pin/r16-hardening)
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { call, setupHarness, world, type Harness, type World } from '../appointments/util';
import { clearFakePush, disablePushEnv, enablePushEnv, fakePush, fakeSubscription, put, subscribe } from './push-util';

let h: Harness;
let w: World;
beforeEach(async () => {
  enablePushEnv();
  h = await setupHarness();
  w = await world(h);
});
afterEach(async () => {
  clearFakePush();
  disablePushEnv();
  await h.cleanup();
});

describe('Web Push สิทธิ์: ช่องว่างเมทริกซ์ A × B', () => {
  it('POST test ของ A ไม่ส่งไปเครื่องของ B (A ไม่มีเครื่อง = 404 · push service ไม่ถูกเรียก)', async () => {
    const theirs = await subscribe(w.b);
    const push = fakePush();
    const r = await call(w.a.c, 'POST', '/api/me/push/test');
    expect(r.status).toBe(404);
    expect(push.calls).toHaveLength(0);
    expect(await h.count('push_subscription WHERE id = ?', [theirs.id])).toBe(1);
  });

  it('GET ของ A ไม่มี id/จำนวนเครื่องของ B ปนมา · ของ B เห็นเฉพาะของตัวเอง', async () => {
    const theirs = await subscribe(w.b);
    const mine = await subscribe(w.a);
    const ga = await call<{ devices: { id: string }[] }>(w.a.c, 'GET', '/api/me/push');
    expect(ga.data.devices.map((d) => d.id)).toEqual([mine.id]);
    expect(ga.text).not.toContain(theirs.id);
    const gb = await call<{ devices: { id: string }[] }>(w.b.c, 'GET', '/api/me/push');
    expect(gb.data.devices.map((d) => d.id)).toEqual([theirs.id]);
  });

  it('DELETE id ของ B: ตอบ byte-identical กับ id ที่ไม่มี (status + headers สำคัญ + body) · ซ้ำกับ subscription id จริงของตัวเองที่ถูกลบแล้วก็เหมือนกัน', async () => {
    const theirs = await subscribe(w.b);
    const gone = await subscribe(w.a);
    expect((await call(w.a.c, 'DELETE', `/api/me/push/subscription/${gone.id}`)).status).toBe(200);
    const other = await call(w.a.c, 'DELETE', `/api/me/push/subscription/${theirs.id}`);
    const none = await call(w.a.c, 'DELETE', '/api/me/push/subscription/00000000-0000-4000-8000-000000000000');
    const deleted = await call(w.a.c, 'DELETE', `/api/me/push/subscription/${gone.id}`);
    for (const r of [other, none, deleted]) expect(r.status).toBe(404);
    expect(other.text).toBe(none.text);
    expect(other.text).toBe(deleted.text);
    expect(other.headers.get('content-type')).toBe(none.headers.get('content-type'));
    expect(other.headers.get('cache-control')).toBe(none.headers.get('cache-control'));
    expect(await h.count('push_subscription WHERE id = ?', [theirs.id])).toBe(1);
  });

  it('คีย์เกินใน body = 400 (PATCH userId · PUT userId/sessionId/user_id) และไม่เปลี่ยนสถานะ', async () => {
    const patch = await call(w.a.c, 'PATCH', '/api/me/push', { preview: 'hidden', userId: w.b.id });
    expect(patch.status).toBe(400);
    expect((await call<{ preview: string }>(w.a.c, 'GET', '/api/me/push')).data.preview).toBe('full');

    for (const extra of [{ userId: w.b.id }, { sessionId: 'x' }, { user_id: w.b.id }]) {
      const r = await put(w.a.c, '/api/me/push/subscription', { ...fakeSubscription(), ...extra });
      expect(r.status, JSON.stringify(extra)).toBe(400);
    }
    expect(await h.count('push_subscription')).toBe(0);

  });

  it('POST test ไม่มี schema ของ body (route ไม่อ่าน body) → {userId: B} ถูกเมิน: ส่งเฉพาะเครื่องของ session A ไม่แตะ B', async () => {
    const mine = await subscribe(w.a);
    await subscribe(w.b);
    const push = fakePush();
    const t = await call<{ sent: number; failed: number }>(w.a.c, 'POST', '/api/me/push/test', { userId: w.b.id });
    expect(t.status).toBe(200);
    expect(t.data).toEqual({ sent: 1, failed: 0 });
    expect(push.calls.map((c) => c.url)).toEqual([mine.sub.endpoint]);
  });

  it('PATCH preview ของ A ไม่กระทบ preview ของ B', async () => {
    expect((await call(w.a.c, 'PATCH', '/api/me/push', { preview: 'hidden' })).status).toBe(200);
    expect((await call<{ preview: string }>(w.b.c, 'GET', '/api/me/push')).data.preview).toBe('full');
  });
});
