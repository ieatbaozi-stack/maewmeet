# PROGRESS — ความคืบหน้า maewmeet

> ผู้ดูแล: `secretary` (อัปเดตทุกครั้งที่จบขั้นตอนสำคัญ) · รายละเอียด: [CHANGELOG.md](../../CHANGELOG.md) · งานถัดไป: [GitHub Issue #67](https://github.com/ieatbaozi-stack/maewmeet/issues/67) · [docs/NEXT_PHASE.md](../NEXT_PHASE.md)
> อัปเดตล่าสุด: 2026-12-08 (เวลาไทย) · **รุ่นล่าสุดที่ออกแล้ว: v1.3.0** (ดูรายละเอียด tag/วันที่ใน `CHANGELOG.md`) · **โปรเจกต์ปิดรอบ R0–R18 · เข้าโหมดดูแล (maintenance mode)**

> **วิธีอ่านไฟล์นี้:** สถานะจริงอยู่ที่หัวข้อ **สถานะปัจจุบัน** และ **เหลือ** (ตรวจกับ git log, `gh`, CHANGELOG เมื่อ 2026-12-06) · ประวัติรอบเดิมทั้งหมดอยู่ใน [PROGRESS_ARCHIVE.md](PROGRESS_ARCHIVE.md) (คำต่อคำ)

## สถานะปัจจุบัน — 2026-12-08 (v1.3.0 ออกแล้ว · รอบ Web Push บน `feat/web-push` ยังไม่มี PR)
- **รุ่นล่าสุดที่ออกแล้ว: v1.3.0** — tag `v1.3.0` → `79437e0` `chore(release): v1.3.0` · CHANGELOG `[1.3.0] - 2026-12-07` · `package.json` = `1.3.0` (ตรวจ `git tag` / `git log` / `package.json` 2026-12-08)
- **main = `79437e0`** · PR #71 `feat/perf-ux` (Perf/UX + research Web Push) MERGED `e4f1a4e` (2026-12-07 09:18 UTC) → อยู่ใน v1.3.0 (ตรวจ `gh pr view 71`)
- **prod `/api/health`:** main รายงานว่า = 1.3.0 แล้ว (ตรวจ 2026-12-07) · **secretary ยังไม่ได้ตรวจซ้ำ** (ยังไม่ยืนยันในรอบนี้)
- **รุ่นที่ boss ทดสอบบนเครื่องจริงล่าสุด:** รอบ Perf/UX (iPhone) — "โดยรวมโอเค ยังไม่ไวขึ้นขนาดนั้น" (boss 2026-12-07)
- **รอบที่กำลังทำ: Web Push (แจ้งเตือนบนมือถือ)** — branch `feat/web-push` จาก `main` `79437e0` · 14 commit (`git log --oneline main..feat/web-push`) · contract [WEB_PUSH_CONTRACT.md](../contracts/WEB_PUSH_CONTRACT.md) boss เห็นชอบ 2026-12-08 · ADR [0018 Accepted](../adr/0018-web-push.md) (D1–D7 ตัดสินแล้ว) · เลขรุ่นที่เสนอ **v1.4.0** (MINOR)
- **ระดับงาน B** (api + schema + ข้อมูลคน + session) → ต้องมี qa + security · มี **migration `0008`** + **env ใหม่ 3 ค่า** (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`) + dependency `web-push` → boss รัน migration บน preview ก่อน merge
- **ยังไม่มี PR** · ยังไม่มีหลักฐานว่ารัน migration `0008` กับฐานใดแล้ว (ยังไม่ยืนยัน)
- **ประวัติรอบก่อนหน้า:** ดู [PROGRESS_ARCHIVE.md](PROGRESS_ARCHIVE.md) และ [CHANGELOG.md](../../CHANGELOG.md)

## รอบ Perf/UX — ออกแล้วใน v1.3.0 (PR #71 MERGED `e4f1a4e`)
- **สิ่งที่ส่งแล้ว** (ดูรายการเต็มใน CHANGELOG `[1.3.0]`):
  - หน้าโหลดเป็นแมว (L1–L5) แทน skeleton/แถบ progress
  - สลับหน้า: ทดลอง `<ViewTransition>` แล้วถอด (เพิ่มเวลาคลิก→เนื้อหาราว +420 ms) แทนด้วย CSS fade + `NavPending`
  - ลด DB round-trip (batch/`Promise.all`): `/` 9→6 · `/calendar` 9→6 · `/groups/[gid]` 10→7 · `GET …/calendar` 7→5 · ตารางใน [perf-ux-baseline.md](../reports/perf-ux-baseline.md)
  - แก้ React #419 (หน้ากลุ่ม/นัดเรนเดอร์ not-found เองแทน `notFound()` ใต้ `loading.tsx`)
- **ตัวเลขตรงๆ (เครื่อง boss · local production build · ไม่ใช่ prod/Turso):** คลิก→เนื้อหาหน้าปลายทาง ก่อน ~76–100 ms → หลัง ~64–81 ms (มัธยฐาน 2 รอบ) · ความต่างใกล้ค่าผันผวน ±10 ms จึงยังไม่ถือว่าเร็วขึ้นชัดเจน · ตัวโหลดค้างขั้นต่ำ 400 ms เท่าเดิม
- **ยังไม่ได้วัดในไฟล์ baseline:** เครือข่ายจริง · Turso จริง · WebKit/Safari · cold load · viewport 375/768 · ธีมมืด/EN
- ผลผู้ตรวจอิสระ: [qa-perf-ux.md](../reports/qa-perf-ux.md) · [security-perf-ux.md](../reports/security-perf-ux.md)

## เหลือ (ตรวจ 2026-12-08)

### 1. ระดับเครื่อง boss (ไม่บล็อกรุ่น)
- **เครื่อง boss:** ติดตั้ง Node 24 (เครื่องเป็น v26 ทำให้ `tests/ops/health.test.ts` ล้ม) · ติดตั้ง Python (ใช้กับ `tests/calendar/free-time.test.ts` oracle.py) — ยังไม่ได้ยืนยันซ้ำในรอบนี้ ตามบันทึก 2026-11-29

### 2. งาน Web Push (`feat/web-push`) ตามลำดับ
1. **test** — มีไฟล์เทสต์บน branch (`tests/notifications/web-push*.test.ts`, `tests/ui/push-*.test.ts`, `tests/i18n/push-messages.test.ts`, `tests/e2e/web-push.spec.ts`) · ยังไม่ได้ยืนยันว่าครบเกณฑ์ ADR 0018 ข้อ 1–9 และยังไม่ได้รันชุดเต็มในรอบนี้
2. **qa** ตรวจอิสระ: รันทุกขั้นของ CI (รวม `check-style-literals.sh`) · TH/EN × สว่าง/มืด × 375/390/768 · a11y — ยังไม่ได้รัน
3. **security** ตรวจอิสระ → `docs/reports/security-web-push.md` — ยังไม่ได้รัน
4. **boss** สร้างคีย์ VAPID 2 คู่ (Preview กับ Production แยกกัน) ใส่ Vercel · รัน migration `0008` กับ **preview** (ตาม WEB_PUSH_CONTRACT §3 และ OPERATIONS L1.1)
5. **boss** ลองบนมือถือจริงบน preview (D7): ติดตั้ง → เปิดแจ้งเตือน → ล็อกจอ → สร้างนัดจากอีกบัญชี → ต้องเด้ง → แตะแล้วเปิดหน้านัด → logout แล้วต้องไม่เด้ง
6. **main** เปิด PR เข้า `main` พร้อม Handoff ของทุกบทบาท
7. **boss** รัน migration `0008` กับ **prod** แล้ว merge · เลขรุ่นที่เสนอ v1.4.0 (boss รัน `scripts/release.ts` เอง)
- ⚠ **ข้อขัดแย้งเอกสาร (รอ main ตัดสิน):** `docs/OPERATIONS.md` L1.2–L1.5 ระบุให้สร้างคีย์ / ใส่ Vercel / ทดสอบมือถือ "**หลัง merge**" แต่ WEB_PUSH_CONTRACT §3/§6 และลำดับที่ main มอบให้ทำก่อน PR (D7 ต้องมีคีย์บน preview ก่อน merge) · secretary ไม่แก้ OPERATIONS (เป็นของ ops)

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
