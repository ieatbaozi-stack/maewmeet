# V1_2_1_CONTRACT.md — เก็บงานค้างทั้งหมดหลัง v1.2.0 (v1.2.1)

> ผู้เขียน: main (Claude Code) · 2026-11-29 · สถานะ: **boss เห็นชอบแล้ว** (2026-11-29)
> branch งาน: `fix/v1.2.1-cleanup` จาก `main` (`789616f`) · **1 PR เดียว · ไม่มี migration · ไม่มี env ใหม่** · ใช้คู่กับ [DOCS_SYNC_CONTRACT.md](DOCS_SYNC_CONTRACT.md)
> ระดับงาน: **ระดับ B** — แตะ `src/lib/calendar/ics-import.ts` (เพดานกัน DoS) · บังคับผ่าน `qa` + `security` ก่อน boss merge · เลขรุ่นที่เสนอ: **v1.2.1** (PATCH — แก้/เก็บตก ไม่มีความสามารถใหม่ ตาม `docs/VERSIONING.md`)

---

## 0. เป้าหมาย — "ปิดบัญชี" ให้ไม่เหลือข้อค้างที่แก้ได้ใน repo
หลังรอบนี้ PROGRESS หัวข้อ "เหลือ" ต้องเหลือเฉพาะ (ก) สิ่งที่ boss ทำเองที่เครื่อง และ (ข) รายการเฝ้าดู picomatch เท่านั้น ข้อสังเกต 🟢 ทุกข้อจาก `qa-v1.2.md` / `security-v1.2.md` ต้องปิดหรือมีเหตุผลว่าไม่ทำ

| ที่มา | ข้อ | ทำในรอบนี้ |
|---|---|---|
| security-v1.2 | L4 งบ step `12_000` ตัดไฟล์ปกติ | **I1** |
| security-v1.2 | L3 `Object.hasOwn` | **I2** |
| qa-v1.2 | 🟢3 `UNTIL` floating ใช้ `defaultTz` | **I3** |
| qa-v1.2 | 🟢4 `EXDATE` ไม่ฉายผ่าน tz | **I3** |
| qa-v1.2 | 🟢2 ไม่มีเทสต์ raw non-JSON ผ่าน H2 | **I4** |
| qa-v1.2 | 🟢1 คอมเมนต์ `release.ts` ยังเขียน 3 ไฟล์ | **O1** |
| security-v1.2 | L1, L2 | ไม่แก้ (รายงานวัดแล้วว่าไม่เสี่ยง) — จดใน PROGRESS "ตัดสินแล้ว" |
| PROGRESS เหลือ §1 | เทสต์ล้มเฉพาะ Windows ทำให้ต้อง `--skip-gates` | **W1–W3** |
| เอกสาร | prod = 1.2.0 ยังไม่ได้จด · `NEXT_PHASE.md` ค้างที่ v1.1.1 | **D1–D2** |
| git | branch `docs/public-scan` (local · ไม่ merge · รายงาน 2026-11-08) | **D3** |

---

## 1. ICS import (`platform` · `test`)

| # | ข้อกำหนด | เกณฑ์รับ |
|---|---|---|
| I1 | **แยกงบเดือนอดีตออกจากงบ step (L4):** การนับเดือนอดีตแบบเลขคณิต (bitmask, ไม่สร้าง `Temporal.PlainDate`) ใน `expandMonthlyDates` ใช้งบแยก `MAX_TOTAL_RRULE_PAST_MONTHS` (เสนอ `100_000`) · `MAX_TOTAL_RRULE_STEPS = 12_000` คงไว้สำหรับ step ที่สร้างวันจริง · `MAX_TOTAL_EVALUATED_DATES`, เพดานต่อ VEVENT และ `ICS_IMPORT_MAX_EXPANDED_ITEMS = 500` คงเดิม · เกินงบยังคืน `TOO_LARGE` (fail-closed) | เทสต์ไฟล์ปกติจาก L4 ผ่านเป็น `ok`: `500× MONTHLY;COUNT=60` เริ่ม `2022-01` และ `100× MONTHLY;COUNT=240` เริ่ม `2010-01` (ผลเท่ากับโค้ดก่อน M1 ที่ `0e61f56`) · ชุดโจมตี M1 เดิมยังได้ `TOO_LARGE` และใช้เวลา **< 100 ms** (วัดจริงแนบใน Handoff) · differential test เดิมยังตรง 100% |
| I2 | **ใช้ `Object.hasOwn` ทุกจุดที่อ่าน lookup table ด้วยคีย์จากไฟล์** (`WEEKDAY_TO_ISO[kv.WKST]` และจุดเดียวกันอื่นใน `ics-import.ts`) | เทสต์ `WKST=toString` / `BYDAY=__proto__` → `skipped.rrule` |
| I3 | **`UNTIL` floating และ `EXDATE` ใช้ timezone ของเหตุการณ์:** `UNTIL` ที่ไม่มี `Z` และไม่ใช่ `VALUE=DATE` ตีความตาม `eventTz` (ของ `DTSTART`) ไม่ใช่ `defaultTz` · `EXDATE` แบบ datetime ฉายผ่าน tz เดียวกับที่ใช้เทียบ instance ก่อนตัดวัน · กรณีตามมาตรฐาน (`UNTIL=…Z`, `VALUE=DATE`) ผลไม่เปลี่ยน | เทสต์ `DTSTART;TZID=America/New_York` + `UNTIL` floating ตัด instance สุดท้ายถูกวัน · `EXDATE` datetime ข้ามเที่ยงคืนระหว่าง tz ตัด instance ถูกตัว · เทสต์ ICS เดิมทั้งหมดผ่าน |
| I4 | **เทสต์ H2 กับ raw body ที่ไม่ใช่ JSON (qa 🟢2):** เพิ่มเคสใน `tests/busy/ics-import-api.test.ts` ส่ง `"{broken-json"` ขนาด > 64 KB จาก anonymous / suspended / `must_change_pin` | ได้ `401`/`401`/`403` ตามลำดับ โดยไม่ parse body |

---

## 2. เทสต์บน Windows — เลิกพึ่ง `--skip-gates` (`test` · `ops`)

| # | ข้อกำหนด | เกณฑ์รับ |
|---|---|---|
| W1 | **`tests/release/release.test.ts` รัน CLI ได้บน Windows:** เลิกเรียก `node_modules/.bin/tsx` ตรงๆ (ENOENT บน Windows) ให้เรียก `process.execPath` + entry ของ tsx (หรือวิธีที่ข้ามแพลตฟอร์มเทียบเท่า) | ผ่านทั้งบน CI (Linux) และเครื่อง boss (Windows) |
| W2 | **เทสต์ที่อ่านไฟล์ config ทน CRLF:** เทสต์ข้อ permissions (`runBlocks` ตามการเยื้อง) ที่ล้มเมื่อ checkout เป็น CRLF ให้ normalize `\r\n` ก่อน parse · `ops` พิจารณาเพิ่ม `.gitattributes` (`* text=auto eol=lf`) ถ้าไม่กระทบไฟล์อื่น — ถ้าเพิ่ม ต้องไม่ทำให้ diff ทั้ง repo เปลี่ยน | เทสต์ผ่านบน checkout ที่เป็น CRLF |
| W3 | **EPERM ตอนลบโฟลเดอร์ชั่วคราว:** helper ลบ temp dir ในเทสต์ใช้ `rm(..., { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })` (หรือปิด connection libSQL ก่อนลบ) | `npm test` ทั้งชุดบนเครื่อง Windows ไม่มี EPERM · ที่เหลือล้มต้องเป็นเรื่อง Node 26 ≠ 24 เท่านั้น (ระบุชื่อเทสต์ใน Handoff) |

> หมายเหตุ: Node 24 และ Python บนเครื่อง boss เป็นงานของ boss (repo แก้ไม่ได้) · ถ้าผู้ทำพบว่าเทสต์ใดต้องใช้ Python ให้ระบุชื่อไว้ใน Handoff เพื่อให้ boss ตัดสินว่าจะติดตั้งหรือให้ข้ามเมื่อไม่มี Python

---

## 3. ออกรุ่นและเอกสาร (`ops` · `secretary` · `architect`)

| # | ข้อกำหนด | เกณฑ์รับ |
|---|---|---|
| O1 | คอมเมนต์หัว `scripts/release.ts` ระบุครบ 5 ไฟล์ตาม `DOC_VERSION_TARGETS` · `CHANGELOG.md` `[Unreleased]` สรุปรอบนี้ (เสนอ v1.2.1) | `tests/release/release.test.ts` + `tests/ops/docs-sync.test.ts` ผ่าน |
| D1 | **จดผลจริง:** PROGRESS + HANDOFF — prod ยืนยัน `/api/health = 1.2.0` (boss 2026-11-29) และ boss ทดสอบ v1.2.0 บนเครื่องจริงแล้ว · บันทึก PR #57, #58 และการลบ branch เก่า (2026-11-29) · ย้าย L1/L2 ไป "ตัดสินแล้ว — ไม่ทำ" · "เหลือ" หลังรอบนี้ตาม §0 | `tests/ops/docs-sync.test.ts` ผ่าน · ไม่มีข้อความ "v1.2.0 รอ boss ยืนยัน" ค้าง |
| D2 | **`docs/NEXT_PHASE.md`:** หมายเหตุบนสุดเป็นสถานะปัจจุบัน (v1.2.0 ออกแล้ว + รอบ v1.2.1) และแก้บรรทัด "แอปอยู่ที่ v1.1.1" · ADR 0017 ภาคผนวก v1.2.1 (งบเดือนอดีต + tz ของ `UNTIL`/`EXDATE`) โดย `architect` | อ่านแล้วไม่ขัดกับ PROGRESS/HANDOFF |
| D3 | **ปิด branch `docs/public-scan`:** นำ `docs/reports/security-public-scan.md` (รายงาน security 2026-11-08 ไฟล์เดียว · repo เป็น public แล้ว) เข้า PR นี้แบบไม่แก้เนื้อหา แล้วลบ branch local | ไฟล์อยู่ใน PR · `git branch` เหลือ `main` + branch งาน |

---

## 4. ขอบเขตบทบาท
- **`main`:** ไฟล์นี้ · cherry-pick D3 (ไม่แก้เนื้อหา) · ลบ branch หลัง merge
- **`platform`:** `src/lib/calendar/ics-import.ts`, `tests/calendar/ics-import.test.ts` (I1–I3)
- **`test`:** `tests/busy/ics-import-api.test.ts` (I4), `tests/release/release.test.ts` (W1), เทสต์ที่ล้มเพราะ CRLF (W2), helper ลบ temp dir ใน `tests/**` (W3)
- **`ops`:** `scripts/release.ts` (คอมเมนต์), `CHANGELOG.md`, `.gitattributes` (ถ้าเพิ่ม)
- **`architect`:** `docs/adr/0017-ics-import.md` (ภาคผนวก)
- **`secretary`:** `docs/team/PROGRESS.md`, `docs/team/HANDOFF.md`, `docs/NEXT_PHASE.md`
- **ผู้ตรวจอิสระ:** `qa` (ทุกข้อ · รันเทสต์บนเครื่อง Windows ด้วย) + `security` (I1–I3 · ยืนยันชุดโจมตี M1 ยังถูกกันและ < 100 ms) → `docs/reports/qa-v1.2.1.md`, `docs/reports/security-v1.2.1.md`

## 5. นอกขอบเขต
- `YEARLY` / รายชั่วโมง / `BYSETPOS` ฯลฯ (ยังข้ามลง `skipped.rrule`) · picomatch (เฝ้าดูต่อ) · ฟีเจอร์ใหม่ใดๆ

## 6. หลัง boss merge
boss รัน `npx tsx scripts/release.ts 1.2.1` · ถ้า W1–W3 ผ่านบนเครื่อง boss แล้ว **ไม่ต้องใช้ `--skip-gates`** (ยกเว้นเทสต์ที่ล้มเพราะ Node 26 — ถ้ายังไม่ได้ลง Node 24) · push `main` + tag `v1.2.1` · keepalive ตรวจ `/api/health` เอง
