# PROGRESS — ความคืบหน้า maewmeet

> ผู้ดูแล: `secretary` (อัปเดตทุกครั้งที่จบขั้นตอนสำคัญ) · รายละเอียด: [CHANGELOG.md](../../CHANGELOG.md) · งานถัดไป: [GitHub Issue #67](https://github.com/ieatbaozi-stack/maewmeet/issues/67) · [docs/NEXT_PHASE.md](../NEXT_PHASE.md)
> อัปเดตล่าสุด: 2026-12-06 (เวลาไทย) · **รุ่นล่าสุดที่ออกแล้ว: v1.2.1** (ดูรายละเอียด tag/วันที่ใน `CHANGELOG.md`) · **โปรเจกต์ปิดรอบ R0–R18 · เข้าโหมดดูแล (maintenance mode)**

> **วิธีอ่านไฟล์นี้:** สถานะจริงอยู่ที่หัวข้อ **สถานะปัจจุบัน** และ **เหลือ** (ตรวจกับ git log, `gh`, CHANGELOG เมื่อ 2026-12-06) · ประวัติรอบเดิมทั้งหมดอยู่ใน [PROGRESS_ARCHIVE.md](PROGRESS_ARCHIVE.md) (คำต่อคำ)

## สถานะปัจจุบัน — 2026-12-06 (v1.2.1 ออกแล้ว · maintenance mode · งานถัดไปอยู่ที่ issue #67)
- **รุ่นล่าสุดที่ออกแล้ว: v1.2.1** — PR #59 `fix/v1.2.1-cleanup` MERGED (`f22ade2`, merged 2026-11-29 UTC) → release commit `245e415` `chore(release): v1.2.1` → tag `v1.2.1` · CHANGELOG `[1.2.1] - 2026-11-30` · `package.json` = `1.2.1` (ตรวจด้วย git/gh แล้ว)
- **PR #60** Dependabot `cross-spawn` 7.0.6 → 7.1.2 (dev) MERGED `66cfc4c` (2026-12-01)
- **CI `main` run `46740891408`** (push `66cfc4c`) = **failure** จากเทสต์ไม่นิ่ง `tests/e2e/r6e-loading.spec.ts:155` (379 ms < 385 ms) ไม่เกี่ยวกับ dependency · ติดตามที่ [#64](https://github.com/ieatbaozi-stack/maewmeet/issues/64) · boss ตัดสินไม่รันซ้ำ (ประหยัดนาที)
- **PR #68** `docs/next-perf-backlog` MERGED `ee6153f` (2026-12-06) · branch ลบแล้ว (local+origin)
- **repo เป็น Public แล้ว** (ตรวจ `gh repo view` 2026-12-06)
- **นโยบาย Dependabot (boss ตัดสิน 2026-12-06):** security updates อัตโนมัติ (เฉพาะ security · รวมกลุ่ม) + **auto-merge patch/minor** เมื่อ required checks ผ่านครบ · major main รวบทำตอนต้นรอบงาน · agent ไม่ merge PR ของตัวเอง · งานที่ boss สั่งยัง boss review + merge เอง (กฎข้อ 10 · `docs/OPERATIONS.md`)
- **สถานะ ณ 2026-12-06 (ตรวจ `gh api`):** repo **Public** · `allow_auto_merge = true` · `delete_branch_on_merge = true` · `automated-security-fixes` ยัง `enabled: false` → **จะเปิดคืนหลัง boss merge PR ของ branch นี้** (contract §4 S2) · Vercel deploy จาก commit ของ bot ยังไม่ได้ยืนยัน (ต้องดูหลัง merge ครั้งแรก)
- **alert ค้าง 3 รายการ** (`gh api …/dependabot/alerts?state=open`): ws #9 (high) · minimatch #7 (high) · minimatch #8 (medium) — แก้ใน branch `fix/deps-ws-minimatch` (`58a80ea`: ws 8.23.1 · override minimatch 11.0.10) รอ boss merge
- **#64 เทสต์ไม่นิ่ง** (`r6e-loading.spec.ts:155`) — แก้ใน branch `fix/deps-ws-minimatch` (`c1c3635`) · issue #64 ยัง OPEN ณ 2026-12-06 จนกว่าจะ merge
- **PR #69** Dependabot `ws` 8.22.0 → 8.23.1 — CLOSED 2026-12-06 (ซ้ำกับ branch นี้) · branch ถูกลบแล้ว
- **รุ่นที่ยืนยันบน prod ล่าสุด: v1.2.0** — boss ยืนยัน `/api/health = 1.2.0` (2026-11-29) · **v1.2.1 ยังไม่ได้จดว่ายืนยันบน prod** · รุ่นก่อนหน้าที่ยืนยันแล้ว: v1.1.1 (2026-11-25)
- **งานถัดไป (ยังไม่เริ่ม · ยังไม่มี contract):** ลื่นขึ้น/เร็วขึ้น → ใบหลัก [GitHub Issue #67](https://github.com/ieatbaozi-stack/maewmeet/issues/67) (รายการย่อย #61–#66) · หน้าชี้ทาง [NEXT_PERF_BACKLOG.md](NEXT_PERF_BACKLOG.md)
- **เลขรุ่นในเอกสาร:** `package.json` = `1.2.1` · CHANGELOG `[1.2.1] - 2026-11-30` · บรรทัดนี้ตรงกับ `package.json` (เอกสารอื่นที่ยังเขียนเลขรุ่นเก่า ยังไม่ได้ไล่ตรวจในรอบนี้)
- **ประวัติ:** สถานะก่อนหน้า (2026-11-29: รอบ v1.2.1 ผ่านผู้ตรวจอิสระ รอ merge) อยู่ใน [PROGRESS_ARCHIVE.md](PROGRESS_ARCHIVE.md)

## เหลือ (ตรวจ 2026-12-06)

### 1. ระดับเครื่อง boss (ไม่บล็อกรุ่น)
- **แก้ alert ค้าง 3 รายการ** (ws #9, minimatch #7/#8) ใน `fix/deps-ws-minimatch` (`58a80ea`) — ยังไม่ได้ push/PR ณ เวลาที่เขียนบรรทัดนี้ · รอ main ดำเนินการตามกติกา
- **เครื่อง boss:** ติดตั้ง Node 24 (เครื่องเป็น v26 ทำให้ `tests/ops/health.test.ts` ล้ม) · ติดตั้ง Python (ใช้กับ `tests/calendar/free-time.test.ts` oracle.py) — ยังไม่ได้ยืนยันซ้ำในรอบนี้ ตามบันทึก 2026-11-29
- **ผลตรวจล่าสุดในเอกสาร:** รายละเอียดอยู่ใน PROGRESS_ARCHIVE.md · ผลบน CI ดูจาก CI

### 2. งานรอบถัดไป
- รอบ Perf/UX อยู่ที่ **[GitHub Issue #67](https://github.com/ieatbaozi-stack/maewmeet/issues/67)** — repo เป็น Public แล้ว · Dependabot ทำงานตามนโยบาย auto-merge (ดูสถานะปัจจุบัน) · ต้องมี contract ก่อนเขียนโค้ด

### 3. เฝ้าดู (watch)
- **นโยบาย alert ใหม่ (Dependabot):** security updates อัตโนมัติ + auto-merge patch/minor · major main รวบไปทำตอนต้นรอบงานที่วางแผน ไม่เปิดรอบแยก และไม่ขอให้ boss ตรวจ PR ของ bot · alert ค้าง 3 รายการอยู่ใน branch `fix/deps-ws-minimatch` (ดูสถานะปัจจุบัน)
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
