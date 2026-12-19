// Web Push (ADR 0018 §4): migration 0008 เพิ่มอย่างเดียว · ขึ้นได้บนฐานที่มีข้อมูล (ผู้ใช้/session/สมาชิก/นัด/กระดิ่ง/คิว LINE) · ข้อมูลเดิมไม่เปลี่ยนทุกไบต์
// วิธี (แบบ migration-0007): apply เฉพาะ migration ก่อน 0008 → ใส่ข้อมูลเดิม → apply ทั้งโฟลเดอร์จริง
// SQL ของ 0008 เขียนมือแทน rebuild ตาราง user ที่ drizzle-kit generate (ดูหัวไฟล์ SQL) → ตรวจว่าไม่มี rebuild + PRAGMA foreign_key_check ว่าง
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { removeTempDir } from '../helpers/fs';
import { createTestDb, MIGRATIONS_FOLDER, type TestDb } from '../helpers/db';

type Journal = { entries: { idx: number; tag: string }[] } & Record<string, unknown>;

const NOW = 1_796_000_000_000;
let t: TestDb;
let partialDir: string;
let userColsBefore: string[] = [];
let outboxColsBefore: string[] = [];
const counts: Record<string, number> = {};
const snapshots: Record<string, Record<string, unknown>[]> = {};
const exec = (sql: string, args: (string | number | null)[] = []) => t.db.$client.execute({ sql, args });
const KEEP: [string, string][] = [
  ['user', 'id'],
  ['session', 'id'],
  ['groups', 'id'],
  ['group_member', 'group_id, user_id'],
  ['appointment', 'id'],
  ['appointment_rsvp', 'appointment_id, user_id'],
  ['notification', 'id'],
  ['notification_outbox', 'id'],
  ['audit_log', 'id'],
];

const journalOf = () => JSON.parse(readFileSync(path.join(MIGRATIONS_FOLDER, 'meta/_journal.json'), 'utf8')) as Journal;
const tag0008 = () => journalOf().entries.find((e) => e.tag.startsWith('0008_'))!.tag;
const cols = async (table: string) => (await exec(`select name from pragma_table_info('${table}') order by cid`)).rows.map((r) => String(r.name));
const count = async (table: string) => Number((await exec(`select count(*) as n from ${table}`)).rows[0]?.n);

beforeAll(async () => {
  const journal = journalOf();
  const i0008 = journal.entries.findIndex((e) => e.tag.startsWith('0008_'));
  expect(i0008).toBeGreaterThan(0);
  const before = journal.entries.slice(0, i0008);
  partialDir = mkdtempSync(path.join(tmpdir(), 'maewmeet-mig8-'));
  mkdirSync(path.join(partialDir, 'meta'));
  for (const e of before) copyFileSync(path.join(MIGRATIONS_FOLDER, `${e.tag}.sql`), path.join(partialDir, `${e.tag}.sql`));
  writeFileSync(path.join(partialDir, 'meta/_journal.json'), JSON.stringify({ ...journal, entries: before }));

  t = await createTestDb({ migrate: false });
  await migrate(t.db, { migrationsFolder: partialDir });
  userColsBefore = await cols('user');
  outboxColsBefore = await cols('notification_outbox');
  for (const id of ['u1', 'u2', 'u3']) {
    await exec("insert into user(id, username, username_normalized, display_name, locale, line_user_id, created_at, updated_at) values (?,?,?,?,'en',?,?,?)", [id, id, id, id, id === 'u1' ? 'U' + '0'.repeat(32) : null, NOW, NOW]);
    await exec('insert into session(id, user_id, created_at, expires_at, last_seen_at, user_agent) values (?,?,?,?,?,?)', [`s-${id}`, id, NOW, NOW + 1e9, NOW, 'UA']);
  }
  await exec("insert into groups(id, name, created_by, created_at, updated_at, min_free_minutes) values ('g1','ก๊วน','u1',?,?,240)", [NOW, NOW]);
  await exec("insert into group_member(group_id, user_id, role, joined_at) values ('g1','u1','admin',?), ('g1','u2','member',?), ('g1','u3','moderator',?)", [NOW, NOW, NOW]);
  await exec(
    "insert into appointment(id, group_id, title, start_at, end_at, tz, local_date, created_by, created_at, updated_at, scheduled_at) values ('a1','g1','กินข้าว',?,?,'Asia/Bangkok','2026-12-10','u1',?,?,?)",
    [NOW + 86_400_000, NOW + 90_000_000, NOW, NOW, NOW],
  );
  await exec("insert into appointment_rsvp(appointment_id, user_id, response, updated_at) values ('a1','u1','going',?)", [NOW]);
  await exec("insert into notification(id, user_id, kind, params, created_at) values ('n1','u1','appointment.reminder_1d','{\"groupId\":\"g1\"}',?)", [NOW]);
  await exec("insert into notification_outbox(id, notification_id, user_id, channel, payload, status, attempts, next_attempt_at, created_at) values ('o1','n1','u1','line','{\"kind\":\"appointment.reminder_1d\"}','pending',0,?,?)", [NOW, NOW]);
  await exec("insert into audit_log(id, actor_id, action, target_type, target_id, created_at) values ('l1','u1','group.create','group','g1',?)", [NOW]);
  for (const [table, order] of KEEP) {
    counts[table] = await count(table);
    snapshots[table] = (await exec(`select * from ${table} order by ${order}`)).rows.map((r) => ({ ...r }));
  }
  await migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER });
});
afterAll(async () => {
  await t?.cleanup();
  if (partialDir) removeTempDir(partialDir);
});

describe('migration 0008 (web push)', () => {
  it('SQL เพิ่มอย่างเดียว: ไม่ rebuild ตาราง user (ไม่มี __new_/DROP/PRAGMA) · FK ของ outbox มี ON DELETE cascade', () => {
    const sql = readFileSync(path.join(MIGRATIONS_FOLDER, `${tag0008()}.sql`), 'utf8')
      .split(/\r?\n/)
      .filter((l) => !l.startsWith('--'))
      .join('\n');
    expect(sql).not.toMatch(/__new_|DROP TABLE|PRAGMA|INSERT INTO/i);
    expect(sql).toMatch(/ALTER TABLE `user` ADD `push_preview` text DEFAULT 'full' NOT NULL CONSTRAINT `user_push_preview_ck` CHECK/);
    expect(sql).toMatch(/ALTER TABLE `notification_outbox` ADD `push_subscription_id` text REFERENCES `push_subscription`\(`id`\) ON UPDATE no action ON DELETE cascade;/);
  });

  it('จำนวนแถวและข้อมูลเดิมทุกตารางไม่เปลี่ยน · PRAGMA foreign_key_check ว่าง · integrity_check = ok', async () => {
    for (const [table, order] of KEEP) {
      expect(await count(table), table).toBe(counts[table]);
      const rows = (await exec(`select * from ${table} order by ${order}`)).rows.map((r) => ({ ...r }));
      const stripped = rows.map((r) => {
        const rest = { ...r } as Record<string, unknown>;
        delete rest.push_preview;
        delete rest.push_subscription_id;
        return rest;
      });
      expect(stripped, table).toEqual(snapshots[table]);
    }
    expect((await exec('pragma foreign_key_check')).rows).toEqual([]);
    expect((await exec('pragma integrity_check')).rows.map((r) => String(Object.values(r)[0]))).toEqual(['ok']);
  });

  it('คอลัมน์ใหม่ต่อท้าย · ค่าแถวเดิม: push_preview = full · push_subscription_id = NULL', async () => {
    expect(await cols('user')).toEqual([...userColsBefore, 'push_preview']);
    expect(await cols('notification_outbox')).toEqual([...outboxColsBefore, 'push_subscription_id']);
    expect((await exec('select distinct push_preview as p from user')).rows.map((r) => r.p)).toEqual(['full']);
    expect((await exec('select push_subscription_id as s from notification_outbox')).rows.map((r) => r.s)).toEqual([null]);
  });

  it('เข้ากันได้ย้อนหลัง: INSERT แบบโค้ดเก่า (ไม่รู้จักคอลัมน์ใหม่) ไม่พัง', async () => {
    await exec('insert into user(id, username, username_normalized, display_name, created_at, updated_at) values (?,?,?,?,?,?)', ['old', 'old', 'old', 'old', NOW, NOW]);
    expect((await exec("select push_preview as p from user where id = 'old'")).rows[0]?.p).toBe('full');
    await exec("insert into notification_outbox(id, user_id, channel, payload, status, attempts, next_attempt_at, created_at) values ('o-old','u2','line','{}','pending',0,?,?)", [NOW, NOW]);
  });

  it('push_preview นอกชุดถูกปฏิเสธ · hidden ได้', async () => {
    await expect(exec("update user set push_preview = 'partial' where id = 'u1'")).rejects.toThrow(/constraint/i);
    await exec("update user set push_preview = 'hidden' where id = 'u1'");
    await exec("update user set push_preview = 'full' where id = 'u1'");
  });

  it('push_subscription: endpoint unique · ลบ session → subscription + outbox ของเครื่องหายตาม cascade · ลบ user → หาย', async () => {
    const ins = (id: string, user: string, sess: string, endpoint: string) =>
      exec('insert into push_subscription(id, user_id, session_id, endpoint, p256dh, auth, vapid_key_fp, created_at, last_seen_at) values (?,?,?,?,?,?,?,?,?)', [id, user, sess, endpoint, 'k', 'a', 'fp', NOW, NOW]);
    await ins('p1', 'u2', 's-u2', 'https://web.push.apple.com/e1');
    await expect(ins('p2', 'u3', 's-u3', 'https://web.push.apple.com/e1')).rejects.toThrow(/constraint/i);
    await ins('p3', 'u3', 's-u3', 'https://web.push.apple.com/e3');
    await exec("insert into notification_outbox(id, user_id, channel, payload, status, attempts, next_attempt_at, created_at, push_subscription_id) values ('o-p1','u2','web_push','{}','pending',0,?,?,'p1')", [NOW, NOW]);
    await exec("delete from session where id = 's-u2'");
    expect(await count("push_subscription where id = 'p1'")).toBe(0);
    expect(await count("notification_outbox where id = 'o-p1'")).toBe(0);
    await exec("delete from user where id = 'u3'");
    expect(await count("push_subscription where id = 'p3'")).toBe(0);
    const fks = await exec("select \"table\" as t, \"from\" as f, on_delete as d from pragma_foreign_key_list('push_subscription') order by f");
    expect(fks.rows.map((r) => [r.t, r.f, r.d])).toEqual([['session', 'session_id', 'CASCADE'], ['user', 'user_id', 'CASCADE']]);
    const ofk = await exec("select \"table\" as t, on_delete as d from pragma_foreign_key_list('notification_outbox') where \"from\" = 'push_subscription_id'");
    expect(ofk.rows.map((r) => [r.t, r.d])).toEqual([['push_subscription', 'CASCADE']]);
    expect((await exec('pragma foreign_key_check')).rows).toEqual([]);
  });

  it('apply ซ้ำ 2 รอบไม่พัง · journal ครบ', async () => {
    await expect(migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER })).resolves.toBeUndefined();
    await expect(migrate(t.db, { migrationsFolder: MIGRATIONS_FOLDER })).resolves.toBeUndefined();
    expect(await count('__drizzle_migrations')).toBe(journalOf().entries.length);
  });
});
