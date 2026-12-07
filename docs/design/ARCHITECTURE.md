# ARCHITECTURE — แมวเจอกัน (maewmeet) v1

> เจ้าของไฟล์: Architect · สถานะ: **ตรงกับโค้ดจริงที่ v1.0.0 (ออกรุ่น 2026-11-23 · R0–R18 · tag `v1.0.0` → `c906d09`)** — รุ่นก่อนหน้า v0.15.0 (2026-11-20) · ADR 0001–0016 สถานะ Accepted · ใช้ประกอบ [DOCS_SYNC_CONTRACT](../contracts/DOCS_SYNC_CONTRACT.md) (ทุก route ใน ROUTE_MANIFEST และทุกตารางที่ migration สร้างต้องมีชื่อในไฟล์นี้)
> แหล่งความจริงของโค้ด: schema = `src/db/schema.ts` + `drizzle/*.sql` · routes = `src/app/api/_lib/manifest.ts` (`ROUTE_MANIFEST`) · env = `.env.example` + `src/lib/shared/env.ts` · cron = `vercel.json` + `.github/workflows/keepalive.yml` — ถ้าเอกสารนี้ขัดกับไฟล์เหล่านี้ ให้ถือโค้ดเป็นหลักแล้วแจ้ง architect
> repo บน GitHub เป็น **public** แล้ว (ผลต่อ keepalive ดูข้อ 8)
> แก้รอบ 2 (2026-10-16): การจัดการ pepper (ADR 0002 §7) — env `PIN_PEPPER_V<n>`, ตาราง `pepper_fingerprint`, `AUTH_MAINTENANCE` · keep-alive Turso 2 ชั้น (ADR 0001 §3.1) — ตาราง `system_heartbeat`, `/api/cron/heartbeat`, GitHub Actions · สัปดาห์เริ่มวันจันทร์ (ADR 0004)
> แหล่งความจริงของความต้องการ: [PRD](../prd/PRD.md) · ตัดสินใจรายเรื่อง: [ADR 0001](../adr/0001-stack-and-project-structure.md) · [0002](../adr/0002-auth-pin.md) · [0003](../adr/0003-rbac.md) · [0004](../adr/0004-time-and-timezone.md) · [0005](../adr/0005-common-free-time-algorithm.md) · [0006](../adr/0006-busy-visibility.md) · [0007](../adr/0007-notifications.md) · [0008](../adr/0008-i18n-and-theme.md) · [0009](../adr/0009-going-counts-as-busy.md) · [0010](../adr/0010-daily-busy-series.md) · [0011](../adr/0011-line-reminders.md) · [0012](../adr/0012-busy-routines.md) · [0013](../adr/0013-drop-place-search-cache.md) · [0014](../adr/0014-csp-unsafe-inline-accepted.md) · [0015](../adr/0015-data-retention-group-restore-purge.md) · [0016](../adr/0016-appointment-share-guests.md) · [0017](../adr/0017-ics-import.md) · [0018](../adr/0018-web-push.md) (Web Push · Accepted 2026-12-08 · ส่วนอื่นของไฟล์นี้อัปเดตเมื่อโค้ดรอบ WEB_PUSH เสร็จ)
> **หมายเหตุ R13 (2026-11-11, boss อนุมัติ):** การค้นหาสถานที่ผ่าน Nominatim (U10 `GET /api/places/search`, action `place.search`, env `PLACE_SEARCH_ENABLED`/`NOMINATIM_*`/`NEXT_PUBLIC_MAP_*`) และภาพแผนที่ OSM ถูกเอาออกแล้ว — ผู้ใช้วางลิงก์แผนที่เอง + ปุ่มเปิด Google Maps / Apple Maps · ตาราง `place_search_cache` + งาน cron ล้างมัน **ถูกลบใน migration `0006` (R15, [ADR 0013](../adr/0013-drop-place-search-cache.md), ย้อนไม่ได้)** · ส่วนที่พูดถึงเรื่องนี้ด้านล่างคงไว้เป็นประวัติ · ดู [R13_CONTRACT §1.3](../contracts/R13_CONTRACT.md) และ [PRD D11](../prd/PRD.md)
> **หมายเหตุ R16 (2026-11-19, ออกรุ่นใน v0.14.0):** rate limit ใหม่ `group:settings` / `prefs:update` / `api:read` (ข้อ 2, 5, 11) · DTO คำเชิญค้างและ notification `group.invite.received` มีธง `actorSystemAdmin` (ข้อ 5) · ข้อจำกัดที่รู้และความเสี่ยงที่ยอมรับ (redirect ได้ 200 ระหว่าง stream, Server-Timing เฉพาะ API, CSP `'unsafe-inline'` — [ADR 0014](../adr/0014-csp-unsafe-inline-accepted.md)) อยู่ข้อ 11 · ไม่มี route/ตารางใหม่
> **หมายเหตุ R17 (2026-11-19, ออกรุ่นใน v0.15.0 เมื่อ 2026-11-20):** นโยบายเก็บข้อมูลที่ลบ [ADR 0015](../adr/0015-data-retention-group-restore-purge.md) — กลุ่มที่ลบเก็บ 30 วัน super admin กู้ได้ (`POST /api/admin/groups/:gid/restore`, action `admin.group.restore` ใน `SUPER_ADMIN_ONLY`/`SUPER_ADMIN_AUDITED`) แล้ว cron daily ลบถาวร (ข้อ 8 งานที่ 5) · DTO กลุ่มของ admin มี `purgeAt`/`restorable`/`restoreBlockedReason` · notification ชนิดใหม่ `group.restored` (ADR 0007, กระดิ่งเท่านั้น) · audit action `group.restore`/`group.purge` · บัญชียังล้างทันที แต่ `POST /api/me/delete` ต้องส่ง `confirmUsername` (ข้อ 5) · **ไม่มี migration/ตาราง/env ใหม่**
> **หมายเหตุ R18 (2026-11-22, ออกรุ่นใน v1.0.0 เมื่อ 2026-11-23):** แชร์นัดให้คนนอกกลุ่ม [ADR 0016](../adr/0016-appointment-share-guests.md) — migration `0007_r18_appointment_share` (เพิ่มอย่างเดียว) สร้างตาราง `appointment_share_link` + `appointment_guest` (ข้อ 3) · route ใหม่ 8 ตัว + หน้า `/i/[token]` (ข้อ 1, 5) · action RBAC ใหม่ 8 ตัว (ข้อ 5.1) · error `SHARE_LINK_INVALID`/`SHARE_LINK_EXPIRED`/`SHARE_FULL` (ข้อ 6) · cron daily เพิ่มงานลบคำเชิญเก่า (D1) และลิงก์ชวนเก่า + ฟิลด์ `purgedInvites`/`purgedShareLinks` (ข้อ 8) · limiter `api:read` จองให้เสร็จ**ก่อน** handler (H1, ข้อ 2 และ 11) · ถังใหม่ `redeem:all` (H3) และ `share:*` (ข้อ 11.4) · **ไม่มี env ใหม่** (token ลิงก์ใช้ `APP_SECRET` ผ่าน HKDF info ใหม่ 2 ค่า — ข้อ 7)
> โค้ดใน §3 เริ่มจากฉบับที่ใช้ตอน R0–R1 แล้วปรับตามโค้ดจริงถึง R18 (R16 และ R17 ไม่มี migration · R18 เพิ่ม `0007`) — คอลัมน์ทุกตัวที่ยังมีอยู่ตรงกับ `src/db/schema.ts` (สรุปตารางทั้งหมดอยู่ต้น §3) · ชื่อไฟล์/คอลัมน์ถือเป็นสัญญา เปลี่ยนต้องผ่าน migration + ADR/contract

## สารบัญ
1. โครงโฟลเดอร์และเจ้าของ · 2. การไหลของ request · 3. Schema Drizzle (ตารางทั้งหมด) · 4. Session และ actor · 5. API endpoint ต่อ story · 6. รหัส error · 7. ตัวแปร env (`.env.example`) · 8. งานตามเวลา (cron) · 9. คำถามถึง Lead / ประเด็นเปิด · 10. เปิดแบบแอปบนหน้าจอโฮม (R15) · 11. Rate limit ที่ wrapper + ข้อจำกัดที่รู้ (R16 · R18 ข้อ 11.4)

---

## 1. โครงโฟลเดอร์และเจ้าของ
เจ้าของตาม [TEAM.md](../team/TEAM.md) (เลขบทบาทในวงเล็บ) · `★` = path ใหม่ที่ TEAM.md ยังไม่ระบุ ต้องให้ Lead ยืนยัน (ข้อ 9)

```text
maewmeet/
├── src/
│   ├── app/                                   Front-end (6) — ทุกอย่างยกเว้น api/
│   │   ├── layout.tsx                         root: อ่าน cookie mm_locale/mm_theme → <html lang data-theme>, NextIntlClientProvider
│   │   ├── (public)/                          หน้าก่อนล็อกอิน
│   │   │   ├── login/page.tsx                 U1, U2 (สถานะคำขอ reset), U14/U15 สลับก่อนล็อกอิน
│   │   │   ├── signup/page.tsx                U1
│   │   │   └── forgot-pin/page.tsx            U2
│   │   ├── set-pin/page.tsx                   U3 (หน้าเดียวที่เข้าได้ระหว่าง must_change_pin)
│   │   ├── (app)/                             หลังล็อกอิน — layout ตรวจ session, ถ้า must_change_pin → redirect /set-pin
│   │   │   ├── page.tsx                       U11 หน้าหลัก (นัดถัดไป)
│   │   │   ├── calendar/page.tsx              U7 ลง busy ของฉัน (+ มุมมองรวม)
│   │   │   ├── groups/page.tsx                U4 รายการกลุ่ม + ใส่โค้ดเชิญ (U5)
│   │   │   ├── groups/[groupId]/page.tsx      U8 ปฏิทินกลุ่ม (เดือน/วัน), U9 วันว่างร่วม
│   │   │   ├── groups/[groupId]/settings/     U6 สมาชิก/บทบาท/หน้าต่างวันว่าง/โค้ดเชิญ
│   │   │   ├── appointments/[id]/page.tsx     U10, U10.1, U10.2
│   │   │   ├── notifications/page.tsx         ADR 0007
│   │   │   └── me/page.tsx                    U13, U14, U15
│   │   ├── admin/                             U12 (layout ตรวจ is_admin ผ่าน service — ไม่ใช่แค่ซ่อนเมนู) · ของจริงอยู่ที่ `(app)/admin/**`
│   │   ├── privacy/page.tsx                   ประกาศความเป็นส่วนตัว (U13) · R18: หัวข้อ "แขกเห็นอะไร"
│   │   ├── i/[token]/page.tsx                 R18 §S หน้าเปิดลิงก์ชวน (ADR 0016 §3–4) — นอก `(app)`/`(public)` · เรียก service ตรง (ไม่มี API route) · noindex + `X-Robots-Tag` (`next.config.ts`)
│   │   └── api/                               Platform (5) — ยกเว้น auth/ และ line/
│   │       ├── _lib/                          route wrapper, manifest, serializer ของ HTTP, error→status
│   │       ├── auth/**                        Auth & Access (8): signup, login, logout, pin, pin-reset, admin/pin-resets
│   │       ├── me/**  groups/**  appointments/**  invites/**  prefs/**  admin/**  share/** (R18)   (places/** ถูกลบ R13)
│   │       ├── cron/daily/route.ts            งานรายวัน (ข้อ 8)
│   │       ├── cron/heartbeat/route.ts        keep-alive จาก GitHub Actions (ข้อ 8)
│   │       ├── cron/reminders/route.ts        เตือนก่อนนัด ทุก 15 นาที (R10, ADR 0011, ข้อ 8)
│   │       ├── health/route.ts                OPS (10) ★ (ไฟล์อยู่ใน api/ แต่เนื้อหาเป็นของ OPS)
│   │       └── line/webhook/route.ts          Integrations (9) — R10 webhook LINE OA
│   ├── components/                            Front-end (6)
│   │   └── brand/                             UX & Brand (4) — แมว SVG, โลโก้
│   ├── i18n/request.ts                        Front-end (6) — ADR 0008
│   ├── styles/tokens.css                      UX & Brand (4) — light + dark (ADR 0008 §4)
│   ├── db/                                    Platform (5)
│   │   ├── schema.ts                          ข้อ 3
│   │   └── client.ts                          drizzle(libsql) จาก env; เทสต์ใช้ file: ชั่วคราว
│   └── lib/
│       ├── calendar/                          Calendar & Time (7) — ห่อ temporal-polyfill (ADR 0004/0005)
│       │   ├── time.ts  format.ts  busy.ts  free-time.ts
│       ├── auth/                              Auth & Access (8) — ADR 0002
│       │   ├── pin.ts (argon2+pepper, PIN ต้องห้าม)  session.ts  throttle.ts  reset.ts  csrf.ts
│       ├── rbac/                              Auth & Access (8) — ADR 0003
│       │   ├── actions.ts  can.ts  types.ts  errors.ts (PolicyError)
│       ├── data/                              Platform (5)
│       │   ├── repos/*.ts                     query Drizzle ล้วน (ห้าม import จาก src/app — lint)
│       │   ├── services/*.ts                  ทุกฟังก์ชัน: (actor, input) → authorize() บรรทัดแรก → repos → audit/notify
│       │   ├── policy-context.ts              โหลด GroupCtx/role/ผู้สร้าง ให้ can()
│       │   ├── serializers/*.ts               DTO + กรอง busy (ADR 0006)
│       │   ├── notifications/                 แกนแจ้งเตือน + channel in_app (ADR 0007)
│       │   └── audit.ts
│       ├── shared/  ★                         ErrorCode union, Result type, id generator — ใช้ร่วมทุกโดเมน (ข้อ 9 Q1)
│       └── integrations/line/                 Integrations (9) — channel LINE: dispatch outbox, webhook (R10, ADR 0011)
├── messages/th.json  en.json                  เนื้อหา UX (4) · คีย์เพิ่มได้โดย Front-end (6)
├── drizzle/                                   Platform (5) — migration ที่ drizzle-kit generate (มีเวอร์ชัน)
├── drizzle.config.ts  ★                       Platform (5) (ข้อ 9 Q1)
├── tests/                                     TEST (11) · ยกเว้น tests/calendar/** = Calendar & Time (7)
│   ├── rbac/matrix.fixture.ts                 ADR 0003 §4
│   ├── calendar/fixtures/                     แปลงจาก docs/adr/0005-fixtures/
│   └── e2e/                                   Playwright 375/390/768 × TH/EN × light/dark
├── next.config.ts  .github/**                 OPS (10) — รวม .github/workflows/keepalive.yml (ADR 0001 §3.1)
├── scripts/pepper-fingerprint.ts  scripts/admin-reset-pin.ts  ★  OPS (10) — ADR 0002 §7.4 (ข้อ 9 Q1)
├── vercel.json  ★                             OPS (10) — crons + schedules (ข้อ 8)
└── .env.example  .nvmrc  ★                    OPS (10) — ข้อ 7 · Node 24
```
ไม่มี `proxy.ts`/`middleware.ts` ใน v1 (ADR 0001)

## 2. การไหลของ request

```text
                 ┌──────────── Route Handler: src/app/api/**/route.ts (บาง) ────────────┐
HTTP request ──► │ route(spec) wrapper  (src/app/api/_lib/route.ts)                     │
                 │  1. CSRF: non-GET ต้อง Origin == app host และ JSON content-type         │
                 │  2. parse + validate input ด้วย zod (VALIDATION error เป็นรหัส)           │
                 │  3. actor = getActor(cookies)  ← src/lib/auth/session.ts                 │
                 │       hash(token) → session JOIN user (status, is_admin, must_change_pin) │
                 │       sliding renew (≤ 1 write/วัน)                                      │
                 │  3½. R16/R18 H1: GET + ผู้ใช้ล็อกอิน + action ไม่สาธารณะ → จองช่อง        │
                 │      `api:read` ให้เสร็จ *ก่อน* ข้อ 4 (เต็ม → 429 โดย handler ไม่รัน)     │
                 │      — ข้อ 11                                                            │
                 │  4. result = service(actor, input)                                       │
                 │  5. JSON {data} | {error:{code,params}} + Cache-Control: private,no-store │
                 └──────────────────────────────────────────────────────────────────────────┘
                                       │
                                       ▼
   service: src/lib/data/services/<domain>.ts
     ctx = loadPolicyContext(actor, ref)          ← policy-context.ts (1 query: กลุ่ม + role ของ actor + เจ้าของ resource)
     authorize(actor, ACTION, ctx)                ← src/lib/rbac/can.ts (pure) — throw PolicyError(code,status)
     db.transaction(tx => repos… + audit(tx) + notify(tx))
     return serializer(viewer, rows)              ← ADR 0006 กรอง busy ที่นี่
                                       │
                                       ▼
   repos: src/lib/data/repos/*.ts  →  Drizzle  →  @libsql/client  →  Turso

Server Component (src/app/(app)/**/page.tsx):
   actor = await getActor(await cookies())  →  service เดียวกัน (อ่านอย่างเดียว)  →  render
   (ไม่มีการ mutate จาก Server Component/Server Action ใน v1 · ข้อยกเว้นเดียว R18: หน้า `/i/[token]` จองถัง `share:view:ip`
    ใน `rate_limit_bucket` ทุกการเรนเดอร์ — ไม่สร้างแถวข้อมูลอื่น การเข้าเป็นแขกต้อง `POST /api/share/join` · ADR 0016 §3)
```
- **ลำดับนี้ตายตัว**: ไม่มี service ไหนข้าม `authorize()` · repos ไม่รู้จัก actor · *(v1.2.0 · ADR 0017 §6 H2)* สำหรับ route non-GET ที่ `auth = actor`, action ไม่สาธารณะ, และ `maxBodyBytes > MAX_BODY_BYTES` (64 KB — ปัจจุบันคือ `POST /api/me/busy/import/preview` 768 KB) wrapper จะ `resolveActor` และตรวจด่านบัญชี (`AUTH_REQUIRED`/`ACCOUNT_SUSPENDED`/`PIN_CHANGE_REQUIRED`/`FORBIDDEN`) **ก่อน**อ่าน JSON body (พร้อมยกเลิก stream body เมื่อถูกปฏิเสธ) โดย service ยังคงเรียก `authorize()` บรรทัดแรกตามเดิม
- *(Perf/UX)* ลด round-trip ไป Turso โดยไม่เปลี่ยนลำดับข้างบน: `readBatch` (`src/lib/data/batch.ts`) รวมคิวรีอ่านที่ไม่ขึ้นต่อกันเป็น `db.batch` ครั้งเดียว — ใช้**หลัง**ผ่านด่านสิทธิ์หรือผูก user_id ของผู้เรียกเท่านั้น ห้ามรวมกับคิวรีตรวจสิทธิ์ (กฎ 6) · ได้ `tx` → รันทีละคำสั่งในธุรกรรมเดิม (ผู้ใช้ปัจจุบัน: `services/appointments.ts`, `member-busy.ts`, `notifications.ts`) · หน้า `/calendar` เปิดด้วย `openCalendarPage`/`openAvailabilityPage` (`src/lib/data/services/calendar-page.ts`) ซึ่งเปิดด่านกลุ่มที่เดาไว้ (`?g=` / คุกกี้ `mm_group`) ขนานกับ `listMyGroups` แล้วเลือกจริงด้วย `chooseCalendarGroup` (ADR 0009 §5) — เดาผิดทิ้งผลแล้วเปิดตามลำดับเดิม · ด่านที่เดาคือ `openGroup*` ตัวเดิม (authorize ก่อนคืนค่า)
- เวลา "ตอนนี้" มาจาก `clock.now()` ที่ inject ได้ (เทสต์ควบคุมเวลา — ADR 0002/0004)
- PolicyError → HTTP: `AUTH_REQUIRED`/`ACCOUNT_SUSPENDED` 401 · `PIN_CHANGE_REQUIRED`/`FORBIDDEN` 403 · `NOT_FOUND` 404 · `ADMIN_TRANSFER_REQUIRED`/`CONFLICT` 409 · `RATE_LIMITED`/`LOGIN_LOCKED` 429 (+ `Retry-After`)
- Route manifest (`src/app/api/_lib/manifest.ts`): ทุก route ลงทะเบียน `{method, path, action}` — ใช้ทั้งเอกสาร (ข้อ 5) และเทสต์เมทริกซ์อัตโนมัติ (ADR 0003 §4)

## 3. Schema Drizzle (ตรงกับ R18 + รอบ WEB_PUSH — migration ล่าสุดคือ `0008_r19_web_push` · R16 และ R17 ไม่มี migration)

### ตารางทั้งหมดในฐานจริง (หลัง migration `0000`–`0008`)
| ตาราง | สร้าง/แก้ใน migration | ที่มา | หมายเหตุ |
|---|---|---|---|
| `user` | `0000_init` · + `push_preview` ใน `0008_r19_web_push` | ADR 0002 · ADR 0018 §4 (D2) | `line_user_id` ใช้จริงตั้งแต่ R10 (ไม่มี migration เพิ่ม — คอลัมน์มีตั้งแต่ 0000) |
| `session` | `0000_init` | ADR 0002 §4 | |
| `login_throttle` | `0000_init` | ADR 0002 §3 | |
| `rate_limit_bucket` | `0000_init` | ADR 0002 §3 | ทุก bucket rate limit (prefix ใน `src/lib/shared/limits.ts`) |
| `pin_reset_request` | `0000_init` | ADR 0002 §6 | |
| `pepper_fingerprint` | `0000_init` | ADR 0002 §7.2 | |
| `system_heartbeat` | `0000_init` | ADR 0001 §3.1 | |
| `groups` | `0000_init` · index `created_by` ใน `0001_r2_groups_created_by_idx` · + `icon` ใน `0006_r15_group_icon_drop_place_cache` | U4–U6, R15 §1.2 | |
| `group_member` | `0000_init` · + `color_slot`, `shape_slot` ใน `0002_r6c_member_appearance` | R6C F3ก | |
| `group_invite` | `0000_init` | U5, ADR 0002 §8 | |
| `busy_block` | `0000_init` · + `series_id` ใน `0003_r6f_busy_series` · + `routine_id` ใน `0005_r14_busy_routine` | ADR 0004/0006/0010/0012 | |
| `busy_routine` | `0005_r14_busy_routine` | ADR 0012 | |
| `busy_routine_skip` | `0005_r14_busy_routine` | ADR 0012 §5, §13 | |
| `appointment` | `0000_init` · + `scheduled_at` ใน `0004_r10_line_reminders` (backfill = `created_at`) | U10, ADR 0011 | |
| `appointment_rsvp` | `0000_init` | U10.1 | |
| `appointment_reminder` | `0004_r10_line_reminders` | ADR 0011 §2 | |
| `appointment_share_link` | `0007_r18_appointment_share` | ADR 0016 §2.1 | R18 §S ลิงก์ชวนคนนอก (ต่อสมาชิกต่อนัด) · เก็บ `token_hash` เท่านั้น |
| `appointment_guest` | `0007_r18_appointment_share` | ADR 0016 §2.2 | R18 §S แขกของนัด (ไม่ใช่สมาชิกกลุ่ม) · RSVP ของแขกอยู่ในแถวนี้ |
| `line_link_code` | `0004_r10_line_reminders` | ADR 0011, R10 §2 | |
| `notification` | `0000_init` | ADR 0007 | |
| `notification_outbox` | `0000_init` · + `push_subscription_id` ใน `0008_r19_web_push` | ADR 0007 §2 · ADR 0018 §4 | ใช้จริงตั้งแต่ R10 (channel `line`) · เพดาน LINE นับจากตารางนี้ (ข้อ 8) · channel `web_push` แถวละ (แถวกระดิ่ง × เครื่อง) |
| `push_subscription` | `0008_r19_web_push` | ADR 0018 §4 | เครื่องที่เปิด Web Push · ผูก `session` (cascade) · endpoint/คีย์ห้าม log |
| `audit_log` | `0000_init` | U12 | |
| ~~`place_search_cache`~~ | สร้าง `0000_init` · **DROP ใน `0006_r15_group_icon_drop_place_cache`** | ADR 0013 | ไม่มีในฐานแล้ว |

รวม 23 ตารางที่ยังอยู่ · migration ทั้งหมดเป็นแบบเพิ่มอย่างเดียว ยกเว้น `0006` ที่ลบ `place_search_cache` (ย้อนไม่ได้)

หลักการ: id = `text` UUIDv4 สร้างในแอป · เวลา = `integer` epoch ms UTC (ตั้งค่าจาก `clock.now()` ไม่ใช้ default ของ DB) · วันที่ = `text` `YYYY-MM-DD` · boolean = `integer({mode:'boolean'})` · enum บังคับทั้ง TS (`enum`) และ DB (`check`) · ตาราง `groups` เป็นพหูพจน์เพราะ `GROUP` เป็นคำสงวน SQL

```ts
// src/db/schema.ts — สรุป (drizzle-orm, sqlite-core) · ตัดคอมเมนต์ยาวออก ดูไฟล์จริงสำหรับรายละเอียด
import { sqliteTable, text, integer, real, primaryKey, index, uniqueIndex, check } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

const ms = (n: string) => integer(n);                                  // epoch ms UTC
const bool = (n: string) => integer(n, { mode: 'boolean' });

// ───────── บัญชี (ADR 0002) ─────────
export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  username: text('username').notNull(),                               // ตามที่พิมพ์ (แสดงผล)
  usernameNormalized: text('username_normalized').notNull(),          // NFKC + lowercase — ใช้ค้น/unique (D2)
  displayName: text('display_name').notNull(),                        // 1–40 ตัวอักษร
  pinHash: text('pin_hash'),                                          // PHC argon2id · NULL = ถูก reset อนุมัติแล้ว/ลบบัญชี
  pinPepperVersion: integer('pin_pepper_version').notNull().default(1),
  isAdmin: bool('is_admin').notNull().default(false),                 // super admin — ตั้งใน DB เท่านั้น
  mustChangePin: bool('must_change_pin').notNull().default(false),
  status: text('status', { enum: ['active', 'suspended', 'deleted'] }).notNull().default('active'),
  locale: text('locale', { enum: ['th', 'en'] }).notNull().default('th'),             // ADR 0008
  theme: text('theme', { enum: ['system', 'light', 'dark'] }).notNull().default('system'),
  lineUserId: text('line_user_id'),                                   // v1.x (D13)
  createdAt: ms('created_at').notNull(),
  updatedAt: ms('updated_at').notNull(),
  deletedAt: ms('deleted_at'),
  pushPreview: text('push_preview', { enum: ['full', 'hidden'] }).notNull().default('full'),   // migration 0008 · ADR 0018 D2
}, (t) => [
  uniqueIndex('user_username_norm_uq').on(t.usernameNormalized),
  uniqueIndex('user_line_user_id_uq').on(t.lineUserId),             // NULL ซ้ำได้ใน SQLite
  check('user_status_ck', sql`${t.status} in ('active','suspended','deleted')`),
  check('user_locale_ck', sql`${t.locale} in ('th','en')`),
  check('user_theme_ck', sql`${t.theme} in ('system','light','dark')`),
  check('user_push_preview_ck', sql`${t.pushPreview} in ('full','hidden')`),
]);

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),                                        // SHA-256(token) hex — ไม่เก็บ token ดิบ
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: ms('created_at').notNull(),
  expiresAt: ms('expires_at').notNull(),
  lastSeenAt: ms('last_seen_at').notNull(),
  userAgent: text('user_agent'),                                      // ตัดที่ 200 ตัวอักษร
}, (t) => [index('session_user_idx').on(t.userId), index('session_expires_idx').on(t.expiresAt)]);

export const loginThrottle = sqliteTable('login_throttle', {
  key: text('key').primaryKey(),                                      // 'u:' + username_normalized (มีบัญชีหรือไม่ก็ตาม)
  failures: integer('failures').notNull().default(0),
  lockedUntil: ms('locked_until'),
  updatedAt: ms('updated_at').notNull(),
});

export const rateLimitBucket = sqliteTable('rate_limit_bucket', {
  key: text('key').primaryKey(),                                      // 'login:ip:<hmac>' ฯลฯ (ADR 0002 §3)
  windowStart: ms('window_start').notNull(),
  count: integer('count').notNull(),
}, (t) => [index('rate_limit_window_idx').on(t.windowStart)]);

export const pinResetRequest = sqliteTable('pin_reset_request', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  status: text('status', { enum: ['pending', 'approved', 'rejected', 'used', 'expired', 'cancelled'] }).notNull(),
  deviceTokenHash: text('device_token_hash').notNull(),               // SHA-256 ของ cookie mm_reset (ADR 0002 §6)
  requesterUa: text('requester_ua'),                                  // ย่อ เช่น "iPhone · Safari"
  requesterCountry: text('requester_country'),                        // x-vercel-ip-country
  requestedAt: ms('requested_at').notNull(),
  pendingExpiresAt: ms('pending_expires_at').notNull(),               // requested + 7 วัน
  decidedBy: text('decided_by').references(() => user.id, { onDelete: 'set null' }),
  decidedAt: ms('decided_at'),
  expiresAt: ms('expires_at'),                                        // approved + 24 ชม. (D3)
  usedAt: ms('used_at'),
}, (t) => [
  uniqueIndex('pin_reset_one_open_uq').on(t.userId).where(sql`${t.status} in ('pending','approved')`), // U2: ค้างได้ 1
  index('pin_reset_status_idx').on(t.status, t.requestedAt),
  check('pin_reset_status_ck', sql`${t.status} in ('pending','approved','rejected','used','expired','cancelled')`),
]);

// ───────── กลุ่ม (U4–U6, D6–D9) ─────────
export const groups = sqliteTable('groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),                                       // 1–60
  tz: text('tz').notNull().default('Asia/Bangkok'),                   // ADR 0004 §4
  freeWindowStartMin: integer('free_window_start_min').notNull().default(480),   // 08:00
  freeWindowEndMin: integer('free_window_end_min').notNull().default(1320),      // 22:00
  minFreeMinutes: integer('min_free_minutes').notNull().default(120),
  icon: text('icon'),                                                 // R15 (0006): คีย์ใน allowlist กลาง · NULL = ไอคอนเริ่มต้น (แมว) — ดู "ไอคอนกลุ่ม" ใต้บล็อกนี้
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: ms('created_at').notNull(),
  updatedAt: ms('updated_at').notNull(),
  deletedAt: ms('deleted_at'),                                        // soft delete (U6)
}, (t) => [
  check('groups_window_ck', sql`${t.freeWindowStartMin} >= 0 and ${t.freeWindowStartMin} < ${t.freeWindowEndMin}
        and ${t.freeWindowEndMin} <= 1440 and ${t.freeWindowStartMin} % 30 = 0 and ${t.freeWindowEndMin} % 30 = 0`),
  check('groups_min_free_ck', sql`${t.minFreeMinutes} >= 30 and ${t.minFreeMinutes} % 30 = 0
        and ${t.minFreeMinutes} <= ${t.freeWindowEndMin} - ${t.freeWindowStartMin}`),
]);

export const groupMember = sqliteTable('group_member', {
  groupId: text('group_id').notNull().references(() => groups.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['admin', 'moderator', 'member'] }).notNull(),
  joinedAt: ms('joined_at').notNull(),
  colorSlot: integer('color_slot'),                                   // R6C (0002): 1–10 · NULL = สีจาก hash เดิม
  shapeSlot: integer('shape_slot'),                                   // R6C (0002): 1–10 · NULL = รูปทรงจาก hash เดิม
}, (t) => [
  primaryKey({ columns: [t.groupId, t.userId] }),                     // U5: เข้าซ้ำไม่สร้างแถวซ้ำ
  index('group_member_user_idx').on(t.userId),
  uniqueIndex('group_one_admin_uq').on(t.groupId).where(sql`${t.role} = 'admin'`),   // กลุ่มละ 1 admin
  check('group_member_role_ck', sql`${t.role} in ('admin','moderator','member')`),
  check('group_member_color_slot_ck', sql`${t.colorSlot} is null or (typeof(${t.colorSlot}) = 'integer' and ${t.colorSlot} between 1 and 10)`),
  check('group_member_shape_slot_ck', sql`${t.shapeSlot} is null or (typeof(${t.shapeSlot}) = 'integer' and ${t.shapeSlot} between 1 and 10)`),
]);

export const groupInvite = sqliteTable('group_invite', {
  id: text('id').primaryKey(),
  groupId: text('group_id').notNull().references(() => groups.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['direct', 'code'] }).notNull(),
  inviteeUserId: text('invitee_user_id').references(() => user.id, { onDelete: 'cascade' }),   // direct
  codeHash: text('code_hash'),                                        // code: HMAC-SHA256(APP_SECRET-derived, code) — ไม่เก็บโค้ดดิบ
  codeHint: text('code_hint'),                                        // 2 ตัวท้าย ให้ผู้สร้างจำได้ในรายการ
  status: text('status', { enum: ['active', 'accepted', 'declined', 'revoked', 'expired'] }).notNull().default('active'),
  usesCount: integer('uses_count').notNull().default(0),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: ms('created_at').notNull(),
  expiresAt: ms('expires_at').notNull(),                              // created + 7 วัน (D6) — ตรวจแบบ lazy
  revokedAt: ms('revoked_at'),
  revokedBy: text('revoked_by').references(() => user.id, { onDelete: 'set null' }),
}, (t) => [
  uniqueIndex('group_invite_code_hash_uq').on(t.codeHash),
  uniqueIndex('group_invite_direct_active_uq').on(t.groupId, t.inviteeUserId)
    .where(sql`${t.kind} = 'direct' and ${t.status} = 'active'`),
  index('group_invite_group_idx').on(t.groupId, t.status),
  index('group_invite_invitee_idx').on(t.inviteeUserId, t.status),
  check('group_invite_kind_ck', sql`(${t.kind} = 'direct' and ${t.inviteeUserId} is not null and ${t.codeHash} is null)
        or (${t.kind} = 'code' and ${t.codeHash} is not null and ${t.inviteeUserId} is null)`),
]);

// ───────── ปฏิทิน (U7, ADR 0004/0006) ─────────
export const busyBlock = sqliteTable('busy_block', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  title: text('title'),                                               // "ทำอะไร" ≤ 80 — แชร์ได้ถ้าไม่ซ่อน
  note: text('note'),                                                 // ≤ 500 — เห็นเฉพาะเจ้าของ (ADR 0006)
  allDay: bool('all_day').notNull(),
  startAt: ms('start_at').notNull(),                                  // timed: แหล่งความจริง · all-day: คำนวณ (เพื่อ query)
  endAt: ms('end_at').notNull(),                                      // exclusive
  localStartDate: text('local_start_date').notNull(),                 // all-day: แหล่งความจริง (รวมปลาย)
  localEndDate: text('local_end_date').notNull(),
  tz: text('tz').notNull().default('Asia/Bangkok'),
  hideDetail: bool('hide_detail').notNull().default(false),
  createdAt: ms('created_at').notNull(),
  updatedAt: ms('updated_at').notNull(),
  seriesId: text('series_id'),                                        // R6F (0003, ADR 0010) · ไม่มี FK · เห็นเฉพาะเจ้าของ
  routineId: text('routine_id'),                                      // R14 (0005, ADR 0012) · ไม่มี FK · เห็นเฉพาะเจ้าของ
}, (t) => [
  index('busy_user_start_idx').on(t.userId, t.startAt),
  index('busy_user_end_idx').on(t.userId, t.endAt),
  index('busy_user_series_idx').on(t.userId, t.seriesId).where(sql`${t.seriesId} is not null`),
  index('busy_user_routine_idx').on(t.userId, t.routineId).where(sql`${t.routineId} is not null`),
  check('busy_range_ck', sql`${t.endAt} > ${t.startAt} and ${t.localEndDate} >= ${t.localStartDate}`),
]);
// busy_routine / busy_routine_skip (R14, 0005) — สรุปคอลัมน์ใต้บล็อกนี้ ("busy routine")

// ───────── นัด (U10–U11) ─────────
export const appointment = sqliteTable('appointment', {
  id: text('id').primaryKey(),
  groupId: text('group_id').notNull().references(() => groups.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),                                     // 1–80
  description: text('description'),                                   // ≤ 1000
  placeName: text('place_name'),
  lat: real('lat'),
  lng: real('lng'),
  mapUrl: text('map_url'),                                            // https เท่านั้น ≤ 500
  startAt: ms('start_at').notNull(),
  endAt: ms('end_at').notNull(),
  tz: text('tz').notNull(),
  localDate: text('local_date').notNull(),                            // วันท้องถิ่นของจุดเริ่ม
  status: text('status', { enum: ['active', 'cancelled'] }).notNull().default('active'),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: ms('created_at').notNull(),
  updatedAt: ms('updated_at').notNull(),
  cancelledAt: ms('cancelled_at'),
  cancelledBy: text('cancelled_by').references(() => user.id, { onDelete: 'set null' }),
  scheduledAt: ms('scheduled_at').notNull().default(0),               // R10 (0004): เวลาสร้าง/เลื่อน start ล่าสุด · backfill = created_at
}, (t) => [
  index('appointment_group_start_idx').on(t.groupId, t.startAt),
  index('appointment_start_idx').on(t.status, t.startAt),            // U11 upcoming ข้ามกลุ่ม
  check('appointment_range_ck', sql`${t.endAt} > ${t.startAt}`),
  check('appointment_latlng_ck', sql`(${t.lat} is null and ${t.lng} is null)
        or (${t.lat} is not null and ${t.lng} is not null
            and ${t.lat} between -90 and 90 and ${t.lng} between -180 and 180)`),   // ต้องระบุ NOT NULL: CHECK ที่ได้ NULL ถือว่าผ่าน
  check('appointment_status_ck', sql`${t.status} in ('active','cancelled')`),
]);

export const appointmentRsvp = sqliteTable('appointment_rsvp', {
  appointmentId: text('appointment_id').notNull().references(() => appointment.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  response: text('response', { enum: ['going', 'maybe', 'not_going'] }).notNull(),
  updatedAt: ms('updated_at').notNull(),
}, (t) => [
  primaryKey({ columns: [t.appointmentId, t.userId] }),
  index('rsvp_user_idx').on(t.userId),
  check('rsvp_response_ck', sql`${t.response} in ('going','maybe','not_going')`),
]);

// ───────── เตือนก่อนนัด / LINE (R10, ADR 0011, migration 0004) ─────────
export const appointmentReminder = sqliteTable('appointment_reminder', {   // กันเตือนซ้ำต่อ (นัด, ชนิด, เวลาเริ่ม)
  appointmentId: text('appointment_id').notNull().references(() => appointment.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['appointment.reminder_1d', 'appointment.reminder_1h', 'appointment.rsvp_nudge'] }).notNull(),
  startAt: ms('start_at').notNull(),                                  // เลื่อนนัด = startAt ใหม่ = เตือนใหม่ได้
  createdAt: ms('created_at').notNull(),
}, (t) => [
  primaryKey({ columns: [t.appointmentId, t.kind, t.startAt] }),
  check('appointment_reminder_kind_ck', sql`${t.kind} in ('appointment.reminder_1d','appointment.reminder_1h','appointment.rsvp_nudge')`),
]);

export const lineLinkCode = sqliteTable('line_link_code', {           // โค้ดเชื่อม LINE: เก็บ HMAC เท่านั้น · ใช้ครั้งเดียว · อายุ 10 นาที
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  codeHash: text('code_hash').notNull(),
  createdAt: ms('created_at').notNull(),
  expiresAt: ms('expires_at').notNull(),
  usedAt: ms('used_at'),
}, (t) => [
  uniqueIndex('line_link_code_hash_uq').on(t.codeHash),
  index('line_link_code_user_idx').on(t.userId),
  index('line_link_code_expires_idx').on(t.expiresAt),
]);
// user.line_user_id (มีตั้งแต่ 0000) = LINE userId ที่ได้จาก webhook ตอนผู้ใช้ส่งโค้ดในแชท OA · NULL = ไม่เชื่อม

// ───────── แจ้งเตือน (ADR 0007) ─────────
export const notification = sqliteTable('notification', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),                                       // NotificationKind
  params: text('params', { mode: 'json' }).notNull(),                 // ค่าดิบ ไม่ใช่ข้อความแปลแล้ว
  readAt: ms('read_at'),
  createdAt: ms('created_at').notNull(),
}, (t) => [
  index('notification_user_created_idx').on(t.userId, t.createdAt),
  index('notification_user_unread_idx').on(t.userId, t.readAt),
]);

export const notificationOutbox = sqliteTable('notification_outbox', {   // สร้างตั้งแต่ 0000 (D13) · ใช้จริงตั้งแต่ R10 (LINE)
  id: text('id').primaryKey(),
  notificationId: text('notification_id').references(() => notification.id, { onDelete: 'set null' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  channel: text('channel', { enum: ['line', 'web_push'] }).notNull(), // ไม่มี CHECK ใน DDL (0000) · 'web_push' ตั้งแต่ 0008
  payload: text('payload', { mode: 'json' }).notNull(),               // {kind, params}
  status: text('status', { enum: ['pending', 'sent', 'failed', 'dead'] }).notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: ms('next_attempt_at').notNull(),
  lastError: text('last_error'),                                      // ห้ามมีความลับ
  createdAt: ms('created_at').notNull(),
  sentAt: ms('sent_at'),
  pushSubscriptionId: text('push_subscription_id').references(() => pushSubscription.id, { onDelete: 'cascade' }),   // 0008 · ADR 0018 · NULL = LINE
}, (t) => [
  index('outbox_due_idx').on(t.status, t.nextAttemptAt),
  index('outbox_push_sub_idx').on(t.pushSubscriptionId),
]);

// ───────── audit / cache ─────────
export const auditLog = sqliteTable('audit_log', {
  id: text('id').primaryKey(),
  actorId: text('actor_id').references(() => user.id, { onDelete: 'set null' }),   // NULL = ระบบ
  action: text('action').notNull(),                                   // ชื่อ action จาก ADR 0003
  targetType: text('target_type').notNull(),                          // 'user' | 'group' | 'pin_reset' | ...
  targetId: text('target_id').notNull(),
  groupId: text('group_id'),
  meta: text('meta', { mode: 'json' }),                               // ห้ามมี PIN/token/โค้ด
  createdAt: ms('created_at').notNull(),
}, (t) => [
  index('audit_created_idx').on(t.createdAt),
  index('audit_target_idx').on(t.targetType, t.targetId),
  index('audit_actor_idx').on(t.actorId),
]);

export const pepperFingerprint = sqliteTable('pepper_fingerprint', {  // ADR 0002 §7.2
  version: integer('version').primaryKey(),
  fingerprint: text('fingerprint').notNull(),                         // hex HMAC-SHA256(pepper, "maewmeet/pepper-fingerprint/v1")
  createdAt: ms('created_at').notNull(),
});

export const systemHeartbeat = sqliteTable('system_heartbeat', {      // ADR 0001 §3.1 keep-alive
  source: text('source', { enum: ['vercel-cron', 'github-actions'] }).primaryKey(),
  lastAt: ms('last_at').notNull(),
}, (t) => [check('heartbeat_source_ck', sql`${t.source} in ('vercel-cron','github-actions')`)]);

// ⚠ R15: ตารางนี้ถูกลบใน migration 0006 (ADR 0013) — คงไว้เป็นประวัติ (ไม่มีใน `src/db/schema.ts` แล้ว)
export const placeSearchCache = sqliteTable('place_search_cache', {   // proxy Nominatim (ADR 0001)
  queryNormalized: text('query_normalized').primaryKey(),             // lowercase + trim + collapse space + locale
  results: text('results', { mode: 'json' }).notNull(),               // [{name, lat, lng, osmUrl}] สูงสุด 5
  fetchedAt: ms('fetched_at').notNull(),                              // เก็บ 30 วัน
});
```

### busy routine (R14, [ADR 0012](../adr/0012-busy-routines.md) ทางเลือก C, migration `drizzle/0005_*`)
แหล่งความจริงของคอลัมน์คือ `src/db/schema.ts` — ข้างล่างเป็นสรุป
- `busy_routine` (กฎ — เห็นเฉพาะเจ้าของ): `id`, `user_id` → user (cascade), `title`, `note`, `hide_detail`, `all_day`, `weekdays` (bitmask ISO 1–127), `start_min`/`end_min` (นาที ลงตัว 30 · `end_min ≤ start_min` = ข้ามเที่ยงคืน · 1440 = 24:00 · NULL เมื่อ all-day), `range_kind` ('weeks'|'months' แสดงผลเท่านั้น), `start_date`/`end_date` (วันท้องถิ่น รวมปลาย), `tz`, `created_at`/`updated_at` · index `(user_id, end_date)`
- `busy_routine_skip` (`routine_id` → busy_routine cascade, `local_date`) PK คู่ — วันที่ผู้ใช้ลบ/แยกออก กันการขยายใหม่ฟื้นกลับ
- `busy_block.routine_id` (nullable, **ไม่มี FK** เหมือน `series_id` — drizzle-kit ทำ cascade หาย · แถวถูกลบด้วยคำสั่งชัดเจนใน tx เดียวกับการลบกฎ · ไม่ backfill) + partial index `(user_id, routine_id) WHERE routine_id IS NOT NULL` · แถว routine คือ busy ธรรมดาสำหรับทุกทางอ่านของกลุ่ม (ปฏิทิน วันว่าง เตือนนัดทับ ไม่แก้) · `routine_id` และตารางกฎไม่ออกถึงคนอื่น (ADR 0006)
- บันทึก/แก้ = เขียนกฎ + ขยายแถวด้วย `routineRange`/`expandRoutine` (`src/lib/calendar`, กฎ 9) ใน tx เดียว · เพดาน: busy เดี่ยว 300 นับเฉพาะ `routine_id IS NULL` · routine ที่ยังไม่จบ ≤ 10/คน (สร้างใหม่/ต่ออายุชุดที่จบแล้ว — การแยกตอนแก้ "ตั้งแต่…ไป" ไม่นับ, B12) · เพดานแข็ง 20 ชุดที่ยังไม่จบ ทุกทางรวมการแยก (§10) · แก้ในที่จนเหลือ 0 วันในอนาคต = `VALIDATION weekdays NO_OCCURRENCE` · "วันนี้" ตอนแก้ใช้ tz เดิมของ routine · วันของ routine ในอนาคต ≤ 1,500/คน · ช่วง ≤ 26 สัปดาห์/6 เดือน · วันจบ ≤ วันนี้ + 12 เดือน · rate limit `busy:routine` 20/10 นาที (R14_CONTRACT §1.2, §9)
- cron (`maintenance.ts`) ลบ `busy_routine` ที่จบเกิน 93 วัน (90 + 3 ให้แถว busy หมดอายุก่อน)
- เพดานแถวต่อคำขอ (B11): ปฏิทินกลุ่มที่ส่งรายการให้ client = `CALENDAR_MAX_ITEMS` 5,000 · ทางคำนวณวันว่างร่วม/เตือนนัดทับ (ไม่ส่งรายการ) = คำนวณจาก `FREE_TIME_MAX_ITEMS` 32,000 แต่ availability ส่งรายละเอียด busy ให้ client ≤ 5,000 ชิ้น + ธง `detailTruncated` (วันว่างยังถูก, §10) · ก่อนป้อน `commonFreeTime` รวมช่วงที่ติด/ทับกันของสมาชิกคนเดียวกันด้วย `mergeBusyForFreeTime` (ผลวันว่างเท่าเดิม)

### ไอคอนกลุ่ม + migration 0006 (R15, [R15_CONTRACT](../contracts/R15_CONTRACT.md) §1.2, §1.5)
- **`groups.icon text NULL`** — เพิ่มอย่างเดียว (`ALTER TABLE groups ADD icon text` ไม่ rebuild ตาราง · ไม่ backfill · แถวเดิมเป็น NULL = ไอคอนเริ่มต้น "แมว") · **ไม่ใส่ CHECK ใน DB** เพื่อให้เพิ่ม/ถอดคีย์ได้โดยไม่ต้อง migration (allowlist บังคับใน service + เทสต์)
- **allowlist คีย์เป็น constant กลางที่เดียว** (platform ทำจากรายการของ ux · อยู่ที่ `src/lib/shared/group-icons.ts`): `GROUP_ICON_KEYS` (`as const`, ~24 คีย์ ASCII kebab-case เช่น `food`, `badminton`) + `DEFAULT_GROUP_ICON` · เซิร์ฟเวอร์ใช้ใน zod (`z.enum(GROUP_ICON_KEYS).nullable()`) · UI ใช้ map คีย์ → ไฟล์ SVG ของ ux · ห้ามรับรูป/URL/emoji/ข้อความอิสระ
- **อ่าน**: ค่าใน DB ที่ไม่อยู่ใน allowlist ปัจจุบัน (เช่นคีย์ที่ถอดออกภายหลัง) → แสดงเป็นไอคอนเริ่มต้น ไม่ error · DTO ส่ง `icon: string | null` ทุกที่ที่ส่งชื่อกลุ่มอยู่แล้ว (หัวปฏิทิน/ตัวเลือกกลุ่ม, การ์ดหน้ากลุ่ม, หน้าหลัก)
- **เขียน**: action `group.icon.update` (auth, R15 §8 — ผู้ดูแล/ผู้ช่วยดูแล + SA ตามกติกาแก้กลุ่มเดิม) ตรวจที่เซิร์ฟเวอร์ (กฎ 6) · กลุ่มที่ลบแล้ว → `NOT_FOUND` แบบเดียวกับ `group.update` · ส่ง `null` = กลับไปไอคอนเริ่มต้น · route จริง `PUT /api/groups/:gid/icon` (rate limit `group:icon` 30/10 นาที)
- **ลบ `place_search_cache`** + งาน cron `stalePlaceSearchCache` ในไฟล์ migration เดียวกัน — ย้อนไม่ได้ ([ADR 0013](../adr/0013-drop-place-search-cache.md)) · rollback = ย้อนแอปอย่างเดียว ตารางหายถาวร (รุ่นเก่ามีงาน cron ที่อ้างตารางนี้ใน batch เดียว → ดูขั้นตอนใน ADR 0013)
- ผลกับรุ่นเดิม: รุ่นก่อน 0006 ไม่อ่าน `groups.icon` → ไม่กระทบ · เทสต์: `tests/platform/migration-0006.test.ts` (ฐานที่มีข้อมูล R14 → ข้อมูลเดิมเท่าเดิม, `groups.icon` NULL, ไม่มีตาราง cache — R15-1)

### แชร์นัดให้คนนอก + migration 0007 (R18 §S, [ADR 0016](../adr/0016-appointment-share-guests.md) §2, `src/db/schema.ts` บรรทัด `appointmentShareLink`/`appointmentGuest`)
แหล่งความจริงของคอลัมน์คือ `src/db/schema.ts` + `drizzle/0007_r18_appointment_share.sql` — ข้างล่างเป็นสรุป
- **`appointment_share_link`**: `id` PK · `appointment_id` → appointment (**cascade**) · `created_by` → user (no action — แถว user ไม่ถูกลบจริง) · `token_hash` (hex HMAC ของ token · ไม่เก็บ token ดิบ) · `created_at` · `revoked_at` · `revoked_by` → user (set null) · unique `share_link_token_hash_uq(token_hash)` · partial unique `share_link_one_active_uq(appointment_id, created_by) WHERE revoked_at IS NULL` (1 ลิงก์ที่ยังไม่ยกเลิกต่อคนต่อนัด — S1) · index `share_link_appointment_idx`, `share_link_creator_idx(created_by, revoked_at)` · check `share_link_revoked_ck` · **ไม่มี** `expires_at`/`status` — "ลิงก์ใช้ได้" คำนวณสดทุกครั้ง (ยังไม่ยกเลิก · นัด active และ `end_at > now` · กลุ่มไม่ลบ · ผู้สร้างยังเป็นสมาชิกตั้งแต่ก่อนสร้างลิงก์ และบัญชี active — ADR 0016 §2.3, SQL fragment ที่เดียวใน `src/lib/data/repos/share-link.ts`)
- **`appointment_guest`**: PK `(appointment_id, user_id)` · `appointment_id` → appointment (cascade) · `user_id` → user (cascade) · `invited_by` → user (set null · ป้าย "มากับ X") · `link_id` → appointment_share_link (set null) · `response` (`going`/`maybe`/`not_going`/NULL) + `responded_at` · `joined_at` · `removed_at`/`removed_by` (ถูกสมาชิกนำออก = แถวคงไว้เป็นตัวกันกลับเข้านัดนั้น) · index `appointment_guest_user_idx(user_id)`, partial `appointment_guest_link_idx(link_id) WHERE link_id IS NOT NULL` · check `appointment_guest_response_ck`, `appointment_guest_responded_ck`, `appointment_guest_removed_ck` · "แขกที่มีผล" = `removed_at IS NULL` และกลุ่มของนัดไม่ลบ
- token ลิงก์ = `base64url(HMAC(K_tok, "share-link:"+id)[0..16))` 22 ตัว 128 บิต (derive จาก id จึงคืนลิงก์เดิมได้โดยไม่เก็บ token) · `K_tok`/`K_hash` = HKDF ของ `APP_SECRET` info `maewmeet/appointment-share-token/v1` / `maewmeet/appointment-share-hash/v1` (`src/lib/data/share-token.ts`) · หมุน `APP_SECRET` = ลิงก์เดิมใช้ไม่ได้ทั้งหมด (เหมือนโค้ดเชิญ)
- เพดานแขก `APPOINTMENT_GUESTS_MAX` = 10 ต่อนัด (`src/lib/shared/limits.ts`) ตรวจในคำสั่ง `INSERT … SELECT … WHERE (count) < :max` เดียวกับการเพิ่ม (S5) · แขกที่เป็นสมาชิกกลุ่มอยู่แล้วไม่ได้แถวแขก · แขกเข้าเป็นสมาชิกภายหลัง → ย้ายคำตอบเป็น `appointment_rsvp` แล้วลบแถวแขกใน tx เดียวกับการเข้ากลุ่ม (ADR 0016 §8.4)
- busy ของแขกไม่เข้าการหาวันว่างของกลุ่มเจ้าของนัด · นัดที่แขกตอบ `going` นับเป็นไม่ว่างใน**กลุ่มของแขกเอง** แบบ `other_group_appointment` (ไม่มี id/ชื่อ — ADR 0016 §5.3)
- ผลกับรุ่นเดิม: v0.15.0 ไม่อ่านตารางใหม่ → ย้อนแอปอย่างเดียวได้ (ADR 0016 §9 · OPERATIONS) · เทสต์: `tests/platform/migration-0007.test.ts` (มีแต่ CREATE · ON DELETE ตรง ADR · constraint · apply ซ้ำไม่พัง)

### Web Push + migration 0008 (รอบ WEB_PUSH, [ADR 0018](../adr/0018-web-push.md) §4, `src/db/schema.ts` บรรทัด `pushSubscription`)
แหล่งความจริงของคอลัมน์คือ `src/db/schema.ts` + `drizzle/0008_r19_web_push.sql` — ข้างล่างเป็นสรุป · เพิ่มอย่างเดียว ไม่ rebuild ตาราง
- **`push_subscription`**: `id` PK · `user_id` → user (**cascade**) · `session_id` → session (**cascade** — ออกจากระบบ/ออกทุกเครื่อง/เปลี่ยน PIN/ระงับ/ลบบัญชี/session หมดอายุ = แถวหายเอง) · `endpoint` · `p256dh` · `auth` (ทั้งสามห้าม log · กฎ 7) · `vapid_key_fp` (fingerprint ของ public key ตอน subscribe) · `created_at` · `last_seen_at` · `last_success_at` · `failure_count` (default 0) · unique `push_subscription_endpoint_uq(endpoint)` · index `push_subscription_user_idx(user_id)`, `push_subscription_session_idx(session_id)`
- **`notification_outbox.push_subscription_id`** (nullable) → push_subscription (**cascade** — ลบเครื่อง = แถวค้างของเครื่องนั้นหาย) · index `outbox_push_sub_idx` · NULL = ช่องทางอื่น (LINE) · `channel` เพิ่มค่า `'web_push'` ใน enum ของ Drizzle อย่างเดียว (DDL `0000` ไม่มี CHECK ที่คอลัมน์นี้)
- **`user.push_preview`** `text NOT NULL DEFAULT 'full'` + check `user_push_preview_ck` (`'full'|'hidden'`) — ค่าต่อบัญชีของสวิตช์ "ซ่อนรายละเอียดบนหน้าจอล็อก" (D2 · ค่าปริยาย `full`)
- ผลกับรุ่นเดิม: v1.3.0 ไม่อ่านตาราง/คอลัมน์ใหม่ และคอลัมน์ใหม่ nullable/มี default → รันคู่ระหว่าง deploy ได้ · boss รัน migration บน preview/prod ก่อน merge (WEB_PUSH_CONTRACT §3)

### ความต่างจาก "โมเดลข้อมูลร่าง" ใน PRD §5 (เหตุผลสั้น)
| PRD ร่าง | ฉบับนี้ | เหตุผล |
|---|---|---|
| `user.failed_attempts`, `locked_until` | ย้ายไป `login_throttle` (คีย์ด้วย username ที่พิมพ์) | lockout ต้องเหมือนกันไม่ว่าบัญชีมีจริงหรือไม่ (U1 AC กันไล่ชื่อ) — ADR 0002 §3 |
| `user.username` | + `username_normalized` (unique) | D2 ไม่สนตัวพิมพ์ แต่แสดงตามที่พิมพ์ |
| — | `user.pin_pepper_version`, `updated_at`, `deleted_at` | rotation pepper, ลบบัญชี (U13) |
| `session(id, user_id, expires_at, user_agent)` | + `created_at`, `last_seen_at`; `id` = hash ของ token | ADR 0002 §4 |
| `pin_reset_request` | + `device_token_hash`, `requester_ua/country`, `pending_expires_at`, `used_at` | ผูก `123456` กับเครื่อง + ข้อมูลให้ admin ยืนยัน (ADR 0002 §6) |
| `group` | ชื่อตาราง `groups` + `tz`, `updated_at` · + `icon` (R15) | คำสงวน SQL · ADR 0004 §4 · ไอคอนกลุ่ม R15 §1.2 |
| `group_invite` | + `code_hint`, `uses_count`, `revoked_by` | U5/U6 รายการโค้ด + audit |
| `busy_block` | + `created_at/updated_at`, index · + `series_id` (R6F) · + `routine_id` (R14) | ชุดรายวัน ADR 0010 · routine ADR 0012 |
| — | `busy_routine`, `busy_routine_skip` (R14) | busy ทำซ้ำรายสัปดาห์ (ADR 0012) |
| `group_member` | + `color_slot`, `shape_slot` (R6C) | สมาชิกเลือกสี/รูปทรงเองในกลุ่ม |
| `appointment` | + `local_date`, `cancelled_*`, timestamps · + `scheduled_at` (R10) | U10.2 นัดยกเลิกยังเห็นได้ · ตัดสินเตือนก่อนนัด (ADR 0011) |
| — | `appointment_reminder`, `line_link_code` (R10) | กันเตือนซ้ำ · เชื่อม LINE ด้วยโค้ดครั้งเดียว (ADR 0011) |
| — | `appointment_share_link`, `appointment_guest` (R18) | แชร์นัดให้คนนอกกลุ่มโดยไม่ให้เข้ากลุ่ม (ADR 0016) |
| `appointment_rsvp` | + `updated_at` | — |
| `audit_log(target)` | แยก `target_type`, `target_id`, `group_id`, `meta` | ค้น/กรองในหน้า admin (U12) |
| `notification_outbox` | + `notification_id`, `next_attempt_at`, `last_error`, `sent_at` · + `push_subscription_id` (WEB_PUSH) | retry (ADR 0007) · ผลรายเครื่องของ Web Push (ADR 0018) |
| — | `push_subscription` (WEB_PUSH) · `user.push_preview` | ส่งแจ้งเตือนของกระดิ่งไปที่เครื่อง (ADR 0018) |
| — | `rate_limit_bucket`, ~~`place_search_cache`~~ (ลบใน 0006) | rate limit ไม่มี Redis (ADR 0002) · Nominatim policy (ADR 0001) — เลิกใช้ R13, ลบ R15 (ADR 0013) |
| — | `pepper_fingerprint`, `system_heartbeat` | ตรวจ pepper ผิดค่า (ADR 0002 §7.2) · keep-alive Turso (ADR 0001 §3.1) |

### กฎข้อมูลที่ schema บังคับไม่ได้ (บังคับใน service + เทสต์)
- username: `^[a-z0-9._]{3,20}$` หลัง normalize (ASCII เท่านั้น กันตัวอักษรหน้าตาเหมือนกัน) · display name: 1–40 ตัวอักษรใดก็ได้ (ไทยได้)
- ลบบัญชี (U13): ต้องไม่ถือ role admin กลุ่มใด → ลบ session, busy, busy routine (ต้องลบเอง — anonymize ไม่เกิด cascade, ADR 0012), rsvp, notification, membership, คำเชิญค้าง, R18: ลิงก์ชวนที่ตัวเองสร้าง (ตั้ง `appointment_guest.link_id = NULL` ก่อน — แขกที่ชวนไว้อยู่ต่อ) + แถวแขกของตัวเอง (ADR 0016 §7.4) → anonymize แถว user (`username_normalized = 'deleted:'||id`, `username=''`, `display_name=''`, `pin_hash=NULL`, `line_user_id=NULL`, `status='deleted'`) — คงแถวไว้ให้ FK ของนัด/audit · UI แสดงชื่อเป็นคีย์แปล "ผู้ใช้ที่ลบบัญชีแล้ว"
- หมดอายุทุกชนิด (โค้ดเชิญ, reset) ตรวจแบบ lazy ตอนอ่าน — cron แค่เก็บกวาด

## 4. Session และ actor (สรุป — ละเอียดใน ADR 0002 §4)
`getActor(cookies)`: ไม่มี cookie → `{kind:'anonymous'}` · มี → `SELECT … FROM session JOIN user WHERE session.id = sha256(token) AND expires_at > now` → ไม่เจอ/หมดอายุ → anonymous + ลบ cookie · `user.status != 'active'` → ลบ session ทั้งหมดของ user แล้วถือเป็น anonymous · คืน `{kind:'user', id, isSuperAdmin, status, mustChangePin}`
Layout `(app)` เรียก `getActor` → anonymous → redirect `/login` · `mustChangePin` → redirect `/set-pin` (เป็น UX เท่านั้น ด่านจริงคือ `can()`)

## 5. API endpoint ต่อ story
ทุก endpoint: JSON, prefix `/api`, ผ่าน wrapper ข้อ 2 · ตารางนี้ **ตรงกับ `ROUTE_MANIFEST` ใน `src/app/api/_lib/manifest.ts` ที่ v1.0.0 ทีละแถว (81 route · R16 ไม่มี route ใหม่ · R17 เพิ่ม `POST /api/admin/groups/:gid/restore` · R18 เพิ่ม 8 route ของแชร์นัด — ท้ายตาราง)** · หน้า `/i/[token]` ไม่ใช่ API route (Server Component เรียก service ตรง ด้วย action `appointment.share.preview`) — path เขียนแบบ manifest (`:param`) · คอลัมน์ "action" = ชื่อใน [ADR 0003](../adr/0003-rbac.md) ที่ service เรียก · "auth" = `actor` (session + CSRF Origin/JSON สำหรับ non-GET) / `cron` (Bearer `CRON_SECRET`) / `public` · "เจ้าของ" = บทบาทที่เขียน route
เพิ่ม/เปลี่ยน route ใน manifest ต้องแก้ตารางนี้ใน PR เดียวกัน (DOCS_SYNC §2) · เทสต์ `tests/ops/docs-sync.test.ts` ตรวจว่าทุก path ใน manifest มีในไฟล์นี้

| Story | Method + path | action (RBAC) | auth | หมายเหตุ | เจ้าของ |
|---|---|---|---|---|---|
| ระบบ | `GET /api/cron/daily` | — | cron | ข้อ 8 · งานแรก = เขียน heartbeat | Platform |
| ระบบ | `POST /api/cron/heartbeat` | — | cron | GitHub Actions ทุก 12 ชม. เขียน heartbeat แล้วคืน `heartbeatAgeHours` | Platform |
| ระบบ | `GET /api/health` | — | public | 200/503 + `checks: {db, pepper, heartbeat}` เป็น pass/fail เท่านั้น (ADR 0002 §7.1) | OPS |
| U14, U15 | `POST /api/prefs` | `prefs.cookie.set` | actor | `{locale?, theme?}` ตั้ง cookie (ก่อนล็อกอิน / must_change_pin) · ล็อกอินอยู่ + ส่ง locale → บันทึก `user.locale` ด้วย (R15b) · R16 H2: ล็อกอินอยู่ → RL `prefs:update` 60/10 นาที/ผู้ใช้ (เกิน = 429 ไม่ตั้งคุกกี้ใหม่ คุกกี้เดิมคงอยู่) · ไม่ได้ล็อกอินไม่นับ | Platform |
| U1 | `POST /api/auth/signup` | `auth.signup` | actor | `{username, displayName, pin, pinConfirm}` · RL 5/ชม./IP · สร้าง session ทันที · locale/theme จาก cookie | Auth |
| U1 | `POST /api/auth/login` | `auth.login` | actor | `{username, pin}` · throttle (ADR 0002 §3) · ตั้ง cookie session + `mm_locale`/`mm_theme` จากบัญชี | Auth |
| U1, U3 | `POST /api/auth/logout` | `auth.logout` | actor | ลบ session ปัจจุบัน · อนุญาตระหว่าง must_change_pin | Auth |
| U1, U13 | `POST /api/auth/logout-all` | `self.session.revokeAll` | actor | ลบทุก session ของตัวเอง | Auth |
| U1 | `GET /api/auth/session` | `self.read` | actor | คืน `{id, username, displayName, isAdmin, mustChangePin, locale, theme}` หรือ 401 | Auth |
| U2 | `POST /api/auth/pin-reset` | `auth.pinReset.request` | actor | `{username}` · ตอบ 202 เหมือนกันทุกกรณี + cookie `mm_reset` | Auth |
| U2 | `GET /api/auth/pin-reset/status` | `auth.pinReset.status` | actor | จาก cookie `mm_reset`: `pending \| approved(expiresAt) \| closed` | Auth |
| U2, U12 | `GET /api/auth/admin/pin-resets` | `pinReset.list` | actor | `?status=` · รายการคำขอ + requester_ua/country | Auth |
| U2, U12 | `POST /api/auth/admin/pin-resets/:id/approve` | `pinReset.decide` | actor | → approved, pin_hash = NULL, audit, notification | Auth |
| U2, U12 | `POST /api/auth/admin/pin-resets/:id/reject` | `pinReset.decide` | actor | → rejected, audit | Auth |
| U3, U13 | `POST /api/auth/pin` | `self.pin.change` | actor | `{newPin, newPinConfirm, currentPin?}` (currentPin ไม่ต้องเมื่อ must_change_pin) | Auth |
| U4 | `POST /api/groups` | `group.create` | actor | `{name}` → ผู้สร้างเป็น admin | Platform |
| U4 | `GET /api/groups` | `group.list.mine` | actor | กลุ่มที่เป็นสมาชิก + role ของฉัน + `icon` | Platform |
| U4, U6 | `GET /api/groups/:gid` | `group.view` | actor | รายละเอียด + สมาชิก (id, display name, role, สี/รูปทรง) | Platform |
| U6, D9 | `PATCH /api/groups/:gid` | `group.update` | actor | `{name?, freeWindowStartMin?, freeWindowEndMin?, minFreeMinutes?}` · R16 H1: RL `group:settings` 30/10 นาที/ผู้ใช้ (ทุกกลุ่มรวม) นับหลังด่านบัญชี — 404/403 ของด่านกลุ่มก็นับ (ถังเต็ม → 429 แทน 404/403) · ด่านบัญชี (anonymous/suspended/must_change_pin) ไม่นับ | Platform |
| U6 | `DELETE /api/groups/:gid` | `group.delete` | actor | soft delete + audit | Platform |
| U6 (R15) | `PUT /api/groups/:gid/icon` | `group.icon.update` | actor | `{icon: <คีย์ใน allowlist> \| null}` · `.strict()` · RL `group:icon` · route แยกเพื่อให้ 1 route = 1 action | Platform |
| U6, D7 | `DELETE /api/groups/:gid/members/:uid` | `member.remove` | actor | 409 ถ้าเป้าหมายเป็น admin | Platform |
| U6 | `PATCH /api/groups/:gid/members/:uid` | `member.setRole` | actor | `{role: 'moderator' \| 'member'}` | Platform |
| R6C | `PATCH /api/groups/:gid/members/me/appearance` | `member.setOwnAppearance` | actor | `{color: 1–10 \| null, shape: 1–10 \| null}` → `group_member.color_slot/shape_slot` · RL `member:appearance` | Platform |
| U6, D8 | `POST /api/groups/:gid/transfer-admin` | `group.transferAdmin` | actor | `{toUserId}` · admin เดิมกลายเป็น moderator | Platform |
| U6, D8 | `POST /api/groups/:gid/leave` | `group.leave` | actor | 409 ถ้าเป็น admin | Platform |
| U5 (ก) | `POST /api/groups/:gid/invites/direct` | `invite.direct.create` | actor | `{username}` · RL 30/ชม. · สร้าง notification `group.invite.received` — R16 H4: params มี `actorSystemAdmin` (super admin ที่ไม่ใช่สมาชิกเชิญ → `true` + `inviterName ''`) · คำตอบ `invite` เป็น `InviteDto` มี `creatorSystemAdmin` (H4c — กติกาเดียวกับรายการคำเชิญ) | Platform |
| U5 (ข) | `POST /api/groups/:gid/invites/code` | `invite.code.create` | actor | คืนโค้ด **ครั้งเดียว** (`XXXX-XXXX`, alphabet 31 ตัว ตัด 0 O 1 I L) + expiresAt | Platform |
| U5, U6 | `GET /api/groups/:gid/invites` | `invite.list` | actor | MEM เห็นเฉพาะของตัวเอง · `InviteDto` มี `creatorSystemAdmin` — R16 H4c: ผู้สร้างเป็น super admin และไม่ใช่สมาชิกกลุ่มนั้น *ณ ตอนอ่าน* → `true` + `creatorName ''` (UI แสดง `common.systemAdmin`; `creatorName ''` + ธง false = บัญชีที่ลบแล้ว) · ธงภายใน `creatorIsSuperAdmin`/`creatorIsMember` ไม่ออกทาง API | Platform |
| U5, U6 | `DELETE /api/groups/:gid/invites/:iid` | `invite.revoke` | actor | | Platform |
| U5 (ข) | `POST /api/invites/redeem` | `invite.code.redeem` | actor | `{code}` · ผิด/หมดอายุ/เพิกถอน → `INVITE_INVALID` เดียวกัน · RL ADR 0002 · สมาชิกเดิม → 200 ไม่สร้างแถว | Platform |
| U5 (ก) | `GET /api/me/invites` | `invite.direct.list.mine` | actor | คำเชิญตรงที่ค้าง · DTO `{id, groupId, groupName, inviterName, createdAt, expiresAt, actorSystemAdmin}` — R16 H4b: ผู้สร้างเป็น super admin และไม่ใช่สมาชิกกลุ่มนั้น *ณ ตอนอ่าน* → `actorSystemAdmin: true` + `inviterName ''` (UI แสดง `common.systemAdmin`) · ธงภายใน `inviterIsSuperAdmin`/`inviterIsMember` ไม่ออกทาง API | Platform |
| U5 (ก) | `POST /api/me/invites/:iid/accept` | `invite.direct.respond` | actor | | Platform |
| U5 (ก) | `POST /api/me/invites/:iid/decline` | `invite.direct.respond` | actor | | Platform |
| U7 | `GET /api/me/busy` | `busy.list.own` | actor | `?from&to` · เห็นครบรวม note | Platform |
| U7 | `POST /api/me/busy` | `busy.create` | actor | `{allDay, startDate, endDate, startTime?, endTime?, tz?, title?, note?, hideDetail}` → `normalizeBusyInput` (ADR 0004) · ชุดรายวัน (ADR 0010) | Platform |
| U7 | `PATCH /api/me/busy/:id` | `busy.update` | actor | เจ้าของเท่านั้น · บนแถว routine = แยกเป็น busy เดี่ยว + skip | Platform |
| U7 | `DELETE /api/me/busy/:id` | `busy.delete` | actor | เจ้าของเท่านั้น · บนแถว routine = ลบวันนั้น + บันทึก skip | Platform |
| U7 (v1.1/v1.2) | `POST /api/me/busy/import/preview` | `busy.create` | actor | `{icsText, windowDays?}` ≤ 512 KB / 20,000 บรรทัด / 500 VEVENT / แตกออก ≤ 500 รายการ (รองรับ `RRULE` DAILY/WEEKLY/MONTHLY + `EXDATE` + `RECURRENCE-ID`, บังคับ `END:VCALENDAR`) · ตรวจ actor+ด่านบัญชีก่อนอ่าน body 768 KB · เทียบซ้ำ + คืนโควตา 300 · RL `busy:import:preview` (20/10 นาที) — ADR 0017 | Platform |
| U7 (v1.1) | `POST /api/me/busy/import` | `busy.create` | actor | `{items (1..100), hideDetail? (ดีฟอลต์ true), skipDuplicates?}` · batch insert อะตอมมิกใน tx เดียว (เพดาน 300) · RL `busy:import` (10/10 นาที) — ADR 0017 | Platform |
| U7 (R14) | `GET /api/me/busy-routines` | `busy.routine.list.own` | actor | routine ของฉัน (รวม note) + จำนวนวันที่เหลือ + `skippedDates` · ชุดที่ยังไม่จบครบทุกชุด + ที่จบแล้ว ≤ 50 · ADR 0012 | Platform |
| U7 (R14) | `POST /api/me/busy-routines` | `busy.routine.create` | actor | กฎ (`weekdays`, เวลา/all-day, ช่วง weeks/months) → ขยายแถวใน tx เดียว · zod `.strict()` | Platform |
| U7 (R14) | `PATCH /api/me/busy-routines/:id` | `busy.routine.update` | actor | เจ้าของเท่านั้น (SA ไม่ได้) · `from` = แก้ตั้งแต่สัปดาห์/เดือนนั้น (ไม่ส่ง = ทุกวันที่ยังไม่ผ่าน) | Platform |
| U7 (R14) | `DELETE /api/me/busy-routines/:id` | `busy.routine.delete` | actor | `?from=` · มี `from` = หยุดตั้งแต่วันนั้น · ไม่มี = ลบทั้งหมดรวมอดีต | Platform |
| U7 (R15) | `POST /api/me/busy-routines/:id/skips` | `busy.routine.update` | actor | `{add?, remove?}` ≤ 31 วัน · tx เดียว ทั้งหมดหรือไม่มี · RL `busy:routine` · คืนวัน = ขยายใหม่ตามกฎปัจจุบัน เฉพาะวันที่ยังไม่ผ่าน · เพดาน 1,500 — ADR 0012 §13 | Platform |
| U8 | `GET /api/groups/:gid/calendar` | `group.calendar.view` | actor | `?from&to` ≤ 62 วัน · หน้าจอเดือนส่งช่วง `monthGrid()` **เริ่มวันจันทร์** (ADR 0004) · busy กรองตาม ADR 0006/0009 · นัดในช่วง · ≤ 5,000 รายการ | Platform |
| U9, U9.1 | `GET /api/groups/:gid/availability` | `group.availability.view` | actor | `?from&to` · ผล ADR 0005 + blockers (กรอง ADR 0006) · คำนวณจาก ≤ 32,000 แถว + รวมช่วงต่อคน (R14 B11) · ส่งรายละเอียด ≤ 5,000 + `detailTruncated` | Platform |
| U10, U10.1 | `POST /api/groups/:gid/appointments` | `appointment.create` | actor | บันทึก + `warnings` + notification `appointment.created` · RL `appt:create:s`/`appt:create:d` | Platform |
| U8, U10 | `GET /api/groups/:gid/appointments` | `appointment.view` | actor | `?from&to` · รวมนัดที่ยกเลิก (U10.2) | Platform |
| U10, U10.1 | `POST /api/groups/:gid/appointments/check` | `appointment.create` | actor | ตรวจนัดทับ busy ล่วงหน้า คืน `warnings` ไม่บันทึก | Platform |
| U10 | `GET /api/appointments/:id` | `appointment.view` | actor | + RSVP สรุป + ของฉัน | Platform |
| U10.2 | `PATCH /api/appointments/:id` | `appointment.update` | actor | คืน `warnings` ใหม่ | Platform |
| U10.2 | `POST /api/appointments/:id/cancel` | `appointment.cancel` | actor | status = cancelled (ยังเห็นได้) · แจ้ง `appointment.cancelled` (ส่ง LINE หลังตอบ API — R11) | Platform |
| U10.1 | `PUT /api/appointments/:id/rsvp` | `appointment.rsvp` | actor | `{response: 'going' \| 'maybe' \| 'not_going'}` | Platform |
| R12 | `GET /api/appointments/:id/calendar.ics` | `appointment.view` | actor | ไฟล์ .ics ชื่อคงที่ `maewmeet-plan.ics` · เปิดแบบ navigate แล้วไม่สำเร็จ → 303 ไปหน้านัด · cross-site navigate → FORBIDDEN | Platform |
| U11 | `GET /api/me/appointments` | `appointment.list.mine` | actor | `?limit&rsvp=` · นัด active ที่ยังไม่จบ ข้ามทุกกลุ่ม · `rsvp=going` = นัดที่ฉันตอบไป (R6D) | Platform |
| ADR 0007 | `GET /api/me/notifications` | `notification.list.own` | actor | `?cursor=` | Platform |
| ADR 0007 | `POST /api/me/notifications/read` | `notification.markRead.own` | actor | | Platform |
| U13, U14, U15 | `PATCH /api/me` | `self.update` | actor | `{displayName?, locale?, theme?}` · ตั้ง cookie ภาษา/ธีมด้วย · RL `me:rename` (ข้อมูลตัวเองอ่านผ่าน `GET /api/auth/session`) | Platform |
| U13 | `POST /api/me/delete` | `self.delete` | actor | `{pin, confirmUsername}` (`.strict()`) · R17 A1: `confirmUsername` normalize แบบ login ต้องตรงชื่อผู้ใช้ของตัวเอง — ไม่ส่ง/ไม่ตรง → 400 `VALIDATION` `{fields:{confirmUsername:'REQUIRED'\|'MISMATCH'}}` ก่อน verify PIN (ไม่นับเป็น PIN ผิด) · 409 ถ้ายังเป็น admin กลุ่ม · ล้างข้อมูลทันที กู้ไม่ได้ (ADR 0015 B1) · ล้างคุกกี้ session + `mm_group` | Platform |
| U12 | `GET /api/admin/users` | `admin.user.list` | actor | `?q=&cursor=` · ค้นหา username/display name + สถานะล็อก | Platform |
| U12 | `POST /api/admin/users/:id/suspend` | `admin.user.suspend` | actor | ลบทุก session · audit | Platform |
| U12 | `POST /api/admin/users/:id/unsuspend` | `admin.user.suspend` | actor | audit | Platform |
| U12 | `POST /api/admin/users/:id/unlock` | `admin.user.unlock` | actor | ลบ `login_throttle` ของ username นั้น · audit | Platform |
| U12 | `GET /api/admin/groups` | `admin.group.list` | actor | `?q=&status=active\|deleted\|all&cursor=` · โอน admin/ลบกลุ่มใช้ endpoint กลุ่มปกติ (SA ผ่าน policy) · R17: แต่ละแถวมี `purgeAt` (epoch ms ที่จะลบถาวร · null = ยังไม่ลบ) · `restorable` · `restoreBlockedReason` (`'RETENTION_EXPIRED'\|'NO_ACTIVE_ADMIN'\|null`) คำนวณที่เซิร์ฟเวอร์ (ADR 0015 §2–3) | Platform |
| U12 | `GET /api/admin/groups/:gid` | `admin.group.view` | actor | รายละเอียดกลุ่มเพื่อดูแล (ไม่มี busy/รายละเอียดนัด) + audit · R17: มี `purgeAt`/`restorable`/`restoreBlockedReason` เหมือนรายการ | Platform |
| R17 G1 | `POST /api/admin/groups/:gid/restore` | `admin.group.restore` | actor | super admin เท่านั้น (ไม่ใช่ SA → 403 แบบ admin route อื่น) · limiter เขียนของ admin · UPDATE มีเงื่อนไขคำสั่งเดียว (ยังลบอยู่ + ยังไม่ถึง `purgeAt` + มี admin ที่บัญชี active) → audit `group.restore` + notify `group.restored` ในธุรกรรมเดียว · 200 `{group:{id, restored:true, changed}}` (`changed:false` = ไม่ได้ลบอยู่) · 404 ไม่มี/ลบถาวรแล้ว · 409 `CONFLICT {reason:'RETENTION_EXPIRED'\|'NO_ACTIVE_ADMIN'}` (ADR 0015 §3) | Platform |
| U12 | `GET /api/admin/audit` | `admin.audit.view` | actor | `?cursor=&targetType=` | Platform |
| R6D G1 | `PUT /api/me/current-group` | `member.setCurrentGroup` | actor | `{gid}` → คุกกี้ `mm_group` · ไม่ใช่สมาชิก → 404 ไม่มี Set-Cookie (ADR 0009 §5) | Platform |
| R10 | `GET /api/cron/reminders` | — | cron | เตือนก่อนนัด (Vercel Schedules ทุก 15 นาที เรียกแบบ GET) · รันซ้ำได้ · จากนั้นส่ง outbox LINE (ADR 0011) | Platform |
| R10 | `POST /api/cron/reminders` | — | cron | ทำงานเหมือน GET (เผื่อตัวเรียกภายนอก เช่น fallback cron-job.org ตาม ADR 0011 — ยังไม่ได้ใช้) | Platform |
| R10 | `POST /api/line/webhook` | — | public | ไม่มี actor/CSRF · ด่านคือ `X-Line-Signature` กับ raw body (`LINE_MESSAGING_CHANNEL_SECRET`) · body ≤ 256 KB · ≤ 20 events · รับโค้ดเชื่อมจากแชท OA → ตั้ง `user.line_user_id` | Integrations |
| R10 | `GET /api/me/line` | `self.read` | actor | สถานะเชื่อม LINE ของฉัน (ไม่ส่ง LINE user id ออก) | Platform |
| R10 | `POST /api/me/line` | `self.update` | actor | สร้างโค้ดเชื่อม (คืนครั้งเดียว · DB เก็บ HMAC · อายุ 10 นาที) → 201 · RL `line:code:create` | Platform |
| R10 | `DELETE /api/me/line` | `self.update` | actor | ยกเลิกการเชื่อม | Platform |
| WEB_PUSH | `GET /api/me/push` | `self.read` | actor | `{available, vapidPublicKey, preview, devices:[{id, createdAt, lastSuccessAt, isThisSession}]}` · ไม่มี env VAPID = `available:false`, `vapidPublicKey:null` · ไม่คืน endpoint/คีย์ (ADR 0018 §3) | Platform |
| WEB_PUSH | `PATCH /api/me/push` | `self.update` | actor | `{preview:'full'\|'hidden'}` (`.strict()`) → `user.push_preview` (D2) · ใช้ได้แม้ไม่มี env VAPID · RL `push:write:u` | Platform |
| WEB_PUSH | `PUT /api/me/push/subscription` | `self.update` | actor | `{endpoint, keys:{p256dh, auth}, expirationTime?}` (`.strict()`) · upsert ตาม endpoint ผูก session ปัจจุบัน · ตรวจ endpoint (กัน SSRF · `https:` ไม่มี userinfo/พอร์ต/fragment · ≤ 1024 · allowlist โฮสต์ `PUSH_HOST_ALLOWLIST` ใน `src/lib/integrations/push/endpoint.ts`: `push.apple.com` + subdomain · `fcm.googleapis.com` · `updates.push.services.mozilla.com` · `notify.windows.com` + subdomain — นอกจาก Apple ยังต้องยืนยันกับ endpoint จริงบน preview (D7)) + ขนาดคีย์ → 400 `VALIDATION` · เกิน 10 เครื่อง/คน ลบตัว `last_seen_at` เก่าสุด · ไม่มี env = `FEATURE_DISABLED` · RL `push:write:u` · คืน `{device}` | Platform |
| WEB_PUSH | `DELETE /api/me/push/subscription/:id` | `self.update` | actor | ลบเครื่องของตัวเอง · ของคนอื่น/ไม่มี → 404 `NOT_FOUND` (เท่ากัน) · RL `push:write:u` | Platform |
| WEB_PUSH | `POST /api/me/push/test` | `self.update` | actor | ส่งข้อความทดสอบไปเครื่องของ session นี้ทันที (ไม่เขียนกระดิ่ง ไม่ผ่าน outbox) → `{sent, failed}` · ไม่มีเครื่องของ session นี้ → 404 · 404/410 จาก push service = ลบ subscription · ไม่มี env = `FEATURE_DISABLED` · RL `push:test:u` | Platform |
| R18 S1 | `POST /api/appointments/:id/share-link` | `appointment.share.create` | actor | get-or-create ลิงก์ของฉันสำหรับนัดนี้ → `{url, linkId, createdAt, reused}` (กดซ้ำได้ลิงก์เดิม) · สมาชิกทุก role · SA ที่ไม่ใช่สมาชิก 403 · นัดยกเลิก 409 `APPOINTMENT_CANCELLED` · จบแล้ว 409 `APPOINTMENT_PAST` · คนนอก/กลุ่มลบ 404 · RL `share:create:u` · audit `appointment.share.create` (meta `linkId` ไม่มี token) | Platform |
| R18 S2 | `DELETE /api/appointments/:id/share-links/:lid` | `appointment.share.revoke` | actor | ผู้สร้างลิงก์ · ผู้สร้างนัด · admin/mod · SA (audited) · `:lid` ไม่ใช่ของนัด `:id` → 404 (กัน IDOR) · RL `share:revoke:u` | Platform |
| R18 S4 | `POST /api/share/join` | `appointment.guest.join` | actor | body `{token}` (`.strict()` · token ไม่อยู่ใน path ของ API) · ผล `{status:'guest'\|'member', appointmentId, joined}` (`joined:false` = เป็นแขก/สมาชิกอยู่แล้ว) · ใช้ไม่ได้ → 404 `SHARE_LINK_INVALID` (ทุกเหตุ body เดียวกัน) / 410 `SHARE_LINK_EXPIRED` · เต็ม → 409 `SHARE_FULL {max:10}` · RL `share:join:u`/`share:join:ip` (นับเฉพาะ token ใช้ไม่ได้) + `share:guest:u` | Platform |
| R18 S4 | `GET /api/appointments/:id/guest` | `appointment.guest.view` | actor | `GuestAppointmentDto` (allowlist — ไม่มีชื่อสมาชิก/รายชื่อคนตอบ · มีแค่ `counts` going/maybe) · สมาชิก/คนนอก/แขกที่ถูกนำออก/กลุ่มลบ → 404 | Platform |
| R18 S4 | `DELETE /api/appointments/:id/guest` | `appointment.guest.leave` | actor | แขกออกเอง — ลบแถว (กลับเข้าได้ด้วยลิงก์ที่ยังใช้ได้) · RL `share:guest:u` · ไม่แจ้งใคร | Platform |
| R18 S4 | `PUT /api/appointments/:id/guest/rsvp` | `appointment.guest.rsvp` | actor | `{response}` แบบ `rsvpInputSchema` เดิม · เก็บในแถวแขก · นัดยกเลิก/จบ → 409 · RL `appt:rsvp` เดิม · แจ้งผู้สร้างนัด `appointment.rsvp_changed` + `responderGuest: true` | Platform |
| R18 S4 | `GET /api/appointments/:id/guest/calendar.ics` | `appointment.guest.view` | actor | `.ics` ของแขก (builder เดียวกับสมาชิก) | Platform |
| R18 S6 | `DELETE /api/appointments/:id/guests/:uid` | `appointment.guest.remove` | actor | ผู้สร้างนัด · ผู้ชวน (`invited_by`) · admin/mod · SA (audited) · ตั้ง `removed_at` (ไม่ลบแถว → กลับเข้านัดนี้ไม่ได้) · แจ้งแขก `appointment.guest.removed` (กระดิ่ง) · RL `share:guest:remove:u` | Platform |
| R18 S3 | (หน้า) `GET /i/[token]` | `appointment.share.preview` | public | **ไม่อยู่ใน manifest** — `src/app/i/[token]/page.tsx` เรียก service (`src/lib/data/services/share.ts`, `src/lib/data/share-page.ts`) · `SharePreviewDto` (ชื่อนัด เวลา สถานที่ ชื่อกลุ่ม/ไอคอน ผู้ชวน ยอด going/maybe — ไม่มีชื่อสมาชิก/description/id) · ไม่มีผลข้างเคียงนอกจากถัง `share:view:ip` · noindex + `X-Robots-Tag` + `referrer: no-referrer` · ยังไม่ล็อกอิน → `/login?next=/i/<token>` (`safeNext` ใน `src/lib/shared/safe-next.ts` ยอมเฉพาะ `^/i/[A-Za-z0-9_-]{22}$`) | Frontend + Platform |
| U10 (เลิกใช้) | ~~`GET /api/places/search?q=`~~ | ~~`place.search`~~ | — | เอาออกแล้ว R13 · ตาราง cache ลบ R15 (ADR 0013) · **ไม่อยู่ใน manifest** | — |

ครอบคลุม story: U1 ✓ U2 ✓ U3 ✓ U4 ✓ U5 ✓ U6 ✓ U7 ✓ U8 ✓ U9 ✓ U9.1 ✓ U10 ✓ U10.1 ✓ U10.2 ✓ U11 ✓ U12 ✓ U13 ✓ U14 ✓ U15 ✓ · R18 §S1–S6 ✓ (ไล่ทีละข้อใน `docs/reports/v1-readiness.md`)

### 5.1 action RBAC ใหม่ของ R18 (ADR 0016 §5 · `src/lib/rbac/actions.ts`, `can.ts`)
ทางของแขกเป็น action/route/DTO **แยก** จากของสมาชิก — `appointment.view`/`rsvp`/`update`/`cancel` เดิมไม่เปลี่ยน (แขกได้ 404 เหมือนคนนอก)

| action | resource | ใครทำได้ (หลังด่านบัญชีเดิมของ `can()`) |
|---|---|---|
| `appointment.share.preview` | `none` | **PUBLIC** (อยู่ใน `PUBLIC_ACTIONS`) — ใครก็ได้ที่ถือ token · ข้อมูลจำกัดที่ `SharePreviewDto` · ไม่อยู่ใน `PIN_CHANGE_ALLOWED` |
| `appointment.share.create` | `appointment` | สมาชิกทุก role · SA ที่ไม่ใช่สมาชิก FORBIDDEN · คนนอก/กลุ่มลบ NOT_FOUND |
| `appointment.share.revoke` | `shareLink` (ใหม่) | admin/mod · สมาชิกที่เป็นผู้สร้างลิงก์หรือผู้สร้างนัด · SA = `ALLOW_AUDITED` · สมาชิกอื่น FORBIDDEN |
| `appointment.guest.join` | `none` | ผู้ใช้ที่ล็อกอิน active ไม่ติดเปลี่ยน PIN (ความสามารถจริงอยู่ที่ token) |
| `appointment.guest.view` / `.rsvp` / `.leave` | `appointmentGuest` (ใหม่) | เฉพาะผู้ที่เป็นแขกที่มีผลของนัดนั้น · เป็นสมาชิกกลุ่ม → NOT_FOUND (ใช้ทางสมาชิก) · กลุ่มลบ → NOT_FOUND · ไม่มีข้อยกเว้น SA |
| `appointment.guest.remove` | `guestTarget` (ใหม่) | admin/mod · สมาชิกที่เป็นผู้สร้างนัดหรือผู้ชวนแขกคนนั้น · SA = `ALLOW_AUDITED` |

- resource ใหม่: `ShareLinkResource`, `AppointmentGuestResource`, `GuestTargetResource` (`src/lib/rbac/types.ts`) · โหลดโดย `loadShareLinkCtx`/`loadGuestTargetCtx` + `loadAppointmentCtx` เติม `isGuest` (`src/lib/data/policy-context.ts`)
- เทสต์: `tests/rbac/share-guests.test.ts`, `tests/rbac/matrix.fixture.ts` (เพิ่มแถว R18), `tests/security/rbac-invariants.test.ts`, `tests/security/authorize-first.test.ts`
- DTO ของสมาชิก (`GET /api/appointments/:id`) เติม `guests {items, counts, max}`, `shareLinks[]` (`url` เฉพาะลิงก์ของฉัน · ไม่มี `token_hash`), `permissions.canShare` · `GET /api/me/appointments` คืนนัดที่ฉันเป็นแขกด้วย (`viewerKind: 'guest'`)
- notification ชนิดใหม่ (ADR 0007): `appointment.guest.updated`, `appointment.guest.cancelled` (LINE เฉพาะแขกที่ตอบไป เหมือนสมาชิก), `appointment.guest.removed` (กระดิ่งเท่านั้น) — ไม่มีชื่อ/id ผู้กระทำ · เตือนก่อนนัดถึงแขกผ่าน `listReminderAudience` เดิม นับในเพดาน OA 300/เดือนเดิม
- audit action ใหม่ (target_type `appointment`, ไม่มี token/hash/URL ใน meta): `appointment.share.create`, `appointment.share.revoke`, `appointment.guest.join`, `appointment.guest.leave`, `appointment.guest.remove` · `group.leave`/`member.remove` เติม meta `shareLinksRevoked`

## 6. รหัส error (union เดียว — `src/lib/shared/errors.ts` ★)
| กลุ่ม | รหัส |
|---|---|
| ทั่วไป | `VALIDATION` `NOT_FOUND` `FORBIDDEN` `CONFLICT` `RATE_LIMITED` `FEATURE_DISABLED` `UNKNOWN` |
| auth | `AUTH_MAINTENANCE`(503 — pepper ใช้ไม่ได้, ADR 0002 §7.1) `AUTH_REQUIRED` `ACCOUNT_SUSPENDED` `PIN_CHANGE_REQUIRED` `INVALID_CREDENTIALS`(params: attemptsRemaining) `LOGIN_LOCKED`(retryAfterSec) `USERNAME_TAKEN` `USERNAME_FORMAT` `PIN_FORMAT` `PIN_MISMATCH` `PIN_TOO_WEAK` `CSRF_REJECTED` |
| กลุ่ม/คำเชิญ | `ADMIN_TRANSFER_REQUIRED` `INVITE_INVALID` `ALREADY_MEMBER`(ใช้เป็นผลสำเร็จแบบมีธง ไม่ใช่ error) `USER_NOT_FOUND`(ชวนตรง — ดู Q4) `LIMIT_REACHED`(เพดานจำนวน เช่น กลุ่ม/busy/routine) |
| เวลา | `INVALID_RANGE` `INVALID_DATE` `INVALID_LOCAL_TIME` `TIME_NOT_ON_STEP` `DATE_OUT_OF_RANGE` `RANGE_TOO_LARGE` `INVALID_TIMEZONE` `INVALID_WINDOW` |
| นัด | `INVALID_MAP_URL` `INVALID_COORDINATES` `APPOINTMENT_CANCELLED` `APPOINTMENT_PAST`(409) |
| แชร์นัด (R18) | `SHARE_LINK_INVALID`(404 · body เดียวกันทุกเหตุ: ไม่มี/ผิดรูป/ยกเลิก/ผู้สร้างออก/แขกที่ถูกนำออก) `SHARE_LINK_EXPIRED`(410 · ไม่บอกเหตุผล: นัดจบ/ยกเลิก/กลุ่มลบ) `SHARE_FULL`(409 · params `{max: 10}`) — ADR 0016 §5.4, §8.2 |
ทุกรหัสมีคีย์ `errors.<CODE>` ใน `messages/th.json` และ `en.json` (ADR 0008 เทสต์ข้อ 4)

## 7. ตัวแปร env (ตรงกับ `.env.example` ที่ v1.0.0 — ไม่มีค่าจริง · R16, R17 และ R18 ไม่มีตัวแปรใหม่ · รอบ WEB_PUSH เพิ่ม `VAPID_*` 3 ตัว)
แหล่งความจริง: `.env.example` (เจ้าของ OPS) + schema zod ใน `src/lib/shared/env.ts` · ขั้นตั้งค่าบน Vercel และวิธีสร้างความลับ: `docs/OPERATIONS.md` (ส่วน C, D, J) · ห้ามใส่ค่าจริงในไฟล์/แชท/PR (กฎ 7)

| ตัวแปร | ต้องมีเมื่อ | ใช้ทำอะไร |
|---|---|---|
| `TURSO_DATABASE_URL` | ทุกสภาพแวดล้อม | `libsql://…` · dev/test ใช้ `file:` |
| `TURSO_AUTH_TOKEN` | prod/preview | token ของ DB (ว่างได้เมื่อใช้ `file:`) |
| `PIN_PEPPER_CURRENT_VERSION` | ทุกสภาพแวดล้อม (ดีฟอลต์ 1) | เวอร์ชัน pepper ที่ใช้ hash ใหม่ (ADR 0002 §7.3) |
| `PIN_PEPPER_V1` (`PIN_PEPPER_V<n>`) | ทุกสภาพแวดล้อม | base64 ≥ 32 ไบต์ · ไม่มีค่าดีฟอลต์ — หาย/ว่าง/ผิดค่า → login ปิด (`AUTH_MAINTENANCE`) · Vercel Type Secret แยกค่า Production/Preview · หมุนโดยเพิ่ม `PIN_PEPPER_V2` |
| `APP_SECRET` | ทุกสภาพแวดล้อม | base64 ≥ 32 ไบต์ · HKDF แยก subkey: invite-code HMAC, rate-limit IP HMAC, LINE link-code HMAC, R18: token ลิงก์ชวน (`maewmeet/appointment-share-token/v1`) + hash ของ token (`maewmeet/appointment-share-hash/v1`) · หมุนค่า = โค้ดเชิญและลิงก์ชวนที่ค้างใช้ไม่ได้ |
| `CRON_SECRET` | ทุกสภาพแวดล้อม | ≥ 16 ตัวอักษร · Vercel ส่งเป็น `Authorization: Bearer` ให้ cron/schedule · ใส่ค่าเดียวกันใน GitHub Secrets (`CRON_SECRET` + `APP_ORIGIN`) ให้ workflow keepalive |
| `APP_ORIGIN` | prod (preview ใช้ `VERCEL_URL` ถ้าว่าง) | ตรวจ Origin (CSRF) · ลิงก์ในข้อความ LINE/.ics |
| `TRUST_PROXY_HEADERS` | ไม่บังคับ (Vercel ไม่ต้องตั้ง) | `1` = เชื่อ header IP จาก reverse proxy · ไม่ตั้งและไม่มี `VERCEL` = ทุกคำขอรวมถัง `unknown` เพดาน ×50 |
| `LOG_LEVEL` | ไม่บังคับ (ดีฟอลต์ `info`) | `debug\|info\|warn\|error` — ห้าม log PIN/hash/token/โค้ดเชิญ/โค้ดเชื่อม LINE ทุกระดับ |
| `SERVER_TIMING_ENABLED` | ไม่บังคับ | R7: `true\|false` · ว่าง = เปิดยกเว้น `VERCEL_ENV=production` · header มีแค่จำนวน query + เวลา |
| `LINE_MESSAGING_ACCESS_TOKEN` | Production เท่านั้น (R10) | Channel access token ของ LINE OA ใช้ Push/Reply · ว่าง = ช่องทาง LINE ปิดเงียบ กระดิ่งทำงานปกติ |
| `LINE_MESSAGING_CHANNEL_SECRET` | Production เท่านั้น (R10) | ตรวจ `X-Line-Signature` ของ `POST /api/line/webhook` |
| `VAPID_PUBLIC_KEY` | ไม่บังคับ (WEB_PUSH · ต้องครบทั้ง 3 ตัว `VAPID_*`) | base64url ของ public key P-256 แบบ uncompressed 65 ไบต์ · ไม่ลับ ส่งให้ client ผ่าน server component (ไม่ใช้ `NEXT_PUBLIC_`) · ต้องคู่กับ private key · ไม่มีทั้ง 3 = ช่องทาง Web Push ปิดเงียบ (ไม่เขียน outbox · การ์ดใน `/me` ไม่แสดง) · มีบางตัว/ผิดรูป/ไม่คู่กัน = แอปล้มตอนเริ่ม (ADR 0018 §8) |
| `VAPID_PRIVATE_KEY` | 〃 | base64url ของ private key P-256 32 ไบต์ · **ลับ** · Preview กับ Production ใช้คู่คีย์แยกกัน |
| `VAPID_SUBJECT` | 〃 | `https://…` (ไม่ใช่ localhost/loopback) หรือ `mailto:` — Apple ปฏิเสธรูปอื่น |

ไม่ใช้แล้ว (ลบจาก `.env.example`): `PLACE_SEARCH_ENABLED`, `NOMINATIM_BASE_URL`, `NOMINATIM_CONTACT`, `NEXT_PUBLIC_MAP_TILE_URL`, `NEXT_PUBLIC_MAP_ATTRIBUTION` (R13 เอาค้นหาสถานที่/แผนที่ออก) · ไม่ใช้ LINE Login (`LINE_LOGIN_*` ไม่มี — เชื่อมบัญชีด้วยโค้ดในแชท OA ตาม ADR 0011)
ตัวแปรที่ Vercel ใส่ให้เอง (ไม่อยู่ใน `.env.example`): `VERCEL`, `VERCEL_URL`, `VERCEL_ENV` · เทสต์ (Vitest) สร้าง `TURSO_DATABASE_URL=file:<tmp>` และความลับสุ่มต่อรอบเอง · แอป **ล้มตอนเริ่ม** ถ้าตัวแปร "ต้องมี" หายหรือสั้นเกิน (zod ใน `src/lib/shared/env.ts`) — ยกเว้น pepper ที่ล้มเป็น `AUTH_MAINTENANCE` แทน

## 8. งานตามเวลา (cron)
ที่มา: `vercel.json` (OPS) + `.github/workflows/keepalive.yml` (OPS) ที่ v1.0.0 (R16, R17 และ R18 ไม่เปลี่ยนตาราง cron — R16 keepalive แก้เฉพาะ comment เรื่อง repo public · R17 เพิ่มงานลบกลุ่มถาวรใน `/api/cron/daily` เดิม ข้อ 5 · R18 เพิ่มงานลบคำเชิญเก่า (D1) และลิงก์ชวนเก่า (§S7) ข้อ 6–7 ด้านล่าง · WEB_PUSH ไม่เพิ่ม schedule — เพิ่มงานใน `/api/cron/reminders` และ `/api/cron/daily` เดิม)

| ตัวเรียก | ตาราง | เรียก | หมายเหตุ |
|---|---|---|---|
| Vercel Cron Jobs (`crons`) | `0 19 * * *` (19:00 UTC ≈ 02:00 Asia/Bangkok, Hobby คลาดได้ในชั่วโมงนั้น) | `GET /api/cron/daily` | งานรายวันด้านล่าง · ทำงานเฉพาะ production deployment |
| Vercel Schedules (`schedules.reminders`) | `*/15 * * * *` timezone `Asia/Bangkok` | `GET /api/cron/reminders` | R10 เตือนก่อนนัด 1 วัน / 1 ชม. / ชวนตอบ RSVP แล้วส่งคิว LINE · WEB_PUSH: แล้วเก็บตกคิว `web_push` · Hobby มี jitter ในกรอบ 15 นาที · fallback ที่เตรียมไว้ (ยังไม่ใช้): cron-job.org เรียก endpoint เดิม (ADR 0011) |
| GitHub Actions `keepalive.yml` | `17 */12 * * *` + `workflow_dispatch` | `POST /api/cron/heartbeat` → `GET /api/health` | keep-alive ชั้นที่ 2 ของ Turso + สัญญาณเตือน: ล้ม (exit 1) ถ้า status ≠ 2xx หรือ heartbeat `vercel-cron` เก่ากว่า 48 ชม. → GitHub ส่งอีเมล |

ทุกตัวใช้ `Authorization: Bearer <CRON_SECRET>` (ตรวจแบบ constant-time ใน route wrapper) และทุกงาน idempotent — Vercel อาจยิงซ้ำหรือข้าม

**งานของ `/api/cron/daily`** (`src/lib/data/services/maintenance.ts` + `src/lib/data/repos/maintenance.ts`, รันเป็น batch เดียว):
0. (ก่อนทุกข้อ) **เขียน** `system_heartbeat('vercel-cron')` — keep-alive ชั้นที่ 1 (ADR 0001 §3.1)
1. ลบ `session` ที่หมดอายุ · `rate_limit_bucket` ที่ `window_start` เก่ากว่า 2 วัน · `login_throttle` ที่ไม่ล็อกและไม่ขยับ 30 วัน
2. เปลี่ยนสถานะ `pin_reset_request` (pending/approved) / `group_invite` ที่หมดอายุเป็น `expired` (สำรอง — กลไกหลักคือ lazy)
3. ลบ `notification` เก่ากว่า 90 วัน · `notification_outbox` สถานะ `sent`/`dead` เก่ากว่า 90 วัน (ไม่แตะ `pending` · **ทุกช่องทาง** LINE + `web_push` — งาน `oldLineOutbox` ชื่อเดิม) · WEB_PUSH: ลบ `push_subscription` ที่ `failure_count` ≥ 10 (`deadPushSubscriptions` · `PUSH_DISPATCH.deleteAfterFailures` · แถว outbox ของเครื่องนั้นหายตาม FK cascade · ADR 0018 §5) · `line_link_code` ที่หมดอายุหรือใช้แล้วเกิน 1 วัน
4. ลบ `busy_block` ที่จบเกิน 90 วัน แล้วลบ `busy_routine` ที่ `end_date` < วันนี้ − 93 วัน (90 + 3 · `busy_routine_skip` ตาม FK cascade) — ลำดับนี้ทำให้ไม่เหลือแถว busy กำพร้า (ADR 0012 §8)
5. **R17 — ลบกลุ่มถาวร** (`purgeExpiredGroups` · กำหนดเวลาใน `src/lib/data/group-retention.ts` — `GROUP_RETENTION_START_DATE` 2026-12-01, `GROUP_PURGE_BATCH` 25 · ลบแถวใน `src/lib/data/repos/group-purge.ts`, [ADR 0015](../adr/0015-data-retention-group-restore-purge.md) §4) หลัง batch ข้อ 1–4 (ในโค้ด `maintenance.ts` เรียกว่างานที่ 6) · กลุ่มที่ `max(deleted_at, 2026-12-01 00:00 Asia/Bangkok) + 30 วัน <= now` เก่าสุดก่อน ≤ 25 กลุ่ม/รอบ · **ธุรกรรมเขียนแยกต่อกลุ่ม**: ตรวจเงื่อนไขซ้ำ → ลบ `notification_outbox`/`notification` ที่ `params.groupId` ตรง → R18: `appointment_guest` → `appointment_share_link` (ของนัดในกลุ่ม · แขกก่อนเพราะ FK `link_id`) → `appointment_reminder` → `appointment_rsvp` → `appointment` → `group_invite` → `group_member` → `groups` → audit `group.purge` (actor ระบบ, meta = จำนวนแถวเท่านั้น · R18 เพิ่ม `guests`, `shareLinks`) · คง `audit_log` ไว้ · ผลอยู่ใน `purgedGroups: {groups, failed, remaining}` ของคำตอบ (`remaining` เป็น boolean = ยังมีกลุ่มถึงกำหนดค้าง) · กลุ่มที่ล้ม rollback ทั้งกลุ่มแล้วลองใหม่รอบหน้า · รันซ้ำได้ · แข่งกับการกู้คืน: ฝั่งที่เขียนก่อนชนะ
6. **R18 D1 — ลบคำเชิญเก่าถาวร** (`purgeOldInvites` ใน `maintenance.ts` · ลบแถวใน `src/lib/data/repos/invite-purge.ts`) หลังข้อ 5 · แถว `group_invite` ทุกสถานะที่ `expires_at <= cutoff` **และ** (`revoked_at IS NULL` หรือ `revoked_at <= cutoff`) = จบไปแล้วเกิน `INVITE_RETENTION_DAYS` 30 วัน (boss B1) · `cutoff = addDaysAt(now, −30, Asia/Bangkok)` จาก `src/lib/calendar` (กฎ 9) · คำเชิญ active ที่ยังไม่หมดอายุไม่มีทางเข้าเงื่อนไข · ชุดละ `INVITE_PURGE_BATCH` 200 แถว ≤ `INVITE_PURGE_MAX_BATCHES` 10 ชุด/รอบ แต่ละชุดเป็นธุรกรรมเขียนของตัวเอง (ชุดล้ม → log รหัส error แล้วหยุดรอบนี้ ไม่ทำให้ cron ล้ม) · **ก่อนลบในธุรกรรมเดียวกัน** ประทับ `inviterId`/`inviteeId` ลง `notification.params` ของ `group.invite.received`/`accepted`/`declined` ที่อ้างคำเชิญเหล่านั้น เพื่อให้ลบบัญชีภายหลังยังล้างชื่อในแจ้งเตือนได้ (R18_CONTRACT §7.1 · คีย์ภายใน ไม่ออกทาง API) · `audit_log` ที่อ้าง id คำเชิญคงไว้ (เป็นข้อความ ไม่มี FK) · ผล `purgedInvites` (จำนวน)
7. **R18 §S7 — ลบลิงก์ชวนเก่า** (`purgeOldShareLinks` · `purgeEndedShareLinksBatch` ใน `src/lib/data/repos/share-link.ts`) หลังข้อ 6 · ลิงก์ที่ "สิ้นสุด" (ยกเลิก / นัดยกเลิก / นัดจบ — เวลาที่เร็วที่สุด) เกิน `SHARE_LINK_RETENTION_DAYS` (= 30 วัน ค่าเดียวกับ D1) · ชุด/เพดานเดียวกับข้อ 6 · ตั้ง `appointment_guest.link_id = NULL` ของชุดนั้นก่อนลบ (ไม่พึ่ง FK SET NULL) · แถวแขกไม่ถูกลบ (อยู่ตามนัด) · ผล `purgedShareLinks` (จำนวน)
- คำตอบของ `/api/cron/daily` (`DailyMaintenanceResult`): `{heartbeat, cleaned, purgedGroups, purgedInvites, purgedShareLinks}` — ไม่มีข้อมูลคน
- ~~ลบ `place_search_cache` เก่ากว่า 30 วัน~~ — ลบพร้อมตารางใน migration 0006 (ADR 0013)
- ตรวจ fingerprint pepper (ADR 0002 §7.1–7.2) อยู่ที่ `GET /api/health` (`checks.pepper`, keepalive เรียกทุก 12 ชม.) และ fail closed ตอน login (`src/lib/auth/pepper.ts`) — ไม่ได้อยู่ใน cron รายวัน

**งานของ `/api/cron/reminders`** (`src/lib/data/services/reminders.ts`, ADR 0011): ต่อรอบตรวจนัด ≤ 500 · เขียนการเตือน ≤ 40 คู่ (นัด, ชนิด) · งบเวลา 20 วินาที · กันซ้ำด้วย PK ของ `appointment_reminder` ในธุรกรรมเดียวกับ `notify()` · จากนั้นส่ง `notification_outbox` ทาง LINE ≤ 40 แถว/รอบ (retry ≤ 5 ครั้ง backoff 2^attempts นาที) · **WEB_PUSH** ([ADR 0018](../adr/0018-web-push.md) §5): หลัง LINE ส่งแถว `web_push` ที่ค้าง (ที่ `after()` ไม่ได้ส่งหรือล้ม) ด้วย `dispatchWebPush` (`src/lib/integrations/push/dispatch.ts`) ≤ `PUSH_DISPATCH.perRun` 60 แถว/รอบ ภายใต้งบเวลาเดียวกันของรอบ — หมดเวลา/เหลือ = รอบถัดไป (`more: true`) · คำตอบ (`ReminderCronResult`) มีฟิลด์ `push: {enabled, sent, retried, dead, stale, gone, more}` (จำนวนล้วน ไม่มี endpoint/ข้อมูลคน) · ไม่มี env VAPID = `enabled: false` ไม่ส่ง
**เพดาน LINE** (`LINE_SEND_CAPS` ใน `src/lib/shared/limits.ts`, นับจากแถว `notification_outbox` ในคำสั่งจองแถวเดียวกัน ไม่มีตารางนับแยก): ต่อ (นัด, ชนิด, ผู้รับ) 2 · ต่อผู้รับ 6 ต่อ 24 ชม. · **รวมทั้ง OA 300 push ต่อเดือนปฏิทิน (Asia/Bangkok)** (R15b, v0.13.0) — เกิน = แถวนั้น `dead` รหัส `LINE_CAP`/`LINE_OA_CAP` ไม่ push · กระดิ่งในแอปไม่กระทบ · LINE ตอบ 429 monthly limit → `dead` ทั้งคิวจนสิ้นเดือน

**repo เป็น public แล้ว** — GitHub ปิด scheduled workflow อัตโนมัติเมื่อ repo สาธารณะไม่มี activity 60 วัน → keepalive หยุดเงียบ (ไม่มีอีเมล "workflow ล้ม") · วิธีกันและวิธีเปิดคืนอยู่ใน `docs/OPERATIONS.md` ส่วน E · แหล่ง: GitHub Docs "Disabling and enabling a workflow" — "In a public repository, scheduled workflows are automatically disabled when no repository activity has occurred in 60 days." (https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow, เข้าถึง 2026-11-18) · ชั้นที่ 1 (Vercel cron) ยังเขียน heartbeat ทุกวันจึงยัง keep-alive Turso ได้ แต่จะเสียสัญญาณเตือนเมื่อ Vercel cron หยุด · ไฟล์ workflow ยังต้อง push จากบัญชี boss และเปิดแจ้งเตือน Actions ทางอีเมล

## 9. คำถามถึง Lead / ประเด็นเปิด
| # | เรื่อง | ที่มา | ข้อเสนอของ Architect (ใช้เป็นค่าตั้งต้นจนกว่าจะตอบ) |
|---|---|---|---|
| Q1 | path ใหม่ที่ TEAM.md ไม่มีเจ้าของ: `src/lib/shared/**`, `drizzle.config.ts`, `vercel.json`, `.env.example`, `.nvmrc`, `src/app/api/health` | TEAM.md | `src/lib/shared/**` + `drizzle.config.ts` → Platform · `vercel.json`, `.env.example`, `.nvmrc`, `api/health` → OPS · Lead เพิ่มแถวใน TEAM.md |
| Q2 | super admin ลบสมาชิก "ทุกคน" (§3) รวม group admin ด้วยหรือไม่ — ถ้าลบได้ กลุ่มจะไม่มี admin | PRD §3 แถว "ลบสมาชิก" vs D8 | ปฏิเสธ 409 `ADMIN_TRANSFER_REQUIRED` จนกว่าจะโอน (SA โอนเองได้ — D8) |
| Q3 | §3 ให้ super admin "ดูปฏิทินกลุ่ม ✅ ทุกกลุ่ม" แต่ §5 (0006) บอก "เห็นได้เฉพาะคนที่อยู่กลุ่มเดียวกัน" | PRD §3 vs §5 | ยึด §3 (SA เห็นได้) แต่ `hide_detail` ยังมีผล + ลง audit log ทุกครั้งที่ SA นอกกลุ่มเปิดดู (ADR 0006) |
| Q4 | ชวนตรงด้วย username ที่ไม่มีจริง: บอกผู้ชวนว่า "ไม่พบ" (UX ดี แต่เปิดให้คนล็อกอินแล้วไล่เช็กชื่อ) หรือตอบกลาง ๆ | U5 vs U1 (กันไล่ชื่อ) | ตอบ `USER_NOT_FOUND` + จำกัด 30 ครั้ง/ชม./ผู้ใช้ (คนในระบบเป็นเพื่อนกันอยู่แล้ว) |
| Q5 | โค้ดเชิญใช้ได้หลายคนจนหมดอายุ หรือครั้งเดียว | D6 ไม่ระบุ | หลายคน (แชร์ในแชทกลุ่มได้) + นับ `uses_count` + เพิกถอนได้ |
| Q6 | busy "หลายวัน" แบบมีเวลา = ช่วงต่อเนื่องเดียว (เช่น ศ. 18:00 → อา. 12:00) หรือ "ทุกวันช่วงเวลาเดิม" | U7 | ช่วงต่อเนื่องเดียว (ตรง "ช่วงหลายวัน = 1 รายการ") — UX ต้องเขียนฟอร์มให้ชัด (ADR 0004 §2) |
| Q7 | busy มี `title` และ `note`: ตั้งใจให้ `note` แชร์ด้วยไหม | PRD §5 โมเดลร่าง | `title` แชร์ได้ (ถ้าไม่ซ่อน) · `note` เห็นเฉพาะเจ้าของ (ADR 0006) |
| Q8 | นัดที่สมาชิก RSVP "ไป" ควรนับเป็น busy ในการคำนวณวันว่างร่วมไหม | PRD ไม่ระบุ | ~~v1 ไม่นับ~~ → **R6D: นับ** (คำนวณสด ทุกกลุ่ม ไม่เปลี่ยน schema) — ดู [ADR 0009](../adr/0009-going-counts-as-busy.md) |
| Q9 | หน้าต่างวันว่างข้ามเที่ยงคืน (เช่น 18:00–02:00) | D9 | v1 ไม่รองรับ (validation ปฏิเสธ) |
| Q10 | (ปิดแล้วระหว่างเฟส 2) UI_DIRECTION ฉบับที่ UX แก้ใช้ `:root` + `[data-theme="dark"]` ตรงกับ D15 · เหลือแค่ให้ UX เพิ่มกรณี `data-theme="system"` ผ่าน `@media (prefers-color-scheme: dark)` ตาม ADR 0008 §4 | UI_DIRECTION vs ADR 0008 | UX ยืนยันใน tokens.css ตอน R0 |
| Q11 | คำขอ reset ที่ไม่มีใครตัดสิน ค้างได้นานแค่ไหน | U2 ไม่ระบุ | 7 วันแล้ว `expired` (ผู้ใช้ขอใหม่ได้) |
| Q12 | username อนุญาตเฉพาะ `a-z 0-9 . _` 3–20 ตัว (ไม่มีภาษาไทย) | D2 ไม่ระบุรูปแบบ | ตามข้อเสนอ — กันตัวอักษรหน้าเหมือน/ปัญหาตัวพิมพ์ · ชื่อที่แสดงใช้ไทยได้ |
| Q13 | path `scripts/pepper-fingerprint.ts`, `scripts/admin-reset-pin.ts`, `.github/workflows/keepalive.yml` | ADR 0002 §7.4, ADR 0001 §3.1 | เจ้าของ OPS (TEAM.md ให้ OPS เฉพาะ `.github/**` — `scripts/**` ยังมีแค่ `scripts/release*.ts` ของ Release) |

## 10. เปิดแบบแอปบนหน้าจอโฮม (R15 §1.3)
ข้อเสนอของ Architect (frontend implement · ux ทำ PNG · ops ดู headers) · ยืนยันบนเครื่องจริงที่ T3 (boss) · **implement แล้ว** (ตรวจ 2026-11-18): `src/app/manifest.ts` + `public/brand/app/` (`apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` — ชื่อไฟล์จริงต่างจากข้อเสนอด้านล่างเล็กน้อย) · ตารางคงไว้เป็นเหตุผลการออกแบบ

| เรื่อง | ข้อเสนอ | เหตุผล / แหล่ง |
|---|---|---|
| manifest | **`src/app/manifest.ts`** (file convention ของ Next, `MetadataRoute.Manifest`) — ไม่ใช้ `public/manifest.webmanifest` | Next สร้าง `<link rel="manifest">` ให้เอง · มี type ตรวจ · import `THEME_COLOR` จาก `src/styles/tokens.meta.ts` ได้ (สีไม่หลุดจาก tokens) · เป็น route handler ที่ cache เป็นค่าคงที่ถ้าไม่ใช้ request-time API [N2] → **ห้ามอ่าน cookie/locale ใน manifest** |
| เนื้อหา manifest | `name: "แมวเจอกัน"` · `short_name: "maewmeet"` (ux ยืนยันคำ) · `start_url: "/"` · `scope: "/"` · `display: "standalone"` · `theme_color`/`background_color` = `THEME_COLOR.light` · `lang: "th"` · icons 192, 512 (`purpose: "any"`) + 512 `purpose: "maskable"` | ตาม contract §1.3 · ตัวอย่างของ Next ใช้ `display: 'standalone'` + icons 192/512 [N2] |
| ไฟล์ไอคอน | PNG คงที่ใต้ `public/brand/app/` (เช่น `apple-touch-icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`) — ux ทำจาก `public/brand/cats` · ไม่ใช้ file convention `app/apple-icon.png`/`app/icon.png` เพราะ file-based metadata มีลำดับเหนือ `metadata` [N1] อาจทับ favicon SVG เดิม | ไฟล์ static ไม่ผ่านโค้ด · ระวังชื่อชน: `public/brand/cats/manifest.json` เดิมเป็นรายการภาพของ ux ไม่ใช่ web manifest |
| apple-touch-icon | `metadata.icons.apple: [{ url: "/brand/app/apple-touch-icon-180.png", sizes: "180x180", type: "image/png" }]` ใน `generateMetadata` ของ `src/app/layout.tsx` (คง `icon` SVG เดิม) | Next ออก `<link rel="apple-touch-icon" sizes="180x180">` [N1] · iOS เลือกไอคอนจาก `link rel=apple-touch-icon` ตามขนาดที่เหมาะกับเครื่อง [A1] |
| metadata iOS | `appleWebApp: { capable: true, title: t("name"), statusBarStyle: "default" }` | Next 16 ออก `<meta name="mobile-web-app-capable">` (ไม่ใช่ `apple-mobile-web-app-capable`) + `apple-mobile-web-app-title` + `apple-mobile-web-app-status-bar-style` [N1] · iOS/iPadOS 26 เปิดเว็บที่เพิ่มหน้าจอโฮมเป็นแอปโดยดีฟอลต์ และ manifest ยังให้ไอคอน/ค่าอื่น [A2] · `default` = แถบสถานะไม่ทับเนื้อหา (ง่ายกว่า `black-translucent` ที่ต้องเว้น safe area บนเอง) |
| iOS รุ่นเก่า (< 26) | ถ้า T3 บนเครื่องรุ่นเก่ายังเปิดเป็น Safari: เพิ่ม `other: { "apple-mobile-web-app-capable": "yes" }` | แท็กเดิมของ Apple [A1] · Next ไม่ออกแท็กนี้แล้ว [N1] — **ยังไม่ยืนยัน**ว่าจำเป็นบนรุ่นเก่า (ไม่ได้ทดสอบ) |
| safe area | `viewport.viewportFit: "cover"` มีแล้วใน layout · ux/frontend ใช้ `env(safe-area-inset-top/bottom)` ที่แถบบน/แถบล่าง/ปุ่มลอย | contract §1.3 |
| CSP / proxy | `manifest-src 'self'` มีแล้ว (`next.config.ts`) · `img-src 'self'` ครอบไอคอน · ไม่มี `middleware`/`proxy` ที่จะ redirect `/manifest.webmanifest` ไปหน้า login (ตรวจโค้ด 2026-11-15) → ops ไม่ต้องแก้ headers ถ้ายังเป็นแบบนี้ | อ่านโค้ด |
| ลิงก์ภายนอก / login | ลิงก์ Google Maps / LINE / Google Calendar คง `<a href target="_blank" rel="noopener">` เดิม · ไม่ใส่ service worker (ไม่มี offline) · cookie session เดิมใช้ได้ | **ยังไม่ยืนยัน**ว่า iOS เปิดลิงก์นอก scope ในโหมดแอปอย่างไร และต้อง login ใหม่ในแอปครั้งแรกหรือไม่ (เอกสาร WebKit ที่อ่านไม่ระบุ [A2]) → ทดสอบ T3 แล้วให้ secretary ใส่ quickstart ตามผลจริง |
| ⚠ metadata แบบ stream | `generateMetadata` ของ root layout อ่าน locale (cookie) → Next อาจ stream metadata ไปต่อท้าย `<body>` สำหรับ browser ที่ไม่ใช่ bot [N1] | **ยังไม่ยืนยัน**ว่ามีผลกับ Safari ตอน "เพิ่มไปยังหน้าจอโฮม" · frontend ตรวจ HTML จริง (`curl -A "<UA ของ iPhone Safari>"`) ว่า `rel="manifest"` / `apple-touch-icon` อยู่ตรงไหน · ถ้าอยู่ใน body และ T3 ไม่ได้ไอคอน → ทางสำรอง: ใส่ `<link>` ตรงใน `<head>` ของ root layout |

แหล่งอ้างอิง §10 (เข้าถึง 2026-11-15)
- [N1] Next.js — generateMetadata (`icons.apple`, `manifest`, `appleWebApp` → `<meta name="mobile-web-app-capable">`, file-based metadata มีลำดับเหนือ, streaming metadata ต่อท้าย `<body>`) · lastUpdated 2026-11-06 — https://nextjs.org/docs/app/api-reference/functions/generate-metadata
- [N2] Next.js — manifest file convention (`app/manifest.(json|webmanifest)` หรือ `app/manifest.ts`; "cached by default unless it uses a Request-time API") · lastUpdated 2026-03-03 — https://nextjs.org/docs/app/api-reference/file-conventions/metadata/manifest · PWA guide (lastUpdated 2026-07-30) — https://nextjs.org/docs/app/guides/progressive-web-apps
- [A1] Apple — Safari Web Content Guide: Configuring Web Applications (`apple-touch-icon` + sizes, `apple-mobile-web-app-capable`, status-bar-style · เอกสาร archive อัปเดต 2016-12-12 ใช้เป็นประวัติ) — https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariWebContent/ConfiguringWebApplications/ConfiguringWebApplications.html
- [A2] WebKit — WebKit Features in Safari 26.0 ("By default, every website added to the Home Screen opens as a web app"; manifest ยังใช้ไอคอน) — https://webkit.org/blog/17333/webkit-features-in-safari-26-0/

## 11. Rate limit ที่ wrapper + ข้อจำกัดที่รู้ (R16 · R18 · WEB_PUSH)
ที่มา: [R16_CONTRACT](../contracts/R16_CONTRACT.md) §1 (H1–H6), §5 (ผลตัดสิน boss 2026-11-18), §6 · อ่านโค้ด `feat/r16-cleanup` 2026-11-19 (`git diff 9db2c08..HEAD -- src`) · R18: [R18_CONTRACT](../contracts/R18_CONTRACT.md) §2 H1–H3, §S · อ่านโค้ด `feat/r18-v1` ที่ `091a2d4` (2026-11-22)

### 11.1 ถัง rate limit ใหม่ (`src/lib/shared/limits.ts` — เก็บใน `rate_limit_bucket` เหมือนถังอื่น นับรวมข้าม instance)
| prefix | เพดาน | นับที่ | นับ | ไม่นับ |
|---|---|---|---|---|
| `group:settings` (H1) | 30/10 นาที/ผู้ใช้ (ทุกกลุ่มรวม) | `updateGroupSettings` (`src/lib/data/services/groups.ts`) | `PATCH /api/groups/:gid` ทุกคำขอที่ผ่านด่านบัญชี รวมที่ด่านกลุ่มตอบ `NOT_FOUND`/`FORBIDDEN` (ตัดสินจากรหัสของ policy กลาง ไม่เทียบ role เอง) · ถังเต็ม → 429 แทน 404/403 | ด่านบัญชี (anonymous / suspended / must_change_pin) |
| `prefs:update` (H2) | 60/10 นาที/ผู้ใช้ | `takePrefsSlot` (`src/lib/data/services/prefs.ts`) หลังด่าน `prefs.cookie.set` ก่อนตั้งคุกกี้/เขียน `user.locale` | `POST /api/prefs` ของผู้ที่ล็อกอินอยู่ | ไม่ได้ล็อกอิน (หน้า login/signup/forgot — ไม่มีตัวตนให้ผูกถัง และไม่เขียน DB) |
| `api:read` (H3, boss B1) | 600/10 นาที/ผู้ใช้ รวมทุก route | wrapper `route()` ขั้น 3½ (`src/app/api/_lib/route.ts` + `src/lib/data/read-limit.ts`) | `GET` + `auth: 'actor'` + action ไม่ใช่ `null` และไม่สาธารณะ + actor เป็นผู้ใช้ (`readLimited()`) — รวม GET ที่ handler ตอบ error ด้วย | cron / health (auth ไม่ใช่ actor หรือ action `null`) · action สาธารณะ (เช่น สถานะ pin-reset) · anonymous · เมธอดอื่น (มีถังของตัวเองต่อ route) · webhook LINE (POST) · หน้า Server Component (ไม่ผ่าน wrapper) |

กลไก `api:read`:
- **R18 H1 (security-r16 Info 1) — จองให้เสร็จก่อน handler:** `takeReadSlot` (UPSERT มีเพดาน `reserveBucket` ใน `serialized`) ทำงาน**ก่อน**เรียก handler (`src/app/api/_lib/route.ts` ขั้น 3½) · เต็ม → 429 `RATE_LIMITED` + `Retry-After` โดย **handler ไม่รันและไม่มี query ของ handler** — ปิดช่องเดิม (R16) ที่ handler รันขนานแล้วผลข้างเคียงของ GET เช่น audit ตอน SA เปิดดูกลุ่ม (`GET /api/admin/groups/:gid`) เกิดทั้งที่ได้ 429 · ราคา: +1 round trip ต่อเนื่องต่อ GET ที่ล็อกอิน · **ห้ามกลับไปรันขนาน** (คอมเมนต์ในโค้ด) · เทสต์ `tests/platform/r18-read-limit-before-handler.test.ts` (ถังเต็ม = 429 และไม่มี query/audit ของ handler · ช่องสุดท้าย = 200 · 5 คำขอพร้อมกันเมื่อเหลือ 2 ช่อง)
- ทางลัดใน process: ผู้ใช้ที่เพิ่งถูกปฏิเสธ → จำ `userId → ปลายหน้าต่าง` (Map ≤ `READ_BLOCK_MEMO_MAX` = 1,000 คีย์ ทิ้งเก่าสุดเมื่อเต็ม) แล้วตอบ 429 ทันทีโดยไม่แตะ DB และไม่รัน handler จนหน้าต่างหมด · หาย/ล้นเพดาน = เสียแค่ทางลัด DB ยังเป็นตัวตัดสิน · ไม่ได้แชร์ข้าม instance (แต่ละ instance เรียนรู้เองจากการถูก DB ปฏิเสธครั้งแรก)
- ผลข้างเคียงต่อโหลด: GET ที่ล็อกอินทุกครั้งเขียน `rate_limit_bucket` 1 ครั้ง (ก่อน handler ตั้งแต่ R18) · cron daily ลบถังเก่ากว่า 2 วันเหมือนเดิม (ข้อ 8) · ผลวัด query ต่อหน้าหลังเปลี่ยน: `tests/perf/r7-baseline.test.ts` (platform ปรับใน `091a2d4`)

### 11.2 ธง `actorSystemAdmin` / `creatorSystemAdmin` (H4, H4b, H4c — security R15b Info 3)
- notification `group.invite.received` params เพิ่ม `actorSystemAdmin: boolean` (ADR 0007 §1) — ตั้ง `true` เมื่อผู้เชิญผ่านด่านสิทธิ์ในฐานะ super admin ที่ไม่ใช่สมาชิก (`actorRole === null`) แล้วเก็บ `inviterName ''` · แถวก่อน R16 ไม่มีคีย์ = ถือเป็น `false` (ไม่เขียนย้อนหลัง — R16 §6)
- `GET /api/me/invites` DTO มี `actorSystemAdmin` คำนวณ *ตอนอ่าน* จาก `user.is_admin` ของผู้สร้าง + `EXISTS group_member` ใน query เดียว (`listPendingDirectInvitesFor`) · serializer เลือกฟิลด์ทีละตัว ไม่ส่งธงภายในออก · ต่างจาก notification ที่เป็นค่า ณ เวลาเกิด — ถ้า SA เข้ากลุ่มทีหลัง รายการคำเชิญจะแสดงชื่อจริง แต่กระดิ่งยังเป็น "ผู้ดูแลระบบ"
- H4c: `GET /api/groups/:gid/invites` และคำตอบของ `POST /api/groups/:gid/invites/direct` ใช้ `InviteDto.creatorSystemAdmin` — กติกาเดียวกัน (super admin และไม่ใช่สมาชิก *ณ ตอนอ่าน* → `true` + `creatorName ''`) · รายการอ่าน `user.is_admin` + สมาชิกภาพใน query เดียว (`listActiveInvitesOfGroup` ใน `src/lib/data/repos/group-invite.ts`) · คำตอบตอนสร้างใช้ `group.actorRole !== null` หลังด่านสิทธิ์ · serializer `toInviteDto` ไม่ส่งธงภายในออก

### 11.3 ข้อจำกัดที่รู้ / ความเสี่ยงที่ยอมรับ
| เรื่อง | สภาพจริง | เหตุผลที่ไม่แก้ | อ้างอิง |
|---|---|---|---|
| redirect ระหว่าง stream ได้ HTTP 200 | root `src/app/loading.tsx` (และ `src/app/(app)/loading.tsx`) ทำให้ทุกหน้าเป็น streaming → `redirect()` ใน Server Component ส่งเป็น status 200 + meta refresh / คำสั่งใน RSC payload แทน 3xx · client ย้ายหน้าทันที และ redirect ถูกโยนก่อน render จึงไม่มีข้อมูลหลุด · เกิดกับทุกหน้า ไม่ใช่แค่หน้า auth | แก้ได้ด้วย `proxy.ts` (ขัด ADR 0001 §1) หรือเอา loading boundary ออก (หน้าช้าลง ขัด F2) | R16 §6 H5 (platform ตรวจด้วย curl บน `next start` 2026-11-18) |
| `Server-Timing` มีเฉพาะ API | header ออกจาก wrapper `route()` เท่านั้น (เปิด/ปิดด้วย `SERVER_TIMING_ENABLED`, ข้อ 7) · หน้า RSC ไม่มี | Next 16 `headers()` ใน Server Component อ่านอย่างเดียว และหน้า streaming ส่ง header ก่อน query จบ · วัดหน้าด้วย `tests/perf/r7-baseline.test.ts` แทน | R16 §6 H6 |
| CSP ยังมี `'unsafe-inline'` ใน `script-src` / `style-src` | `next.config.ts` `contentSecurityPolicy()` | boss B3 = (ก) ไม่ทำ nonce ยอมรับความเสี่ยง | [ADR 0014](../adr/0014-csp-unsafe-inline-accepted.md) · R16 §5 B3 |
| สถานะโหลด = แมว + page fade (Perf/UX) | `loading.tsx` และจุดโหลดใน client ใช้ `src/components/shell/Loader.tsx` — แมวท่า `sit` กลางพื้นที่ `role="status"` + ข้อความ sr-only (`states.loaderLabel`) ขนาด `page`/`inline`/`field` · โผล่หลัง CSS delay `--loader-delay` 200 ms (Server Component ใช้ได้ ไม่ต้องมี JS) · เมื่อโผล่แล้วค้างอย่างน้อย `--loader-hold` 200 ms ด้วย `useLoaderHold` (`src/components/shell/useLoaderHold.ts` · เฉพาะจุดที่ client คุม unmount เอง · token ใน `src/styles/tokens.css`) · reduced-motion = แมวนิ่ง · **ไม่มี** skeleton / ข้อความ "กำลังโหลด…" ที่มองเห็น / แถบ progress บนสุด · สลับหน้า: `.main` เล่น `mm-page-in` 220 ms (`--dur-slow` · CSS ล้วน ไม่บล็อกการนำทาง) + `html[data-nav-pending] .main { opacity: .55 }` ตั้งโดย `src/components/shell/NavPending.tsx` (`useLinkStatus` ใน `<Link>` ของ TabBar) · ไม่ใช้ React ViewTransition · ทั้งหมด client/CSS ไม่กระทบ status/stream | — (บันทึกไว้เพราะครอบทุกหน้า) · *ประวัติ:* R16 §1 U4 เคยใช้ `SkeletonHold.tsx` (skeleton ค้าง 250 ms ผ่าน `data-nav-loading`) และแถบ `NavProgress`/`nav-start`/`useMinSkeleton` — **ถูกลบในรอบ Perf/UX** แทนที่ด้วยแถวนี้ | R16 §1 U4 (เดิม) · `docs/contracts/PERF_UX_CONTRACT.md` · สเปก `docs/design/PERF_UX_LOADER.md` |

### 11.4 ถัง rate limit ของ R18 (H2, H3, §S — ทุกถังอยู่ใน `rate_limit_bucket` เดิม ไม่มี migration · ตาราง auth รวมอยู่ใน [ADR 0002 §3](../adr/0002-auth-pin.md))
| prefix | เพดาน | ที่ประกาศ | นับ |
|---|---|---|---|
| `redeem:all` (H3) | 300 / 15 นาที **ทั้งระบบ** (คีย์เดียว `REDEEM_GLOBAL_KEY` ไม่มีข้อมูลผู้ใช้/โค้ด) | `INVITE_RATE_LIMITS.redeemGlobal` (`src/lib/data/services/invites.ts`) | ใช้โค้ดเชิญผิดเท่านั้น (คืนช่องเมื่อสำเร็จ/เป็นสมาชิก/กลุ่มเต็ม) · จองหลังผ่านถัง `redeem:ip` + `redeem:u` แล้ว (ผู้ที่ติดลิมิตตัวเองไม่กินช่องรวม) · **ถังเต็ม → 429 ข้อความเดิมเฉพาะผู้เรียกที่ถัง IP หรือผู้ใช้ของตัวเองมีครั้งผิด/คำขอค้างในหน้าต่าง** · ผู้เรียกที่สะอาด (ถังทั้งสอง = 1 หลังจองครั้งนี้) ยังได้ตรวจโค้ดโดยไม่ถือช่องรวม (security-v1 Low 1, `bb7a282`) · เพดานการเดาตอนถังเต็ม = 300 + min(IP ใหม่, บัญชีใหม่) ต่อหน้าต่าง · ไม่มีข้อยกเว้นตามบทบาท · รายละเอียด [ADR 0002 §8](../adr/0002-auth-pin.md) |
| `share:create:u` | 30 / ชม. / ผู้ใช้ | `SHARE_RATE_LIMITS` (`src/lib/auth/throttle.ts`) | ทุกคำขอสร้างลิงก์หลังด่านสิทธิ์ (รวมได้ลิงก์เดิม) |
| `share:revoke:u` | 60 / 10 นาที / ผู้ใช้ | 〃 | ทุกคำขอยกเลิกลิงก์หลังด่านสิทธิ์ |
| `share:join:u` / `share:join:ip` | 10 / 15 นาที / ผู้ใช้ · 30 / 15 นาที / IP (HMAC) | 〃 | จองก่อนแตะ token · คืนช่องเมื่อสำเร็จ/เป็นสมาชิก/เป็นแขกอยู่แล้ว/เต็ม (นับเฉพาะ token ใช้ไม่ได้ แบบ redeem) |
| `share:guest:u` | 30 / ชม. / ผู้ใช้ | 〃 | เข้าเป็นแขกสำเร็จจริง + แขกออกเอง (ถังเดียว กันวนเข้า-ออก) |
| `share:view:ip` | 120 / 15 นาที / IP | 〃 | ทุกการเรนเดอร์หน้า `/i/[token]` (หน้า RSC จองเอง — ข้อยกเว้นของ "หน้า Server Component ไม่นับถัง" ในข้อ 11.3/security-r16 Info 3) · เกิน → หน้า "ลองใหม่ภายหลัง" ไม่มีข้อมูลนัด |
| `share:guest:remove:u` | 60 / 10 นาที / ผู้ใช้ | 〃 | สมาชิกนำแขกออก หลังด่านสิทธิ์ |
| (แขกตอบ RSVP) | `appt:rsvp` เดิม 120 / 10 นาที | `APPOINTMENT_WRITE_RATE_LIMITS.rsvp` | ถังเดียวกับสมาชิก |

### 11.5 ถัง rate limit ของ Web Push (รอบ WEB_PUSH · [ADR 0018](../adr/0018-web-push.md) §7 · อยู่ใน `rate_limit_bucket` เดิม)
| prefix | เพดาน | ที่ประกาศ | นับ |
|---|---|---|---|
| `push:write:u` | 20 / 10 นาที / ผู้ใช้ | `PUSH_RATE_LIMITS.write` (`src/lib/shared/limits.ts`) · จองใน `src/lib/data/services/push.ts` ผ่าน `takeSlots` | `PUT /api/me/push/subscription` + `DELETE /api/me/push/subscription/:id` + `PATCH /api/me/push` (ถังเดียว) |
| `push:test:u` | 3 / 10 นาที / ผู้ใช้ | `PUSH_RATE_LIMITS.test` | `POST /api/me/push/test` |

- **H2 — pre-check ก่อนคิว `serialized`:** อ่านถังแบบไม่เขียน (peek) ก่อนเข้าคิว ถ้าถังใดเต็มอยู่แล้ว → 429 ทันที · ถัง `share:*` ใช้ `precheckRates` (`src/lib/auth/throttle.ts`) ผ่าน `takeSlots` (`src/lib/data/rate-slots.ts`) · การใช้โค้ดเชิญ peek เองใน `redeemInviteCode` (`src/lib/data/services/invites.ts`): `redeem:ip`/`redeem:u` เต็ม → 429 · `redeem:all` เต็ม → 429 เฉพาะเมื่อถัง IP หรือผู้ใช้ของผู้เรียก > 0 · ไม่ได้แทนการจองจริง (ยังจองแบบอะตอมมิกใน `serialized` เหมือนเดิม — pre-check เป็นแค่ทางลัดราคาถูก การล็อกเดิมไม่เปลี่ยน) · เทสต์ `tests/auth/redeem-limits.test.ts`, `tests/auth/share-rate-limits.test.ts`
- ไม่มีถังรวมทั้งระบบสำหรับ `share:join` (ตั้งใจ): token 128 บิตเดาออนไลน์ไม่ได้ ต่างจากโค้ดเชิญ ~39.6 บิต (คอมเมนต์ใน `throttle.ts`)
