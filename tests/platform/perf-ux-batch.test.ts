// Perf/UX P1–P2 (PERF_UX_CONTRACT §3): ฟังก์ชันใหม่ของรอบนี้ = ทางเดิมทุกค่า + ลำดับ "ตรวจสิทธิ์ก่อน อ่านทีหลัง" คงเดิม
//  - readBatch: ผลเท่าการ await ทีละคำสั่ง · ใน tx (ไม่มี batch) รันในธุรกรรมเดิม · 1 การเรียก DB ต่อ batch
//  - repo แบบ builder + ตัวแปลงผล (trimSharedBusy · mergeGoingBusy · guestGoingBusyRowsOf · membersOf) = ฟังก์ชันเดิม (รวมกรณีถูกตัดที่เพดาน)
//  - loadMembersAndBusy: สมาชิก = listMembers · 2 การเรียก DB (batch + going "vm") แทน 4
//  - openCalendarPage / openAvailabilityPage = listMyGroups → chooseCalendarGroup → openGroup*(choice.gid) ทุกกรณีของ ?g= / คุกกี้
//    · ด่านบัญชี (PIN ต้องเปลี่ยน / anonymous) ตัดก่อนแตะ DB เลย (0 query) · ?g= ของกลุ่มที่ไม่ใช่ของฉันไม่ถูกส่งออก
//  - countMyUnreadNotifications = listMyNotifications(…).unreadCount · ด่านเดียวกัน
// ผลก่อน-หลังระดับ JSON ของ API อยู่ที่ tests/platform/perf-ux-golden.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Client as LibsqlClient } from '@libsql/client';
import { getDb } from '@/db/client';
import { readBatch } from '@/lib/data/batch';
import { dataCtx } from '@/lib/data/context';
import { guestGoingBusyInGroupQuery, guestGoingBusyRowsOf, listGuestGoingBusyInGroup } from '@/lib/data/repos/appointment-guest';
import { goingBusyInGroupQuery, listGoingBusyInGroup, listSharedBusyInGroup, mergeGoingBusy, sharedBusyInGroupQuery, trimSharedBusy } from '@/lib/data/repos/busy';
import { listMembers, membersOf, membersQuery } from '@/lib/data/repos/group-member';
import { countUnreadVisibleNotifications, listVisibleNotifications, unreadCountOf, unreadVisibleCountQuery, visibleNotificationsQuery } from '@/lib/data/repos/notification';
import { openGroupAvailability } from '@/lib/data/services/availability';
import { openGroupCalendar } from '@/lib/data/services/calendar';
import { openAvailabilityPage, openCalendarPage } from '@/lib/data/services/calendar-page';
import { listMyGroups } from '@/lib/data/services/groups';
import { loadMembersAndBusy } from '@/lib/data/services/member-busy';
import { countMyUnreadNotifications, listMyNotifications } from '@/lib/data/services/notifications';
import type { Actor, UserActor } from '@/lib/rbac/types';
import { chooseCalendarGroup } from '@/lib/shared/current-group-cookie';
import { AppError } from '@/lib/shared/errors';
import { newId } from '@/lib/shared/id';
import { get, join, makeGroup, person, post, setupHarness, type Harness, type Person } from '../groups/harness';
import { put } from '../appointments/util';

const START = Date.UTC(2026, 10, 1, 3); // 2026-11-01 10:00 BKK
const FROM = Date.UTC(2026, 9, 31, 17); // 2026-11-01 00:00 BKK
const TO = Date.UTC(2026, 10, 30, 17); // 2026-12-01 00:00 BKK
const RANGE = { from: '2026-11-01', to: '2026-11-30' };

let h: Harness;
let a: Person, b: Person, d: Person, lonely: Person, outsider: Person;
let main = '';
let other = '';
let notMine = '';

const actorOf = (p: Person, extra: Partial<UserActor> = {}): UserActor => ({ kind: 'user', id: p.id, isSuperAdmin: false, status: 'active', mustChangePin: false, ...extra });
const ctx = () => dataCtx(new Request('https://maewmeet.test/calendar'), h.clock.now());

/** นับการเรียก DB (execute/batch/ธุรกรรม) ระหว่าง fn · waves = จำนวนครั้งที่เริ่มคำสั่งตอนไม่มีคำสั่งอื่นค้าง (รอบที่ต้องรอต่อกัน — นิยามเดียวกับ tests/perf/r7-baseline) */
async function countCalls<T>(fn: () => Promise<T>): Promise<{ result: T | AppError; calls: string[]; waves: number }> {
  const client = getDb().$client as LibsqlClient;
  const c = client as unknown as Record<string, unknown>;
  const orig = { execute: client.execute, batch: client.batch, transaction: client.transaction };
  const calls: string[] = [];
  let inflight = 0;
  let waves = 0;
  for (const k of ['execute', 'batch', 'transaction'] as const) {
    const o = orig[k] as (...a: unknown[]) => Promise<unknown>;
    c[k] = (...args: unknown[]) => {
      calls.push(k);
      if (inflight === 0) waves += 1;
      inflight += 1;
      const done = () => {
        inflight -= 1;
      };
      const p = o.apply(client, args);
      p.then(done, done);
      return p;
    };
  }
  try {
    const result = await fn().catch((e: unknown) => (e instanceof AppError ? e : Promise.reject(e)));
    return { result, calls, waves };
  } finally {
    Object.assign(c, orig);
  }
}

const ok = async (r: Promise<{ status: number; text: string }>, status = 200) => {
  const res = await r;
  expect(res.status, res.text).toBe(status);
  return res;
};

beforeAll(async () => {
  h = await setupHarness({ startAt: START });
  [a, b, d, lonely, outsider] = [await person(h, 'alice'), await person(h, 'bob'), await person(h, 'dave'), await person(h, 'lonely'), await person(h, 'outsider')];
  main = await makeGroup(a, 'หลัก');
  await join(a, b, main);
  await join(a, d, main);
  other = await makeGroup(b, 'อีกกลุ่ม');
  await join(b, a, other);
  notMine = await makeGroup(outsider, 'ของคนอื่น');
  for (const [p, day] of [
    [a, '03'],
    [b, '03'],
    [d, '04'],
    [a, '05'],
  ] as const) {
    await ok(post(p.c, '/api/me/busy', { kind: 'timed', startDate: `2026-11-${day}`, startTime: '09:00', endDate: `2026-11-${day}`, endTime: '11:00', title: 'งาน' }), 201);
  }
  const mk = async (p: Person, g: string, day: string) =>
    (await post<{ appointment: { id: string } }>(p.c, `/api/groups/${g}/appointments`, { title: 'นัด', startDate: `2026-11-${day}`, startTime: '18:00', endDate: `2026-11-${day}`, endTime: '20:00' })).data.appointment.id;
  const x = await mk(a, main, '06');
  const w = await mk(b, other, '07');
  const w2 = await mk(b, other, '08');
  await ok(put(a.c, `/api/appointments/${x}/rsvp`, { response: 'going' }));
  await ok(put(b.c, `/api/appointments/${x}/rsvp`, { response: 'going' }));
  await ok(put(a.c, `/api/appointments/${w}/rsvp`, { response: 'going' }));
  for (const id of [w, w2]) {
    const link = await post<{ url: string }>(b.c, `/api/appointments/${id}/share-link`);
    await ok(post(d.c, '/api/share/join', { token: link.data.url.split('/i/')[1] }));
    await ok(put(d.c, `/api/appointments/${id}/guest/rsvp`, { response: 'going' }));
  }
}, 120_000);

afterAll(async () => {
  await h?.cleanup();
});

describe('readBatch', () => {
  it('ผลเท่าการ await ทีละคำสั่ง · 1 การเรียก DB · ใน tx รันในธุรกรรมเดิม (ไม่มี batch)', async () => {
    const db = getDb();
    const one = [await visibleNotificationsQuery(db, a.id, { limit: 5, cursor: null }), await unreadVisibleCountQuery(db, a.id)];
    const { result, calls } = await countCalls(() => readBatch(db, [visibleNotificationsQuery(db, a.id, { limit: 5, cursor: null }), unreadVisibleCountQuery(db, a.id)] as const));
    expect(result).toEqual(one);
    expect(JSON.stringify(result)).toBe(JSON.stringify(one));
    expect(calls).toEqual(['batch']);
    const inTx = await db.transaction((tx) => readBatch(tx, [visibleNotificationsQuery(tx, a.id, { limit: 5, cursor: null }), unreadVisibleCountQuery(tx, a.id)] as const));
    expect(JSON.stringify(inTx)).toBe(JSON.stringify(one));
  });
});

describe('repo แบบ builder + ตัวแปลงผล = ฟังก์ชันเดิม', () => {
  it('แจ้งเตือน: visibleNotificationsQuery/unreadCountOf = listVisibleNotifications/countUnreadVisibleNotifications', async () => {
    const db = getDb();
    for (const p of [a, b, d, outsider]) {
      expect(await visibleNotificationsQuery(db, p.id, { limit: 3, cursor: null })).toEqual(await listVisibleNotifications(db, p.id, { limit: 3, cursor: null }));
      expect(unreadCountOf(await unreadVisibleCountQuery(db, p.id))).toBe(await countUnreadVisibleNotifications(db, p.id));
    }
  });

  it('สมาชิก + busy + going (สมาชิก/แขก) ทุกเพดาน รวมกรณีถูกตัด', async () => {
    const db = getDb();
    expect(membersOf(await membersQuery(db, main))).toEqual(await listMembers(db, main));
    for (const max of [1, 2, 3, 1000]) {
      const [shared, guestRaw] = await readBatch(db, [sharedBusyInGroupQuery(db, main, FROM, TO, max + 1), guestGoingBusyInGroupQuery(db, main, FROM, TO, max + 1)] as const);
      expect(trimSharedBusy(shared, max), `shared max=${max}`).toEqual(await listSharedBusyInGroup(db, main, FROM, TO, max));
      expect(guestGoingBusyRowsOf(guestRaw)).toEqual(await listGuestGoingBusyInGroup(db, main, FROM, TO, max + 1));
      const going = mergeGoingBusy(await goingBusyInGroupQuery(db, main, FROM, TO, max + 1), guestGoingBusyRowsOf(guestRaw), max);
      expect(going, `going max=${max}`).toEqual(await listGoingBusyInGroup(db, main, FROM, TO, max));
    }
    // เพดานเล็กต้องถูกตัดจริง (ไม่ใช่เทียบแค่กรณีไม่ถูกตัด)
    expect((await listSharedBusyInGroup(db, main, FROM, TO, 1)).truncated).toBe(true);
    expect((await listGoingBusyInGroup(db, main, FROM, TO, 1)).truncated).toBe(true);
  });

  it('loadMembersAndBusy: สมาชิก = listMembers · busy/truncated ตามเพดาน · 2 การเรียก DB (batch ∥ going)', async () => {
    const db = getDb();
    const { result, calls } = await countCalls(() => loadMembersAndBusy(db, main, 'Asia/Bangkok', FROM, TO));
    const full = result as Awaited<ReturnType<typeof loadMembersAndBusy>>;
    expect(full.members).toEqual(await listMembers(db, main));
    expect(full.truncated).toBe(false);
    expect(full.items.length).toBeGreaterThan(3);
    expect(calls.sort()).toEqual(['batch', 'execute']);
    expect((await countCalls(() => loadMembersAndBusy(db, main, 'Asia/Bangkok', FROM, TO))).waves).toBe(1);
    expect((await loadMembersAndBusy(db, main, 'Asia/Bangkok', FROM, TO, undefined, 1)).truncated).toBe(true);
  });
});

describe('openCalendarPage / openAvailabilityPage = listMyGroups → chooseCalendarGroup → openGroup*', () => {
  type Old = { kind: 'no-group' } | { kind: 'ready'; groups: unknown; choice: unknown; ok: boolean; group?: unknown; data?: unknown; error?: string };
  const summarize = async (h: { ok: true; value: { group: unknown; load: (q: typeof RANGE) => Promise<unknown> } } | { ok: false; error: unknown }) =>
    h.ok ? { ok: true, group: h.value.group, data: await h.value.load(RANGE) } : { ok: false, error: h.error instanceof AppError ? h.error.code : String(h.error) };

  async function oldWay(actor: Actor, view: 'calendar' | 'free', g: string | undefined, cookie: string | null): Promise<Old> {
    const { groups } = await listMyGroups(actor, ctx());
    if (groups.length === 0) return { kind: 'no-group' };
    const choice = chooseCalendarGroup(
      groups.map((x) => x.id),
      g,
      cookie,
    );
    const open = view === 'free' ? openGroupAvailability(actor, choice.gid, ctx()) : openGroupCalendar(actor, choice.gid, ctx());
    const handle = await open.then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    return { kind: 'ready', groups, choice, ...(await summarize(handle)) };
  }

  async function newWay(actor: Actor, view: 'calendar' | 'free', g: string | undefined, cookie: string | null): Promise<Old> {
    const r = view === 'free' ? await openAvailabilityPage(actor, { g, rawCookie: cookie }, ctx()) : await openCalendarPage(actor, { g, rawCookie: cookie }, ctx());
    if (r.kind === 'no-group') return r;
    return { kind: 'ready', groups: r.groups, choice: r.choice, ...(await summarize(r.handle)) };
  }

  it('ทุกกรณีของ ?g= / คุกกี้ ได้ผลเท่ากันทุกค่า (รวม load ของเดือน)', async () => {
    const cases: [string, string | undefined, string | null][] = [
      ['ไม่มี g ไม่มีคุกกี้ → กลุ่มแรก', undefined, null],
      ['คุกกี้ = กลุ่มของฉัน', undefined, other],
      ['คุกกี้ = กลุ่มของคนอื่น (ค้าง)', undefined, notMine],
      ['คุกกี้มั่ว', undefined, 'not-a-uuid'],
      ['g = กลุ่มของฉัน ต่างจากคุกกี้', other, main],
      ['g = กลุ่มของฉัน เท่าคุกกี้', main, main],
      ['g = กลุ่มของคนอื่น + คุกกี้ของฉัน', notMine, other],
      ['g = uuid ที่ไม่มีอยู่', newId(), null],
      ['g ไม่ใช่ uuid', 'abc', other],
      ['g ว่าง', '', other],
    ];
    for (const view of ['calendar', 'free'] as const) {
      for (const [label, g, cookie] of cases) {
        const before = await oldWay(actorOf(a), view, g, cookie);
        const after = await newWay(actorOf(a), view, g, cookie);
        expect(JSON.stringify(after), `${view}: ${label}`).toBe(JSON.stringify(before));
        if (after.kind === 'ready') expect(JSON.stringify(after), `${view}: ${label} ไม่ส่งข้อมูลกลุ่มของคนอื่น`).not.toContain(notMine);
      }
    }
    expect(await newWay(actorOf(lonely), 'calendar', main, main)).toEqual({ kind: 'no-group' });
  });

  it('ด่านบัญชีตัดก่อนแตะ DB (0 query แม้มี ?g= ให้เดา) · ผลเท่าทางเดิม', async () => {
    for (const actor of [actorOf(a, { mustChangePin: true }), { kind: 'anonymous' } as Actor]) {
      const before = await countCalls(() => listMyGroups(actor, ctx()));
      const after = await countCalls(() => openCalendarPage(actor, { g: main, rawCookie: other }, ctx()));
      expect(after.result).toBeInstanceOf(AppError);
      expect((after.result as AppError).code).toBe((before.result as AppError).code);
      expect(after.calls).toEqual([]);
    }
  });

  it('เดาถูก (คุกกี้/g ของฉัน) → ด่านกลุ่มเริ่มพร้อมรายชื่อกลุ่ม: 2 query ใน 1 รอบ (เดิม 2 รอบ) ไม่เปิดด่านซ้ำ', async () => {
    for (const [g, cookie] of [
      [undefined, other],
      [other, main],
    ] as const) {
      const r = await countCalls(() => openCalendarPage(actorOf(a), { g, rawCookie: cookie }, ctx()));
      expect(r.calls, `${g}/${cookie}`).toEqual(['execute', 'execute']);
      expect(r.waves, `${g}/${cookie}: รายชื่อกลุ่ม ∥ ด่านกลุ่ม`).toBe(1);
      const old = await countCalls(async () => {
        const { groups } = await listMyGroups(actorOf(a), ctx());
        return openGroupCalendar(actorOf(a), chooseCalendarGroup(groups.map((x) => x.id), g, cookie).gid, ctx());
      });
      expect(old.waves).toBe(2);
    }
    // เดาผิด (?g= ของคนอื่น) → เปิดด่านของกลุ่มที่เลือกจริงต่อ (ไม่เร็วขึ้น แต่ไม่ผิด): 3 query
    expect((await countCalls(() => openCalendarPage(actorOf(a), { g: notMine, rawCookie: other }, ctx()))).calls).toHaveLength(3);
  });
});

describe('countMyUnreadNotifications', () => {
  it('= listMyNotifications(…).unreadCount · 1 query · ด่านเดียวกัน', async () => {
    for (const p of [a, b, d, outsider, lonely]) {
      const r = await countCalls(() => countMyUnreadNotifications(actorOf(p), ctx()));
      expect(r.result).toBe((await listMyNotifications(actorOf(p), {}, ctx())).unreadCount);
      expect(r.calls).toEqual(['execute']);
    }
    for (const actor of [actorOf(a, { mustChangePin: true }), { kind: 'anonymous' } as Actor]) {
      const before = await countCalls(() => listMyNotifications(actor, {}, ctx()));
      const after = await countCalls(() => countMyUnreadNotifications(actor, ctx()));
      expect((after.result as AppError).code).toBe((before.result as AppError).code);
      expect(after.calls).toEqual([]);
    }
    expect((await get(a.c, '/api/me/notifications')).status).toBe(200);
  });
});
