# PROGRESS — ความคืบหน้า maewmeet

> ผู้ดูแล: `secretary` (อัปเดตทุกครั้งที่จบขั้นตอนสำคัญ) · รายละเอียด: [CHANGELOG.md](../../CHANGELOG.md) · งานถัดไป: [GitHub Issue #67](https://github.com/ieatbaozi-stack/maewmeet/issues/67) · [docs/NEXT_PHASE.md](../NEXT_PHASE.md)
> อัปเดตล่าสุด: 2026-12-07 (เวลาไทย) · **รุ่นล่าสุดที่ออกแล้ว: v1.2.1** (ดูรายละเอียด tag/วันที่ใน `CHANGELOG.md`) · **โปรเจกต์ปิดรอบ R0–R18 · เข้าโหมดดูแล (maintenance mode)**

> **วิธีอ่านไฟล์นี้:** สถานะจริงอยู่ที่หัวข้อ **สถานะปัจจุบัน** และ **เหลือ** (ตรวจกับ git log, `gh`, CHANGELOG เมื่อ 2026-12-06) · ประวัติรอบเดิมทั้งหมดอยู่ใน [PROGRESS_ARCHIVE.md](PROGRESS_ARCHIVE.md) (คำต่อคำ)

## สถานะปัจจุบัน — 2026-12-07 (v1.2.1 ออกแล้ว · รอบ Perf/UX รอ qa/security ก่อนเปิด PR · issue #67)
- **รุ่นล่าสุดที่ออกแล้ว: v1.2.1** — PR #59 `fix/v1.2.1-cleanup` MERGED (`f22ade2`, merged 2026-11-29 UTC) → release commit `245e415` `chore(release): v1.2.1` → tag `v1.2.1` · CHANGELOG `[1.2.1] - 2026-11-30` · `package.json` = `1.2.1` (ตรวจด้วย git/gh แล้ว)
- **PR #60** Dependabot `cross-spawn` 7.0.6 → 7.1.2 (dev) MERGED `66cfc4c` (2026-12-01)
- **CI `main` run `46740891408`** (push `66cfc4c`) = **failure** จากเทสต์ไม่นิ่ง `tests/e2e/r6e-loading.spec.ts:155` (379 ms < 385 ms) ไม่เกี่ยวกับ dependency · ติดตามที่ [#64](https://github.com/ieatbaozi-stack/maewmeet/issues/64) · boss ตัดสินไม่รันซ้ำ (ประหยัดนาที) · **แก้แล้วใน PR #70 (ดูบรรทัดถัดไป)**
- **PR #68** `docs/next-perf-backlog` MERGED `ee6153f` (2026-12-06) · branch ลบแล้ว (local+origin)
- **repo เป็น Public แล้ว** (ตรวจ `gh repo view` 2026-12-06)
- **นโยบาย Dependabot (boss ตัดสิน 2026-12-06):** security updates อัตโนมัติ (เฉพาะ security · รวมกลุ่ม) + **auto-merge patch/minor** เมื่อ required checks ผ่านครบ · major main รวบทำตอนต้นรอบงาน · agent ไม่ merge PR ของตัวเอง · งานที่ boss สั่งยัง boss review + merge เอง (กฎข้อ 10 · `docs/OPERATIONS.md`)
- **PR #70** `fix/deps-ws-minimatch` MERGED `3ab17eb` (2026-12-06 00:40:57 UTC) — ปิด alert ws #9 + minimatch #7/#8 (`58a80ea`: ws 8.23.1 · override minimatch 11.0.10) และแก้เทสต์ไม่นิ่ง #64 (`c1c3635`) · main ปัจจุบัน = `3ab17eb`
- **สถานะ (ตรวจ `gh api` 2026-12-07):** `automated-security-fixes` = **`enabled: true`** (เปิดคืนแล้ว · main รายงานเปิดหลัง merge #70) · `allow_auto_merge` / `delete_branch_on_merge` ตรวจล่าสุด 2026-12-06 · Vercel deploy จาก commit ที่ bot merge **ยังไม่ได้ยืนยัน** (ต้องดูหลัง Dependabot PR แรกที่ merge จริง)
- **alert ค้าง: 0** (`gh api …/dependabot/alerts?state=open` ตรวจ 2026-12-07) · alert ที่ปิดแล้ว (fixed) 8 รายการ
- **#64 เทสต์ไม่นิ่ง** (`r6e-loading.spec.ts:155`) — issue **CLOSED** (ตรวจ `gh issue view 64` 2026-12-07) · ผล CI ของ `3ab17eb` ยังไม่ได้ตรวจในรอบนี้
- **PR #69** Dependabot `ws` 8.22.0 → 8.23.1 — CLOSED 2026-12-06 (ซ้ำกับ branch นี้) · branch ถูกลบแล้ว
- **รุ่นที่ยืนยันบน prod ล่าสุด: v1.2.0** — boss ยืนยัน `/api/health = 1.2.0` (2026-11-29) · **v1.2.1 ยังไม่ได้จดว่ายืนยันบน prod** · รุ่นก่อนหน้าที่ยืนยันแล้ว: v1.1.1 (2026-11-25)
- **รอบที่กำลังทำ: Perf/UX (ลื่นขึ้น/เร็วขึ้น)** — contract [PERF_UX_CONTRACT.md](../contracts/PERF_UX_CONTRACT.md) boss เห็นชอบ 2026-12-06 · branch `feat/perf-ux` จาก `main` `3ab17eb` · ยังไม่มี PR · ใบหลัก [GitHub Issue #67](https://github.com/ieatbaozi-stack/maewmeet/issues/67) (รายการย่อย #61–#66) · หน้าชี้ทาง [NEXT_PERF_BACKLOG.md](NEXT_PERF_BACKLOG.md) · รายละเอียดด้านล่าง
- **เลขรุ่นในเอกสาร:** `package.json` = `1.2.1` · CHANGELOG `[1.2.1] - 2026-11-30` · บรรทัดนี้ตรงกับ `package.json` (เอกสารอื่นที่ยังเขียนเลขรุ่นเก่า ยังไม่ได้ไล่ตรวจในรอบนี้)
- **ประวัติ:** สถานะก่อนหน้า (2026-11-29: รอบ v1.2.1 ผ่านผู้ตรวจอิสระ รอ merge) อยู่ใน [PROGRESS_ARCHIVE.md](PROGRESS_ARCHIVE.md)

## รอบ Perf/UX (`feat/perf-ux`) — ยังไม่ merge (ตรวจ 2026-12-07)
- **ทำแล้วบน branch** (24 commit เหนือ `main`: `git log --oneline main..feat/perf-ux`):
  - **หน้าโหลดเป็นแมว (L1–L5):** แมวกลางจอ/ขนาดเล็กแทน skeleton, ข้อความ "กำลังโหลด" และเส้น progress · ลบ `NavProgress` / `SkeletonHold` / `nav-start` / `useMinSkeleton` แล้ว (เทสต์ `tests/ui/r16-ui.test.ts` ยืนยันว่าไม่มีใน `src`)
  - **สลับหน้า:** ทดลอง `<ViewTransition>` (`f941d1e`) แล้วถอด (`a2b8042`) เพราะคลิก→เนื้อหาช้าลงราว +420 ms (ชุดแรก ~500–540 ms เทียบกับ ~85 ms ก่อนแก้) · แทนด้วย CSS fade + `NavPending` และไม่บล็อกการแสดงเนื้อหา
  - **ลด DB round-trip:** batch/`Promise.all` ที่ `a5cc266`, `c6dd8b2`, `6f0cb6a` · ตัวอย่าง `/` 9→6 query · `/calendar` 9→6 · `/groups/[gid]` 10→7 · `GET …/calendar` 7→5 · รายละเอียดตารางใน [perf-ux-baseline.md](../reports/perf-ux-baseline.md)
  - **แก้ React #419** (`d6f47f4`): หน้ากลุ่ม/นัดเรนเดอร์ not-found เองแทน `notFound()` ใต้ `loading.tsx`
  - **Web Push (research เท่านั้น):** [WEB_PUSH.md](../research/WEB_PUSH.md) + ร่าง [ADR 0018 (Proposed)](../research/ADR_0018_WEB_PUSH_PROPOSED.md) · ไม่มีโค้ด/migration/env · ข้อที่ boss ต้องตัดสิน D1–D7 อยู่ที่ ADR §11
- **ตัวเลขตรงๆ (เครื่อง boss · local production build · ไม่ใช่ prod/Turso):**
  - คลิก→เนื้อหาหน้าปลายทางขึ้น: ก่อน ~76–100 ms → หลัง ~64–81 ms (มัธยฐาน 2 รอบ) · ความต่างใกล้ค่าผันผวน ±10 ms จึงยังไม่ถือว่าเร็วขึ้นชัดเจน
  - ตัวโหลดค้างขั้นต่ำ 400 ms เท่าเดิมก่อนถอด skeleton (แมว 200 + 200) — การเปลี่ยนไม่ได้ทำให้เห็นเนื้อหาเร็วขึ้น
  - query/waves ลดตามตาราง · จุดที่ตั้งใจคงไว้ (ในธุรกรรม): `PUT …/rsvp`, `POST/DELETE /api/me/busy`
- **ยังไม่ได้วัด:** มือถือจริง · เครือข่ายจริง · Turso จริง · WebKit/Safari · cold load · viewport 375/768 · ธีมมืด/EN

## เหลือ (ตรวจ 2026-12-07)

### 1. ระดับเครื่อง boss (ไม่บล็อกรุ่น)
- **เครื่อง boss:** ติดตั้ง Node 24 (เครื่องเป็น v26 ทำให้ `tests/ops/health.test.ts` ล้ม) · ติดตั้ง Python (ใช้กับ `tests/calendar/free-time.test.ts` oracle.py) — ยังไม่ได้ยืนยันซ้ำในรอบนี้ ตามบันทึก 2026-11-29
- **ผลตรวจล่าสุดในเอกสาร:** รายละเอียดอยู่ใน PROGRESS_ARCHIVE.md · ผลบน CI ดูจาก CI

### 2. งานรอบ Perf/UX (ตามลำดับ)
1. **qa** ตรวจอิสระ: 375/390/768 × TH/EN × สว่าง/มืด · a11y · ทดลองว่าแมวไม่แวบเมื่อโหลดเร็ว · ไม่ถอยหลัง (ยังไม่ได้รัน)
2. **security** ตรวจอิสระ (ระดับ B): P1–P3 ลำดับตรวจสิทธิ์ · JSON ไม่รั่วเพิ่ม · logout ล้างจริง · CSP ไม่ผ่อน (ยังไม่ได้รัน)
3. **main** เปิด PR เข้า `main` พร้อม Handoff ของทุกบทบาท
4. **boss** merge แล้วทดสอบบน iPhone ที่ติดตั้งลงหน้าจอจริง · ถ้าความรู้สึกไม่ผ่าน main เปิดรอบแก้ต่อ
5. เลขรุ่นที่เสนอ **v1.3.0** — boss รัน `scripts/release.ts` เอง (ไม่บังคับ)
- **Web Push:** รอ boss ตัดสิน D1–D7 (ADR 0018 §11) ก่อนลงมือรอบถัดไป · มี migration + env ใหม่ → boss รัน migration บน preview ก่อน merge

### 3. เฝ้าดู (watch)
- **นโยบาย alert ใหม่ (Dependabot):** security updates อัตโนมัติ + auto-merge patch/minor · major main รวบไปทำตอนต้นรอบงานที่วางแผน ไม่เปิดรอบแยก และไม่ขอให้ boss ตรวจ PR ของ bot · alert ค้าง 0 (ดูสถานะปัจจุบัน) · ยังต้องยืนยัน Vercel deploy จาก commit ของ bot ในครั้งแรกที่เกิดจริง
- **หมายเหตุค้าง (ไม่ใช่งานรอบ Perf/UX):** `notFound()` ยังอยู่อีก 2 ที่ — `src/app/_lib/session.ts:59` และ `src/app/(app)/admin/groups/[gid]/page.tsx:20` (pattern เดียวกับ #419) · `docs/design/samples/*.html` ยังวาด skeleton (ของ ux) · CHANGELOG `[Unreleased]` ยังไม่มีบรรทัดของ fix #419 (`d6f47f4`) — แจ้ง ops/main
- **picomatch GHSA-fc5q-39xc-vjpf** — ยังไม่มีรุ่นแก้ (ตรวจซ้ำ 2026-11-20) คงยอมรับความเสี่ยงตาม OPERATIONS (dev/test/lint เท่านั้น) · ตรวจใหม่เมื่อมี Dependabot alert หรือรุ่นแก้

### 4. ตัดสินแล้ว — ไม่ทำ (ไม่ใช่งานค้าง)
- ข้อเสนอ PRD ที่ไม่มีคนขอ: deny list ผู้ถูกลบ · ผู้รับปิดรับคำเชิญตรง · ชื่อกลุ่มคล้ายกัน — ไม่ทำใน 1.0 (R18 §4 · B3)
- guard ตอบ 200 ก่อน redirect (R16 H5) · Server-Timing บนหน้า RSC (R16 H6) · DST day strip (ไม่จำเป็น ใช้ Asia/Bangkok อย่างเดียว)
- CSP แบบ nonce — ยอมรับความเสี่ยง (ADR 0014)
- security-r16 Info 2–4 · security-r17 Info 3–4 — ไม่แก้ บันทึกเหตุผลใน ADR 0015 / OPERATIONS
- security-r17 Info 1–2 — ไม่แก้โค้ด จดใน OPERATIONS §K
- security-v1 Info 5 (access log ของ Vercel มี path `/i/<token>`) — ยอมรับตาม ADR 0016 §3 (จดใน OPERATIONS)
- security-v1.2 L1 (EXDATE คอมมาว่าง วัดแล้ว 16 ms) และ L2 (JSON ≤ 768 KB ของผู้ใช้ active) — รายงานวัดแล้วไม่เสี่ยง ไม่แก้ (contract v1.2.1 §0)
- security-v1.2.1 🟢 L2 (เดือนอดีตไม่หักงบ evaluated dates) — **ตัดสินแล้ว — ไม่ทำ** (ข้อสังเกต ไม่ใช่ช่องโหว่): O(1) ต่อเดือน + งบ 2,000 ต่อ VEVENT + งบรวม 100k · ผลตรวจ security `docs/reports/security-v1.2.1.md` รอบ 3 (`da02b94`)
- `.gitattributes` ไม่เพิ่ม — เทสต์ทน CRLF แล้ว (W2) ไม่อยากให้ boss ต้อง renormalize ทั้ง repo
- แถวแจ้งเตือนเก่าที่แสดงชื่อ SA — ไม่มี backfill (ไม่มี migration)
- ลิงก์ในชื่อนัด/ชื่อกลุ่มบน LINE กดไม่ได้ — เป็นการตั้งใจตาม R15b (ยืนยันผลบนมือถือจริงแล้ว 2026-11-24)
- ตรวจ header `/i/<token>` ด้วย token จริงผ่าน `curl` บน production — boss ตัดสินใจข้าม (2026-11-24) เนื่องจากตรวจ token ปลอมบน prod ผ่านแล้วและทดสอบ Flow แชร์นัดรับแขกบน UI จริงผ่านแล้ว
