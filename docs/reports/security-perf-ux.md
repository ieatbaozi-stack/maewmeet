# Security review — รอบ Perf/UX (`feat/perf-ux`)

- ผู้ตรวจ: `security` (อิสระ · Claude Code subagent · Claude Opus 5.5 — คนละ agent กับผู้ทำ `platform` / `ux` / `test`)
- ขอบเขต: 2026-12-07 · branch `feat/perf-ux` · โค้ดที่ตรวจ = `d6f47f4` (HEAD ตอนจบ = `87d304d` · สอง commit หลัง `d6f47f4` แตะเฉพาะ `CHANGELOG.md`, `docs/team/HANDOFF.md`, `docs/team/PROGRESS.md`) · ช่วง `git diff main..HEAD -- src` · เทียบ [PERF_UX_CONTRACT](../contracts/PERF_UX_CONTRACT.md) §3 P1–P3, §6 แถว security, §7 + กฎเหล็ก `CLAUDE.md` ข้อ 6–7
- วิธี: อ่านโค้ดจริงทุกไฟล์ใน `src/lib/data/**`, `src/app/(app)/**/_lib/load.ts`, หน้าที่เปลี่ยน, `AccountActions.tsx`, `DeleteAccountSheet.tsx`, ส่วน shell ใหม่ (`Loader`, `NavPending`, `useLoaderHold`) · ตรวจ `drizzle-orm/libsql` (`LibSQLDatabase.batch` มีเฉพาะตัว db ไม่มีใน `LibSQLTransaction`) · ยืนยันที่มาของ golden ด้วย `git worktree` ของ `3f57ffc` (ก่อนแก้) ใน scratch นอก repo แล้วลบทิ้ง · ไม่แก้ `src/`/`tests/`/config
- ✅ = ยืนยันด้วยการรันจริง · 📖 = ยืนยันจากการอ่านโค้ด · ❓ = ยืนยันไม่ได้
- ระดับ: 🔴 ร้ายแรง (ต้องแก้) · 🟡 กลาง · 🟢 ต่ำ/ข้อสังเกต

## สรุป
| ระดับ | จำนวน |
|---|---|
| 🔴 | 0 |
| 🟡 | 0 |
| 🟢 | 3 (ข้อสังเกต ไม่บล็อก) |

**Verdict: ผ่านแบบมีข้อสังเกต (PASS with observations)** — ไม่มีจุดใดอ่านข้อมูลกลุ่มก่อน authorize · ผลที่เดา/อ่านล่วงหน้าแล้วทิ้งไม่ถึงผู้ใช้และไม่มีผลข้างเคียง (audit) · `readBatch` ไม่ผสมคิวรีตรวจสิทธิ์ ใน tx รันทีละคำสั่ง · JSON เท่าเดิมทุกไบต์ (golden ✅ ผ่านทั้งบนโค้ดก่อนแก้และหลังแก้) · not-found ไม่เป็น oracle · ไม่มีการเปลี่ยน CSP/headers · ไม่มีความลับใน diff

---

## ผลตรวจตามจุด

### 1. `openCalendarPage` / `openAvailabilityPage` (`src/lib/data/services/calendar-page.ts`) — 📖 ผ่าน
- `authorize(actor, 'group.list.mine')` ก่อนแตะ DB (`:518`, `:525`) · การเปิดที่เดา = `openGroupCalendar`/`openGroupAvailability` ตัวเดิม (`calendar.ts:86-92`, `availability.ts:107-113`) ซึ่งทำแค่ `loadGroupCtx` (กลุ่ม+role 1 คิวรี) → `authorize` → คืน handle · **ไม่อ่านสมาชิก/busy และไม่ audit** ตอนเปิด (อ่านใน `load()` หลังเลือกเท่านั้น)
- ผลที่เดาถูกใช้เฉพาะเมื่อ `choice.gid === guess` (`:511`) และ `choice` มาจาก `chooseCalendarGroup` ซึ่งเลือกได้เฉพาะ id ใน `listMyGroups` (`current-group-cookie.ts:58-68`) → กลุ่มที่ไม่ใช่ของฉันไม่มีทางถูกใช้ · เดาผิด = promise ถูกทิ้ง (ห่อด้วย `settle` จึงไม่มี unhandled rejection แม้ `listMyGroups` โยน)
- super admin + `?g=<กลุ่มที่ไม่ได้เป็นสมาชิก>`: เปิดสำเร็จแต่ทิ้ง · ไม่มี audit/ไม่มีข้อมูลออก — เท่าเดิม
- oracle: กลุ่มไม่มี vs ไม่ใช่สมาชิก ต่างก็ 1 คิวรีแล้ว NOT_FOUND (ทิ้งทั้งคู่) · คิวรีที่เดารันขนานกับ `listMyGroups` เวลาตอบจึงไม่ต่างตามการมีอยู่ของกลุ่ม · ผู้ใช้ยิง `GET /api/groups/:gid/calendar` ได้อยู่แล้ว ไม่เปิดช่องใหม่
- `?v=mine` เริ่ม `listMyBusy`/`listMyAppointments` ก่อน (`calendar/_lib/load.ts`) — ทั้งสองผูกกับตัวเอง ตรวจสิทธิ์ของตัวเอง · `allSettled` ไม่โยน

### 2. `readBatch` (`src/lib/data/batch.ts`) — 📖✅ ผ่าน
- ผู้เรียกทั้งหมด (`toListDtos`, `loadMembersAndBusy`, `listMyNotifications`) อยู่หลัง `authorize`/ด่านกลุ่ม หรือผูก `user_id` ของผู้เรียก · ไม่มีคิวรีตรวจสิทธิ์อยู่ใน batch
- ลำดับ: Drizzle `LibSQLSession.batch` คืน `batchResults.map((r, i) => preparedQueries[i].mapResult(...))` → ลำดับตรงคำขอ · libSQL batch เป็นธุรกรรมเดียว → error ใด ๆ ทำให้ทั้ง batch reject (ไม่มีผลบางส่วน)
- tx: `LibSQLTransaction` ไม่มี `.batch` → `hasBatch` false → `for … await` ทีละคำสั่งในธุรกรรมเดิม (ไม่หลุดไป connection อื่น) — ✅ `tests/platform/perf-ux-batch.test.ts` "ใน tx รันในธุรกรรมเดิม" ผ่าน

### 3. `getGroupPage` + repo builders — 📖✅ ผ่าน
- `groups.ts:157-166`: `loadGroupCtx` → `authorize('group.view')` ก่อน · การเริ่มรายการนัดล่วงหน้าเกิดเฉพาะเมื่อ `can('appointment.view')` ผ่าน **และไม่ต้อง audit** (SA นอกกลุ่มใช้ลำดับเดิม → ไม่มี audit เกินในกลุ่มคนเดียว) · `beginGroupAppointmentsIn` ยัง `authorize` เองก่อนอ่าน
- กลุ่มคนเดียว: แถวที่อ่านมาถูกทิ้ง (`finish()` ไม่ถูกเรียก · ไม่ส่งออก ไม่ log) · error → `upcoming: null` เหมือนเดิม
- builders (`membersQuery`, `sharedBusyInGroupQuery`, `guestGoingBusyInGroupQuery`, `groupNamesAndMemberCountsQuery`, `currentMemberNamesQuery`, `currentRsvpsQuery`, `visibleNotificationsQuery`, `unreadVisibleCountQuery`) = คิวรีเดิมแยกส่วนแปลงผลออก · WHERE/คอลัมน์ไม่เปลี่ยน (busy ยังไม่ SELECT note · title ซ่อนตัดใน SQL เหมือนเดิม)
- golden: ✅ `tests/platform/perf-ux-golden.test.ts` ผ่านบน HEAD **และ** ผ่านบนโค้ด `3f57ffc` (ก่อนแก้ — ใช้ fixture ตัวเดียวกัน) → fixture คือผลของโค้ดเดิมจริง ไม่ได้บันทึกจากโค้ดใหม่ · ครอบ SA นอกกลุ่ม/คนนอก/กลุ่มคนเดียว/audit SA
- `countMyUnreadNotifications` ใหม่: `authorize('notification.list.own', ownerRes(actor))` ก่อนอ่าน · ผูก user_id ตัวเอง

### 4. not-found แบบไม่โยน (`d6f47f4`) — 📖 ผ่าน
- ทุกกรณี (id ไม่ใช่ uuid / กลุ่มหรือนัดไม่มี / ไม่ใช่สมาชิก / ลบแล้ว) → loader คืน `null` → หน้าเรนเดอร์ `<NotFound />` (`src/app/not-found.tsx` — ข้อความกลาง ไม่มีข้อมูลกลุ่ม) หรือ `<AppointmentGone />` (= `appointments/[id]/not-found.tsx` ตัวเดิมที่ `notFound()` เคยใช้) · เนื้อหาเหมือนกันทุกกรณี
- `generateMetadata` คืน `{}` เมื่อได้ `null` → title ปริยาย ไม่เผยชื่อกลุ่ม/นัด · ข้อมูลกลุ่มไม่ถูกเรนเดอร์ก่อนเช็ก null (เช่น `RememberGroup` อยู่หลัง early return)
- HTTP status: หน้าทั้งหมดอยู่ใต้ `src/app/(app)/loading.tsx` (streaming) → เดิมก็ 200 · ไม่มีช่องต่างตาม status
- สิทธิ์ยังตัดสินที่ service (`getGroup`/`getGroupPage`/`listInvites`/`getAppointmentForViewer`) · FORBIDDEN/อื่น ๆ ยังโยนไป error boundary เหมือนเดิม (`orNull` จับเฉพาะ NOT_FOUND)
- `/me`: `PendingResetsBadge` อยู่ใน `user.isAdmin ? …` และ `listPinResets` ตรวจสิทธิ์ที่ service

### 5. logout / ลบบัญชี — 📖 ผ่าน (มีข้อสังเกต L2)
- `AccountActions.tsx` / `DeleteAccountSheet.tsx`: `window.location.replace("/login")` = นำทางเต็มหน้า → JS heap, React state, router cache ของคนเดิมถูกทิ้ง · ดีกว่า `router.replace + refresh` เดิม
- e2e `tests/e2e/perf-ux-nav.spec.ts` P3 ครอบ logout/logout-all + Back + `/api/groups` = 401 — ❓ ไม่ได้รัน e2e ในเครื่องนี้ (ดูผล CI)

### 6. CSP / headers / inline script / ความลับ — 📖 ผ่าน
- `git diff main..HEAD` ไม่แตะ `next.config.ts` / proxy · ไม่มี `dangerouslySetInnerHTML`, `<script>`, `console.*` ใหม่ใน `src` · แมวโหลดเป็น SVG + CSS (ไม่มี asset ภายนอก) · `NavPending` แค่ตั้ง attribute บน `<html>`
- คำว่า `VAPID_PRIVATE_KEY` ใน diff เป็นชื่อ env ในเอกสาร research (ไม่มีค่า)

### 7. Web Push research (`docs/research/WEB_PUSH.md`, `ADR_0018_WEB_PUSH_PROPOSED.md`) — 📖 ครบดี (เสนอแนะเท่านั้น)
ครอบแล้ว: หน้าจอล็อก + ตัวเลือก D2 · payload เข้ารหัส/ห้ามข้อมูลใน `Topic` · VAPID private ใน env + ผลของการหมุนคีย์ · subscription ผูก `session_id ON DELETE CASCADE` (logout/logout-all/เปลี่ยน PIN/ลบบัญชี/หมดอายุ) · `unsubscribe()` ฝั่ง client ตอน logout · endpoint unique (สลับบัญชีไม่ส่งให้สองคน) · SSRF allowlist · ไม่ log endpoint/keys/JWT · 404/410 ลบ · SW ไม่มี fetch handler/ไม่ cache · `notificationclick` เฉพาะ path ภายใน · rate limit · เพดานเครื่อง
ข้อเสนอเพิ่ม (ให้ main พิจารณาตอนทำจริง):
- **ค่าปริยาย D2:** ADR เสนอค่าปริยาย = แสดงเต็ม · เสนอพิจารณาค่าปริยายแบบ privacy-by-default (ซ่อนชื่อคน หรือ "ข." แบบ LINE) เพราะชื่อนัด/กลุ่มเป็นข้อความอิสระ — boss ตัดสิน
- **logout บนเครื่องที่ใช้ร่วมกัน:** นอกจาก `unsubscribe()` ให้ปิดแจ้งเตือนที่ค้างในถาด (`registration.getNotifications()` → `close()`) ก่อน `location.replace` — ไม่งั้นข้อความของบัญชีเดิมยังค้างบนหน้าจอล็อก
- **ถูกนำออกจากกลุ่ม/นัดถูกยกเลิก:** ตัวส่ง push ควรตรวจสิทธิ์ผู้รับ ณ ตอนส่งจาก outbox (ไม่ใช่ตอนเข้าคิว) เหมือนกติกาการมองเห็นของกระดิ่ง
- `/privacy` TH/EN ต้องอัปเดตก่อนเปิดใช้ (มีในรายการแล้ว — ย้ำว่าเป็นเงื่อนไขก่อน merge)

---

## ข้อพบ (ข้อสังเกต ไม่บล็อก)

### 🟢 L1 — หน้า not-found ที่เรนเดอร์เองไม่มี `<meta name="robots" content="noindex">`
- ที่: `src/app/(app)/groups/[gid]/page.tsx`, `groups/[gid]/settings/page.tsx`, `groups/[gid]/appointments/page.tsx`, `appointments/[id]/page.tsx` (early return `<NotFound />`/`<AppointmentGone />`)
- `notFound()` ของ Next ใส่ noindex ให้เอง · การเรนเดอร์ component ตรง ๆ ไม่ใส่ · ผลกระทบต่ำมาก (หน้าทั้งหมดต้องล็อกอิน คนนอก redirect ไป /login ก่อน และเนื้อหาไม่มีข้อมูลกลุ่ม) · ถ้าต้องการให้เท่าเดิม: `generateMetadata` คืน `{ robots: { index: false } }` เมื่อ loader ได้ `null`

### 🟢 L2 — ❓ bfcache หลัง logout ยืนยันด้วย e2e ไม่ได้
- e2e P3 รันบน Playwright Chromium ซึ่งปิด back/forward cache ตอนรันอัตโนมัติ → การกด Back ในเบราว์เซอร์จริง (Safari/iOS PWA) ไม่ได้ถูกพิสูจน์โดยเทสต์นี้
- ความเสี่ยงต่ำ: หน้าแบบ dynamic ของ Next ส่ง `Cache-Control: no-store` (Chrome ไม่เก็บ bfcache หรือ evict เมื่อคุกกี้เปลี่ยน) และ `location.replace` แทนที่ entry ของหน้าเดิม · ถ้าต้องการปิดช่องให้สนิท: listener `pageshow` (`event.persisted`) → `location.reload()` ในเลย์เอาต์ (app) · แนะนำให้ boss/qa ลองบน iPhone จริง (มีในเกณฑ์ §7 อยู่แล้ว)

### 🟢 L3 — คอมเมนต์ค้างว่ายัง `notFound()`
- `src/app/(app)/groups/_lib/load.ts:2`, `src/app/(app)/appointments/_lib/load.ts:2` และ `:41` ยังเขียนว่า "→ notFound()" ทั้งที่คืน `null` แล้ว · เอกสารในโค้ดเท่านั้น ไม่กระทบพฤติกรรม

---

## คำสั่งที่รัน + ผลจริง
```
$ npx vitest run tests/platform tests/rbac tests/auth tests/ui/streamed-not-found.test.ts tests/security tests/calendar tests/availability tests/notifications tests/groups --reporter=agent
 Test Files  2 failed | 114 passed (116)
      Tests  2 failed | 5146 passed | 1 skipped (5149)
   Duration  323.65s
 FAIL tests/availability/availability-perf.test.ts > 50 คน × 62 วัน … < 200 ms   (expected 709.79 to be less than 200)
 FAIL tests/calendar/free-time.test.ts > oracle.py …   ("Python was not found" — เครื่องนี้ไม่มี python3)

$ npx vitest run tests/availability/availability-perf.test.ts --reporter=agent    # รันเดี่ยว
 Test Files  1 passed (1) · Tests 1 passed (1) · Duration 1.19s
```
- ล้มสองข้อเป็นเรื่องเครื่อง: perf ล้มเพราะรันพร้อม 116 ไฟล์ (เดี่ยวผ่าน) · oracle.py ต้องมี Python — ไม่เกี่ยวกับโค้ดรอบนี้ · ชุดอื่นใน `tests/platform` / `tests/rbac` / `tests/auth` / `tests/security` / `tests/groups` / `tests/notifications` ผ่านหมด
- มีข้อความ `[vitest-pool]: Timeout terminating forks worker` หลายไฟล์ (เช่น `tests/platform/cron.test.ts`, `tests/auth/pepper-rotation.test.ts`) — ปัญหา Windows เดิม เทสต์ในไฟล์นั้นผ่าน
```
# golden ก่อนแก้ (worktree ของ 3f57ffc ใน scratch + คัดลอก test/fixture จาก HEAD)
$ npx vitest run tests/platform/perf-ux-golden.test.ts --reporter=agent
 Test Files  1 passed (1) · Tests 1 passed (1)
```

## ตรวจไม่ได้
- e2e (`tests/e2e/perf-ux-nav.spec.ts` P3/F1, `r6e-loading.spec.ts`) ไม่ได้รันในเครื่อง Windows นี้ → ดูผล CI
- bfcache บน Safari/iOS PWA จริง (L2)

---

## ภาคผนวก — ตรวจซ้ำ commit `002d0bb` (frontend · แก้ L1–L3)
ตรวจเฉพาะ `git show 002d0bb` (10 ไฟล์ · `src/` 8 + `tests/ui/` 2)

- **🟢 L1: ปิดแล้ว** (📖✅) — `groups/[gid]/page.tsx` และ `appointments/[id]/page.tsx`: เมื่อ loader ได้ `null` คืน `{ robots: { index: false, follow: false } }` อย่างเดียว ไม่มี title/ชื่อกลุ่ม/ชื่อนัด · `groups/[gid]/settings` และ `groups/[gid]/appointments`: metadata ใส่ noindex ทุกกรณี และใช้แค่ข้อความแปลคงที่ ไม่โหลดข้อมูลกลุ่ม · ทาง `catch` (error อื่น) ยังคืน `{}` = ไปที่ error boundary เหมือนเดิม ไม่ใช่หน้า not-found · ไม่มีข้อมูลใหม่ใน metadata
- **🟢 L2: ปิดในโค้ด** (📖✅) — `src/components/shell/BfcacheGuard.tsx` (client component ใน `(app)/layout.tsx`): `pageshow` + `event.persisted === true` → `location.reload()` · ไม่มี input จากผู้ใช้/URL ทำให้ใช้ในทางผิดไม่ได้ · **ไม่วนซ้ำ**: หลัง reload หน้าโหลดใหม่จากเครือข่าย จึงได้ `persisted = false` · listener ถอดออกตอน unmount · ไม่เป็น inline script (อยู่ใน bundle `'self'`) · ไม่แตะ CSP/`next.config.ts` · ❓ ยังต้องลองบน iPhone/Safari จริงตามเกณฑ์ §7 (Playwright ปิด bfcache)
- **🟢 L3: ปิดแล้ว** (📖) — คอมเมนต์ใน `groups/_lib/load.ts:2`, `appointments/_lib/load.ts:2` และ `:41` ตรงกับพฤติกรรม (คืน null)
- ไม่มี `<script>`/`dangerouslySetInnerHTML`/การเปลี่ยน CSP ใน diff

```
$ npx vitest run tests/ui/bfcache-guard.test.ts tests/ui/streamed-not-found.test.ts --reporter=agent
 Test Files  2 passed (2) · Tests 14 passed (14)
```

**Verdict หลัง `002d0bb`: ผ่าน (PASS)** — 🔴 0 · 🟡 0 · 🟢 เปิดอยู่ 0 (L2 รอแค่ยืนยันบนเครื่องจริง ไม่บล็อก)
