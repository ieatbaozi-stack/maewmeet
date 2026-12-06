// Perf/UX P1–P2 (PERF_UX_CONTRACT §3 "JSON ที่ API ตอบต้องเหมือนเดิมทุกไบต์") — เทสต์เทียบผลก่อน-หลัง (golden)
//
// วิธี: บันทึกผลจากโค้ดก่อนรอบนี้ (test 3f57ffc — ก่อนรวม query) ไว้ที่ tests/platform/fixtures/perf-ux-golden.json
// แล้วทุกครั้งที่รันเทียบผลปัจจุบันกับไฟล์นั้นทีละตัวอักษร (รูปเดียวกับ tests/platform/r15b-golden.test.ts)
//  - API = status + ข้อความดิบของ body · ข้อมูลหน้า (getGroupPage) = JSON.stringify ของค่าที่ service คืน
//  - newId คงที่ตามลำดับ · นาฬิกา inject + เลื่อน 1 นาทีหลังทุกการเขียน · id แทนด้วยชื่อ (<user:bob> · <appt:X> · <group:main>) อื่น ๆ → <uuid>
//  - ครอบเส้นทางที่รอบนี้แตะ: ปฏิทิน/วันว่าง/ตรวจนัดทับ (สมาชิก + busy + going + going แขก ใน batch) · รายการนัดของฉัน/ของกลุ่ม (ชื่อ/จำนวน/คำตอบใน batch)
//    · แจ้งเตือน (รายการ + จำนวนใน batch, หน้าถัดไปด้วย cursor) · หน้า /groups/[gid] (สมาชิก ∥ นัด — สมาชิก · SA นอกกลุ่ม · กลุ่มคนเดียว · คนนอก)
//    · audit การอ่านของ SA (จำนวน/ลำดับเท่าเดิม)
// บันทึกใหม่ (เฉพาะเมื่อตั้งใจเปลี่ยนรูป API): PERF_UX_GOLDEN_RECORD=1 npx vitest run tests/platform/perf-ux-golden.test.ts
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/shared/id', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/shared/id')>();
  let n = 0;
  return { ...actual, newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` };
});
import { dataCtx } from '@/lib/data/context';
import { getGroupPage } from '@/lib/data/services/groups';
import { AppError } from '@/lib/shared/errors';
import type { UserActor } from '@/lib/rbac/types';
import { call, get, join, makeGroup, person, post, setupHarness, type Harness, type Person } from '../groups/harness';
import { put } from '../appointments/util';

const FIXTURE = new URL('./fixtures/perf-ux-golden.json', import.meta.url);
const RECORD = process.env.PERF_UX_GOLDEN_RECORD === '1';
const START = Date.UTC(2026, 10, 1, 3); // 2026-11-01 10:00 BKK
const MIN = 60_000;

let h: Harness;
const names = new Map<string, string>();
const P: Record<string, Person> = {};
let gid = '';
let other = '';
let solo = '';
const appts: Record<string, string> = {};
const out: Record<string, string> = {};

const tick = () => h.clock.advance(MIN);
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const norm = (s: string) => s.replace(UUID, (id) => names.get(id) ?? '<uuid>');
const actorOf = (p: Person, isSuperAdmin = false): UserActor => ({ kind: 'user', id: p.id, isSuperAdmin, status: 'active', mustChangePin: false });
const ctx = () => dataCtx(new Request('https://maewmeet.test/groups'), h.clock.now());

function record(key: string, text: string): void {
  expect(out[key], `คีย์ซ้ำ ${key}`).toBeUndefined();
  out[key] = norm(text);
}

async function api(key: string, who: Person, path: string): Promise<void> {
  const r = await get(who.c, path);
  record(`GET ${key} as ${who.username}`, `${r.status} ${r.text}`);
}

async function ok<T = Record<string, unknown>>(r: Promise<{ status: number; text: string; data: T }>, status = 200): Promise<T> {
  const res = await r;
  expect(res.status, res.text).toBe(status);
  tick();
  return res.data;
}

async function busy(p: Person, body: Record<string, unknown>): Promise<void> {
  await ok(post(p.c, '/api/me/busy', body), 201);
}

async function appt(key: string, p: Person, g: string, body: Record<string, unknown>): Promise<void> {
  const d = await ok<{ appointment: { id: string } }>(post(p.c, `/api/groups/${g}/appointments`, body), 201);
  appts[key] = d.appointment.id;
  names.set(d.appointment.id, `<appt:${key}>`);
}

async function groupPage(key: string, p: Person, g: string, sa = false): Promise<void> {
  let text: string;
  try {
    text = JSON.stringify(await getGroupPage(actorOf(p, sa), g, { scope: 'upcoming', limit: '50' }, ctx()));
  } catch (e) {
    if (!(e instanceof AppError && e.code === 'NOT_FOUND')) throw e;
    text = '404';
  }
  record(`getGroupPage ${key}`, text);
}

beforeAll(async () => {
  h = await setupHarness({ startAt: START });
  for (const n of ['alice', 'bob', 'carol', 'dave', 'eve', 'oscar', 'out']) {
    P[n] = await person(h, n);
    names.set(P[n]!.id, `<user:${n}>`);
  }
  P.boss = await person(h, 'boss', { admin: true });
  names.set(P.boss.id, '<user:boss>');
  const [a, b, c, d, e, o] = ['alice', 'bob', 'carol', 'dave', 'eve', 'oscar'].map((n) => P[n]!) as [Person, Person, Person, Person, Person, Person];

  gid = await makeGroup(a, 'ก๊วน "แมว" <b>&');
  names.set(gid, '<group:main>');
  tick();
  for (const p of [b, c, d]) {
    await join(a, p, gid);
    tick();
  }
  other = await makeGroup(b, 'อีกกลุ่ม');
  names.set(other, '<group:other>');
  tick();
  await join(b, e, other);
  tick();
  await join(b, a, other); // alice อยู่สองกลุ่ม
  tick();
  solo = await makeGroup(o, 'คนเดียว');
  names.set(solo, '<group:solo>');
  tick();
  await ok(call(b.c, 'PATCH', `/api/groups/${gid}/members/me/appearance`, { color: 3, shape: 5 }));

  // busy: timed · ทั้งวัน · ซ่อนรายละเอียด · หลายวัน · ชุดรายวัน
  await busy(a, { kind: 'timed', startDate: '2026-11-03', startTime: '09:00', endDate: '2026-11-03', endTime: '11:00', title: 'ประชุม' });
  await busy(a, { kind: 'all_day', startDate: '2026-11-05', endDate: '2026-11-06', title: 'ไปต่างจังหวัด' });
  await busy(b, { kind: 'timed', startDate: '2026-11-03', startTime: '10:00', endDate: '2026-11-03', endTime: '12:00', title: 'ลับ', hideDetail: true });
  await busy(b, { kind: 'timed', startDate: '2026-11-07', startTime: '22:00', endDate: '2026-11-08', endTime: '02:00', title: 'ข้ามเที่ยงคืน' });
  await busy(c, { kind: 'daily', startDate: '2026-11-02', endDate: '2026-11-12', startTime: '18:00', endTime: '19:00', title: 'ยิม' });
  await busy(d, { kind: 'all_day', startDate: '2026-11-10', endDate: '2026-11-10' });
  await busy(o, { kind: 'timed', startDate: '2026-11-04', startTime: '13:00', endDate: '2026-11-04', endTime: '14:00', title: 'คนเดียว' });

  // นัด: X (กลุ่มหลัก) · Y (ยกเลิก) · Z · W (อีกกลุ่ม — bob/alice ไป → "นัดกลุ่มอื่น" ในปฏิทินกลุ่มหลัก) · V (กลุ่มคนเดียว) · P (ผ่านไปแล้ว)
  await appt('X', a, gid, { title: 'ข้าวเย็น', startDate: '2026-11-03', startTime: '18:00', endDate: '2026-11-03', endTime: '20:00', placeName: 'ร้าน <ป้า>' });
  await appt('Y', b, gid, { title: 'จะยกเลิก', startDate: '2026-11-04', startTime: '12:00', endDate: '2026-11-04', endTime: '13:00' });
  await appt('Z', c, gid, { title: 'เที่ยว', startDate: '2026-11-08', startTime: '09:00', endDate: '2026-11-09', endTime: '17:00' });
  await appt('W', b, other, { title: 'นัดอีกกลุ่ม', startDate: '2026-11-03', startTime: '19:00', endDate: '2026-11-03', endTime: '21:00' });
  await appt('V', o, solo, { title: 'นัดคนเดียว', startDate: '2026-11-06', startTime: '10:00', endDate: '2026-11-06', endTime: '11:00' });
  await appt('P', a, gid, { title: 'ผ่านแล้ว', startDate: '2026-11-01', startTime: '11:00', endDate: '2026-11-01', endTime: '12:00' });
  await ok(post(b.c, `/api/appointments/${appts.Y}/cancel`));

  for (const [who, key, response] of [
    [a, 'X', 'going'],
    [b, 'X', 'going'],
    [c, 'X', 'maybe'],
    [d, 'X', 'not_going'],
    [b, 'W', 'going'],
    [a, 'W', 'going'],
    [c, 'Z', 'going'],
    [a, 'Z', 'maybe'],
    [a, 'P', 'going'],
  ] as const) {
    await ok(put(who.c, `/api/appointments/${appts[key]}/rsvp`, { response }));
  }

  // แขก: dave (สมาชิกกลุ่มหลัก ไม่ใช่สมาชิกอีกกลุ่ม) เข้านัด W ทางลิงก์แล้วตอบไป → going ของแขกในปฏิทินกลุ่มหลัก + การ์ดแขกในนัดของฉัน
  const link = await ok<{ url: string }>(post(b.c, `/api/appointments/${appts.W}/share-link`), 201);
  await ok(post(d.c, '/api/share/join', { token: link.url.split('/i/')[1] }));
  await ok(put(d.c, `/api/appointments/${appts.W}/guest/rsvp`, { response: 'going' }));

  // แจ้งเตือน: อ่านบางรายการของ bob
  const firstPage = await ok<{ notifications: { id: string }[] }>(get(b.c, '/api/me/notifications?limit=2'));
  await ok(post(b.c, '/api/me/notifications/read', { ids: firstPage.notifications.map((n) => n.id) }));
});

afterAll(async () => {
  await h?.cleanup();
});

describe('Perf/UX golden — JSON เท่าเดิมทุกไบต์หลังรวม query', () => {
  it('ทุกเส้นทางที่แตะ = ไฟล์ที่บันทึกจากโค้ดก่อนแก้', async () => {
    const [a, b, d, o, boss, outsider] = ['alice', 'bob', 'dave', 'oscar', 'boss', 'out'].map((n) => P[n]!) as [Person, Person, Person, Person, Person, Person];
    h.clock.advance(3 * 60 * MIN); // นัด P (11:00–12:00 วันแรก) จบแล้ว → ขอบ upcoming/past มีของทั้งสองฝั่ง
    const range = 'from=2026-11-01&to=2026-11-30';
    for (const who of [a, d, boss, outsider]) {
      await api('calendar main', who, `/api/groups/${gid}/calendar?${range}`);
      await api('availability main', who, `/api/groups/${gid}/availability?${range}`);
    }
    await api('calendar solo', o, `/api/groups/${solo}/calendar?${range}`);
    await api('availability other', b, `/api/groups/${other}/availability?from=2026-11-02&to=2026-11-04`);
    for (const who of [a, boss]) {
      const r = await post(who.c, `/api/groups/${gid}/appointments/check`, { startDate: '2026-11-03', startTime: '09:30', endDate: '2026-11-03', endTime: '19:30' });
      record(`POST check as ${who.username}`, `${r.status} ${r.text}`);
      const ex = await post(who.c, `/api/groups/${gid}/appointments/check`, { startDate: '2026-11-03', startTime: '17:00', endDate: '2026-11-03', endTime: '22:00', appointmentId: appts.X });
      record(`POST check exclude X as ${who.username}`, `${ex.status} ${ex.text}`);
    }
    for (const who of [a, b, d, o, outsider]) {
      await api('me/appointments', who, '/api/me/appointments');
      await api('me/appointments going', who, '/api/me/appointments?rsvp=going');
      await api('me/appointments limit 1', who, '/api/me/appointments?limit=1');
    }
    for (const scope of ['upcoming', 'past', 'all']) {
      await api(`group appointments ${scope}`, a, `/api/groups/${gid}/appointments?scope=${scope}`);
      await api(`group appointments ${scope}`, boss, `/api/groups/${gid}/appointments?scope=${scope}`);
    }
    await api('group appointments limit 1', a, `/api/groups/${gid}/appointments?scope=all&limit=1`);
    for (const who of [a, b, d, outsider]) {
      await api('notifications', who, '/api/me/notifications');
      await api('notifications limit 1', who, '/api/me/notifications?limit=1');
    }
    const first = await get<{ nextCursor: string | null }>(b.c, '/api/me/notifications?limit=2');
    expect(first.data.nextCursor).not.toBeNull();
    await api('notifications page 2', b, `/api/me/notifications?limit=2&cursor=${first.data.nextCursor}`);
    await api('notifications bad cursor', b, '/api/me/notifications?cursor=xx');

    await groupPage('main as alice', a, gid);
    await groupPage('main as dave', d, gid);
    await groupPage('main as SA', boss, gid, true);
    await groupPage('solo as oscar', o, solo);
    await groupPage('solo as SA', boss, solo, true);
    await groupPage('main as outsider', outsider, gid);

    const audit = await h.rows<{ actor_id: string; action: string; target_id: string; meta: string }>('SELECT actor_id, action, target_id, meta FROM audit_log WHERE actor_id = ? ORDER BY rowid', [boss.id]);
    record('audit of SA reads', JSON.stringify(audit));

    if (RECORD) {
      writeFileSync(FIXTURE, `${JSON.stringify(out, null, 2)}\n`);
      return;
    }
    expect(existsSync(FIXTURE), 'ยังไม่มีไฟล์ golden — บันทึกจากโค้ดก่อนแก้ด้วย PERF_UX_GOLDEN_RECORD=1').toBe(true);
    const golden = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Record<string, string>;
    expect(Object.keys(out)).toEqual(Object.keys(golden));
    for (const k of Object.keys(golden)) expect(out[k], k).toBe(golden[k]);
  });
});
