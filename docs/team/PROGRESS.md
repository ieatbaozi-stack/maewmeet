# PROGRESS — ความคืบหน้า maewmeet

> ผู้ดูแล: `secretary` (อัปเดตทุกครั้งที่จบขั้นตอนสำคัญ) · รายละเอียด: [CHANGELOG.md](../../CHANGELOG.md) · งานถัดไป: [docs/NEXT_PHASE.md](../NEXT_PHASE.md)
> อัปเดตล่าสุด: 2026-11-29 (เวลาไทย) · **รุ่นล่าสุดที่ออกแล้ว: v1.2.1** (ดูรายละเอียด tag/วันที่ใน `CHANGELOG.md`) · **โปรเจกต์ปิดรอบ R0–R18 · เข้าโหมดดูแล (maintenance mode)**

> **วิธีอ่านไฟล์นี้:** สถานะจริงอยู่ที่หัวข้อ **สถานะปัจจุบัน** และ **เหลือ** (ตรวจกับ git log, CHANGELOG, `docs/reports/` เมื่อ 2026-11-29) · ประวัติรอบเดิมทั้งหมดอยู่ใน [PROGRESS_ARCHIVE.md](PROGRESS_ARCHIVE.md) (คำต่อคำ)

## สถานะปัจจุบัน — 2026-11-29 (v1.2.0 ออกและยืนยันบน prod แล้ว · รอบ v1.2.1 ผ่านผู้ตรวจอิสระแล้ว · PR กำลังเปิด รอ boss merge · maintenance mode)
- **ออกรุ่น v1.2.0** (2026-11-25): นำเข้า `.ics` รองรับ `RRULE` (`DAILY`/`WEEKLY`/`MONTHLY`) + `EXDATE` + `RECURRENCE-ID` · บังคับ `END:VCALENDAR` (H1) · ตรวจ actor+ด่านบัญชีก่อนอ่าน body > 64 KB ใน `route.ts` (H2/Security L1) · ขยาย `scripts/release.ts` ครบ 5 ไฟล์เอกสาร + เลิก PR เอกสารตามหลัง release · **ไม่มี migration**
- **รุ่นที่ยืนยันบน prod ล่าสุด: v1.2.0** — boss ยืนยัน `/api/health = 1.2.0` และทดสอบ v1.2.0 บนเครื่องจริงแล้ว (2026-11-29) · รุ่นก่อนหน้าที่ยืนยันบน prod: v1.1.1 (2026-11-25)
- **ลำดับ PR:** PR #54 `feat/v1.2-ics-rrule` merge `cc30571` (2026-11-25 05:43 เวลาไทย) · PR #55 `feat/v1.2-ics-rrule` (cap MONTHLY COUNT CPU DoS = security M1 + รายงาน qa/security v1.2) merge `9273af1` (2026-11-25 16:35 เวลาไทย) · security re-check M1 PASS commit `372839c`
- **release commit** `0c96d98` `chore(release): v1.2.0` (2026-11-25 21:31 +0700) · tag `v1.2.0` → `0c96d98`
- **PR #56** `chore/antigravity-agent-wrappers` merge `4dea5fb` (2026-11-26 00:42 เวลาไทย) — เพิ่ม `.agents/` (thin wrappers ของ Antigravity + `MODEL_ROUTING.md`) ไม่แตะ `.claude/`
- **PR #57** `docs/sync-v1.2.0` MERGED (`bd290ca`) · **PR #58** `fix/e2e-month-boundary` (แก้ e2e `pickFormDate` ข้ามเดือน ชนปุ่ม `cal-next`) MERGED (`789616f`) · CI main เขียวที่ `789616f` (รายงานจาก main 2026-11-29)
- **ลบ branch ที่ merge แล้ว (2026-11-29):** `docs/sync-v1.2.0`, `fix/e2e-month-boundary`, `chore/antigravity-agent-wrappers`, `feat/v1.2-ics-rrule` (local+origin) และ `docs/public-scan` (local) · รายงาน `docs/reports/security-public-scan.md` อยู่บน main อยู่แล้ว ไม่มีอะไรเข้า PR นี้ · origin เหลือแค่ `main` (ตรวจ `git branch -a` แล้ว)
- **รอบปัจจุบัน v1.2.1** — contract [V1_2_1_CONTRACT.md](../contracts/V1_2_1_CONTRACT.md) (boss เห็นชอบ 2026-11-29) · branch `fix/v1.2.1-cleanup` จาก `main` `789616f` · HEAD `da02b94` (commit ดูจาก git log) · PR กำลังเปิด → **รอ boss merge** · **ผู้ตรวจอิสระ:** qa `docs/reports/qa-v1.2.1.md` รอบ 1 ผ่านแบบมีข้อสังเกต · **รอบ 2 = ผ่าน** (`3f9e5d2`) · security `docs/reports/security-v1.2.1.md` รอบ 1 = **FAIL** (🟡 M1: RECURRENCE-ID × หลาย timezone ไม่มีงบรวม) → platform แก้ `b752fc3` (งบ `MAX_TOTAL_OVERRIDE_RESOLUTIONS = 2_000`) → รอบ 2 ผ่านแบบมีข้อสังเกต (`f941537`; พบ 🟢 L3 EXDATE ทั้งวันช้า) → platform แก้ `72ca16e` → รอบ 3 = **ผ่านแบบมีข้อสังเกต · ปิด L3** (`da02b94`) · เหลือ 🟢 L2 (ดู "ตัดสินแล้ว") · อีเมลไม่อยู่ในประวัติ branch (L1 ปิด) · หลัง boss merge ให้ boss รัน `npx tsx scripts/release.ts 1.2.1`
- **ผลตรวจอิสระ v1.2:** qa `docs/reports/qa-v1.2.md` (ไม่มี 🔴/🟡) · security `docs/reports/security-v1.2.md` (รอบ 2 PASS หลังปิด M1)
- **รุ่นก่อนหน้า:** v1.1.1 (2026-11-25 · PR #52 `6a18e09` · tag `7f4c853`) · v1.1.0 (2026-11-24 · tag `87f7db0`) · รายละเอียดคำต่อคำของ v1.1.1 ย้ายไป [PROGRESS_ARCHIVE.md](PROGRESS_ARCHIVE.md) หัวข้อ "สถานะก่อนหน้า — 2026-11-25"
- **เลขรุ่นในเอกสาร:** `package.json` = `1.2.0` · CHANGELOG `[1.2.0] - 2026-11-25` · quickstart ท้ายหน้า `app v1.2.0` · PRD หมายเหตุ v1.2.0 · README สถานะ v1.2.0 · บรรทัดนี้ตรงกับ `package.json`

## เหลือ (หลังรอบ v1.2.1 · ตรวจ 2026-11-29)

### 1. ระดับเครื่อง boss (ไม่บล็อกรุ่น)
- **เครื่อง boss:** ติดตั้ง Node 24 (เครื่องเป็น v26 ทำให้ `tests/ops/health.test.ts` ล้ม) · ติดตั้ง Python (ใช้กับ `tests/calendar/free-time.test.ts` oracle.py) — เมื่อติดตั้งแล้ว `npm test` บน Windows ควรเขียว และออกรุ่นได้โดยไม่ต้องใช้ `--skip-gates`
- **ผลล่าสุดของ agent test (Windows, Node v26.13.0, `npm test` ทั้งชุด):** ผ่าน 6,739 · ล้ม 2 · skip 19 (qa รอบ 2) · รอบ 1 ผ่าน 6,731 · ล้ม 2 · skip 19 · ล้มเหมือนกันทั้งสองรอบ: `tests/ops/health.test.ts` (Node 26 ≠ ^v24) และ `tests/calendar/free-time.test.ts` (ไม่มี Python สำหรับ oracle.py) · ไม่มี timeout/EPERM ล้ม · `tsc --noEmit` / `eslint .` / `npm run build` ผ่าน (qa รอบ 2) · ยืนยันจาก `docs/reports/qa-v1.2.1.md` (ผลบน CI ยังต้องดูจาก CI)

### 2. เฝ้าดู (watch)
- **picomatch GHSA-fc5q-39xc-vjpf** — ยังไม่มีรุ่นแก้ (ตรวจซ้ำ 2026-11-20) คงยอมรับความเสี่ยงตาม OPERATIONS (dev/test/lint เท่านั้น) · ตรวจใหม่เมื่อมี Dependabot alert หรือรุ่นแก้

### 3. ตัดสินแล้ว — ไม่ทำ (ไม่ใช่งานค้าง)
- ข้อเสนอ PRD ที่ไม่มีคนขอ: deny list ผู้ถูกลบ · ผู้รับปิดรับคำเชิญตรง · ชื่อกลุ่มคล้ายกัน — ไม่ทำใน 1.0 (R18 §4 · B3)
- guard ตอบ 200 ก่อน redirect (R16 H5) · Server-Timing บนหน้า RSC (R16 H6) · DST day strip (ไม่จำเป็น ใช้ Asia/Bangkok อย่างเดียว)
- CSP แบบ nonce — ยอมรับความเสี่ยง (ADR 0014)
- security-r16 Info 2–4 · security-r17 Info 3–4 — ไม่แก้ บันทึกเหตุผลใน ADR 0015 / OPERATIONS
- security-r17 Info 1–2 — ไม่แก้โค้ด จดใน OPERATIONS §K
- security-v1 Info 5 (access log ของ Vercel มี path `/i/<token>`) — ยอมรับตาม ADR 0016 §3 (จดใน OPERATIONS)
- security-v1.2 L1 (EXDATE คอมมาว่าง วัดแล้ว 16 ms) และ L2 (JSON ≤ 768 KB ของผู้ใช้ active) — รายงานวัดแล้วไม่เสี่ยง ไม่แก้ (contract v1.2.1 §0)
- `.gitattributes` ไม่เพิ่ม — เทสต์ทน CRLF แล้ว (W2) ไม่อยากให้ boss ต้อง renormalize ทั้ง repo
- แถวแจ้งเตือนเก่าที่แสดงชื่อ SA — ไม่มี backfill (ไม่มี migration)
- ลิงก์ในชื่อนัด/ชื่อกลุ่มบน LINE กดไม่ได้ — เป็นการตั้งใจตาม R15b (ยืนยันผลบนมือถือจริงแล้ว 2026-11-24)
- **security-v1.2.1 🟢 L2** (เดือนอดีตไม่หักงบ evaluated dates) — **ตัดสินแล้ว — ไม่ทำ** (ข้อสังเกต ไม่ใช่ช่องโหว่): O(1) ต่อเดือน + งบ 2,000 ต่อ VEVENT + งบรวม 100k · ผลตรวจ security `docs/reports/security-v1.2.1.md` รอบ 3 (`da02b94`)
- ตรวจ header `/i/<token>` ด้วย token จริงผ่าน `curl` บน production — boss ตัดสินใจข้าม (2026-11-24) เนื่องจากตรวจ token ปลอมบน prod ผ่านแล้วและทดสอบ Flow แชร์นัดรับแขกบน UI จริงผ่านแล้ว
