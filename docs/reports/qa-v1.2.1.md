# QA `fix/v1.2.1-cleanup` — เก็บงานค้างหลัง v1.2.0 (v1.2.1)

> ผู้ตรวจ: `qa` (อิสระ) · เครื่อง Windows 11 · Node v26.13.0 · 2026-11-29 · ระดับงาน B (แตะ `ics-import.ts`) — ต้องมี `security-v1.2.1.md` ด้วย
> ไม่มี UI เปลี่ยน → ไม่ถ่ายภาพหน้าจอ · ไม่รัน e2e ในเครื่อง (CI รัน)

## Verdict: ผ่านแบบมีข้อสังเกต
พบ 1 เรื่องความเป็นส่วนตัว (D3 เผยอีเมลเต็ม) — **แก้แล้วใน `a265c40` (ต่อมาถูกตัดออกจากประวัติพร้อม `a4e5d47` — ดู "ตรวจซ้ำรอบ 2")** · ที่เหลือเป็น 🟡/🟢 ไม่บล็อก

## ข้อพบ
- 🔴 **Blocker:** ไม่มี (หลังแก้ข้อ 1)
- 🟡 **ควรแก้ (แก้แล้ว):**
  1. `docs/reports/security-public-scan.md:44` — commit `a4e5d47` อ้างว่า "นำเข้าจาก aeeff6f แบบไม่แก้เนื้อหา" แต่ไฟล์นี้อยู่บน `main` อยู่แล้ว (`86c95b4`) ในรูปที่ปกปิดอีเมลเป็น `ieat…@gmail.com` · การนำเข้าเขียนทับเป็น `ieat…@gmail.com (ค่าเต็ม)` (อีเมลส่วนตัวเต็ม) ใน repo ที่เป็น public แล้ว ซึ่งขัดกับที่ main ปกปิดไว้ และขัด D3 "ไม่แก้เนื้อหา" → คืนเป็น `ieat…@gmail.com` ใน `a265c40` · ตรวจแล้ว `git diff 789616f -- docs/reports/security-public-scan.md` ว่างเปล่า (ไฟล์เท่า main) · หมายเหตุ: D3 จึงไม่มีอะไรเข้า PR นี้จริง (ไฟล์อยู่ใน main แล้ว) — เอกสารที่เขียนว่า "รายงานนำเข้า PR นี้แล้ว `a4e5d47`" (PROGRESS/HANDOFF) ควรอ่านเป็น "ไฟล์อยู่ใน main แล้ว" (🟢 ถ้อยคำ ไม่แก้)
- 🟢 **ข้อสังเกต:**
  1. W3: `tests/helpers/fs.ts` (retry 3 ครั้ง + กลืน EPERM บน win32 + warn ครั้งเดียว) มีอยู่ก่อนรอบนี้ · รอบนี้แก้ W3 ด้วย `vitest.config.ts` (ลด worker + ขยาย timeout เฉพาะ win32 ที่ไม่มี `CI`) · CHANGELOG `Changed` เขียนว่า "การลบโฟลเดอร์ชั่วคราวในเทสต์ลองซ้ำเมื่อเจอ EPERM" ซึ่งไม่ใช่การเปลี่ยนของรอบนี้ (ไม่ผิดข้อเท็จจริง แต่อ้างเกินเล็กน้อย) · และยังเห็นบรรทัด `[tests] Windows: ลบโฟลเดอร์ชั่วคราวไม่ได้ (EPERM) ...` 1 บรรทัดใน log ทั้ง 2 รอบ — เป็น warning ที่กลืนไว้ ไม่ใช่เทสต์ล้ม (เกณฑ์ W3 "ไม่มี EPERM" ตีความว่าไม่มีเทสต์ล้ม)
  2. W2: เทสต์ `config-hygiene` (permissions) ผ่านบน checkout นี้อยู่แล้ว (ไม่มี diff ในไฟล์นั้น) · รอบนี้แก้เฉพาะ `manual-delete-sql.test.ts` (`.replace(/\r\n/g,'\n')`) · ไม่ได้ทดสอบกับ checkout CRLF จริงบน `config-hygiene` — ตัดสินใจไม่เพิ่ม `.gitattributes` ตรงตามที่ contract อนุญาต
  3. เทสต์ I1 ใช้เพดานเวลา 250 ms (ไม่ใช่ 100 ms) กัน flaky บน CI — สมเหตุสมผล · เวลาจริงวัดซ้ำ: ชุดโจมตี M1 2 รูปแบบ × 500 VEVENT รวม **46 ms** (ทั้งสองรูปแบบ, < 100 ms ต่อรูปแบบ) ขณะ security รันพร้อมกัน
  4. `vitest.config.ts` ตรวจแล้ว: `localTuning = {}` เมื่อ `process.platform !== 'win32'` หรือ `CI` ถูกตั้ง → CI/Linux ได้ค่าเดิมทุกประการ

## ตรวจตามข้อ contract
| ข้อ | ผล | หลักฐาน |
|---|---|---|
| I1 งบเดือนอดีตแยก | ผ่าน | `ics-import.ts` เพิ่ม `MAX_TOTAL_RRULE_PAST_MONTHS = 100_000` + `consumeRrulePastMonth` · `MAX_TOTAL_RRULE_STEPS=12_000`, `MAX_TOTAL_EVALUATED_DATES`, เพดานต่อ VEVENT, 500 รายการ คงเดิม · เกินงบ → `TOO_LARGE` · เทสต์ใหม่: 500×`COUNT=60` จาก 2022-01 = `ok` (500 รายการ, ทุกตัว 2026-12-15), 100×`COUNT=240` จาก 2010-01 = `ok` (300 รายการ), timed TZID = ok · ชุดโจมตี M1 ได้ `TOO_LARGE` 46 ms · differential test เดิมผ่าน (อยู่ใน `ics-import.test.ts` ที่ผ่านทั้งไฟล์) · แคช mask 4×7 ถูกต้อง (mask ขึ้นกับ dim+firstDow; กรณี `minDay>1` คำนวณ popcount ใหม่) · การเอา `consumeEvaluatedDates` ออกจากเดือนอดีตปลอดภัยเพราะถูกคุมด้วยงบเดือนอดีตแทน |
| I2 `Object.hasOwn` | ผ่าน | helper `lookupOwn` ใช้กับ `WEEKDAY_TO_ISO` (WKST, BYDAY weekly/monthly), `MAX_INTERVAL`, `WINDOWS_TO_IANA` · เทสต์ `WKST=toString/__proto__/constructor`, `BYDAY=__proto__`, `1toString` → `skipped.rrule`=6, `resolveIcsTimeZone` ของ `toString/__proto__/...` = null |
| I3 UNTIL/EXDATE tz | ผ่าน | `parseRrule` ใช้ `eventTz` · `addExclusion(set, parsed, projectTz)` ฉาย instant · RECURRENCE-ID เก็บ entry ดิบแล้วตีความตาม `eventTz` ของ master (แคช key `tz\nuid`) · เทสต์เลือกค่าที่ผลต่างกันจริงระหว่าง tz (NY 20:00 = BKK 08:00 วันถัดไป; ขอบ 19:59:59 และ `…Z`) จึงจับการถอยกลับไป `defaultTz` ได้ · กรณีมาตรฐาน (`Z`, `VALUE=DATE`, master floating) ผลเดิม |
| I4 H2 raw non-JSON | ผ่าน | `ics-import-api.test.ts` + `rawBody` ใน `tests/auth/harness.ts` · body `{broken-json` + 70 KB → anon 401 `AUTH_REQUIRED`, suspended 401 `ACCOUNT_SUSPENDED`, must_change_pin 403 `PIN_CHANGE_REQUIRED` (ถ้า body ถูก parse ก่อนจะได้ 400) |
| W1 release CLI บน Windows | ผ่าน | `process.execPath` + `createRequire().resolve('tsx/cli')` ใน `release.test.ts`, `admin-reset-pin-script.test.ts`, `pepper-fingerprint-script.test.ts` · ผ่านบน Windows รอบเต็ม · (Linux: `tsx/cli` เป็นพาธข้ามแพลตฟอร์ม ต้องดู CI) |
| W2 CRLF | ผ่าน | ดู 🟢 2 |
| W3 EPERM/timeout | ผ่าน (มีข้อสังเกต) | `npm test` เต็ม 2 รอบ ไม่มี timeout/เทสต์ล้มสุ่ม — ดูตารางผล |
| O1 release.ts + CHANGELOG | ผ่าน | คอมเมนต์ระบุครบ 5 ไฟล์ตรงกับ `DOC_VERSION_TARGETS` · CHANGELOG `[Unreleased]` ตรงกับสิ่งที่ทำ (ดู 🟢 1 เรื่อง W3) · `tests/release` + `tests/ops/docs-sync.test.ts` ผ่าน |
| D1 | ผ่าน | PROGRESS/HANDOFF จด prod = 1.2.0, PR #57/#58, ลบ branch, L1/L2 ไป "ตัดสินแล้ว" · `grep "รอ boss ยืนยัน"` ใน docs/team ไม่พบข้อความ v1.2.0 ค้าง · PROGRESS ระบุผลรันที่ยังไม่ยืนยันหลัง `6ba7c07` ไว้ตรงไปตรงมา → ผลจริงรอบนี้ด้านล่าง (ล้มแค่ 2 ไม่ใช่ 4: ics 2 เคสผ่านแล้ว) — ผู้ดูแล PROGRESS ควรอัปเดตเป็น 2 ล้ม |
| D2 NEXT_PHASE + ADR | ผ่าน | NEXT_PHASE มี "สถานะปัจจุบัน" บนสุด + แก้ "แอปอยู่ที่ v1.2.0" · ADR 0017 §7 ตรงกับโค้ด (`MAX_TOTAL_RRULE_PAST_MONTHS`, `lookupOwn`, eventTz) · ไม่อ้างตัวเลขเวลาเอง |
| D3 `docs/public-scan` | ผ่านหลังแก้ | ไฟล์อยู่ใน repo · `git branch` = `main` + `fix/v1.2.1-cleanup` · ดู 🟡 1 |
| §0 ข้อสังเกต v1.2 | ปิดครบ | L4→I1, L3→I2, 🟢1→O1, 🟢2→I4, 🟢3/🟢4→I3, L1/L2→ตัดสินแล้ว (PROGRESS) |

## คำสั่งที่รันและผลจริง
| คำสั่ง | ผล |
|---|---|
| `npx tsc --noEmit` | ผ่าน ไม่มี error |
| `npx eslint .` | ผ่าน ไม่มี warning/error |
| `npm run build` | ผ่านครบ route (Next 16) |
| `npx vitest run tests/calendar/ics-import.test.ts tests/busy/ics-import-api.test.ts tests/release tests/ops/docs-sync.test.ts tests/security/config-hygiene.test.ts` | 5 ไฟล์ / 107 เทสต์ ผ่านหมด |
| `npm test` รอบ 1 | 191/193 ไฟล์ผ่าน · 6731 ผ่าน / 2 ล้ม / 19 skip (6752) · 158 s |
| `npm test` รอบ 2 | ผลเหมือนรอบ 1 ทุกตัวเลข · 218 s (แข่ง CPU กับ security) |
| เทสต์ที่ล้ม (ทั้ง 2 รอบ เหมือนกัน) | `tests/ops/health.test.ts` (Node v26.13.0 ≠ `^v24`) · `tests/calendar/free-time.test.ts` oracle.py (ไม่มี Python · status 9009) — ตรงที่คาดไว้ ไม่เกี่ยวกับ repo |
| ไม่มี timeout สุ่ม / ไม่มีเทสต์ล้มจาก EPERM | ยืนยันทั้ง 2 รอบ (เหลือเฉพาะ warning EPERM ที่ helper กลืน 1 บรรทัด) |

## ตรวจไม่ได้
- e2e Playwright, CI Linux (ยืนยัน `tsx/cli` และ `vitest.config.ts` บน Linux จากโค้ด ไม่ได้รันจริง) · checkout แบบ CRLF จริงของ `config-hygiene` · Node 24 / Python

## ผู้ทำ/ผู้ตรวจ
ตรวจ `git diff 789616f..HEAD` ครบ (11 commit + `a265c40` ของ qa (รอบแรก · ตัดออกจากประวัติแล้ว)) · ไม่แตะ `security-v1.2.1.md`

## ตรวจซ้ำรอบ 2 (HEAD `72ca16e` · 2026-11-29)
**Verdict: ผ่าน** (ไม่มี 🔴/🟡 ใหม่)

**สถานะ hash เดิม:** `a4e5d47` (นำเข้า security-public-scan) และ `a265c40` (qa คืนการปกปิดอีเมล) ถูกตัดออกจากประวัติ branch พร้อมกันก่อน push · hash ในส่วนบนของรายงานนี้ที่อ้าง `a265c40`/`a4e5d47` จึงเป็นประวัติ ไม่มีบน branch ปัจจุบัน (เหลือเป็น object ค้างในเครื่องเท่านั้น) · รายงานฉบับนี้ที่ commit อยู่บน branch ตอนนี้คือ `f2be676` · ไฟล์ `security-public-scan.md` = เท่า `main` (ปกปิดอีเมล) ตามเดิม · `git log -p 789616f..HEAD | grep -c` ตามอีเมลส่วนตัวเต็ม = **0**

**ตรวจโค้ด**
- `b752fc3` (M1): เฟส 2 parse RECURRENCE-ID ครั้งเดียวต่อ VEVENT แยก DATE / Z-TZID epoch / floating · เฟส 3 ตีความใหม่เฉพาะ floating ต่อ (eventTz, UID) แคชไว้ · master all-day ฉายวันครั้งเดียวต่อ UID · งบ `MAX_TOTAL_OVERRIDE_RESOLUTIONS = 2_000` จองก่อนทำงาน เกิน → `too_large` (fail-closed) · ตรรกะเทียบ exclusion ของ timed master เพิ่ม `floatingEpochs` ถูกต้อง · all-day ที่เทียบ floating ผ่าน `dateFromDateTime` (ครอบแล้ว) · ไม่พบ edge ที่ถอยหลัง
- `72ca16e` (L3): เส้นทางเร็วอ่านวันจาก `zoned` เมื่อ `eventTz === projectTz` (instant+tz เดียวกัน ผลเท่าเดิม รวม DST gap) · tz อื่นใช้ `withTimeZone` + `isoDateFromEpochDay` (เลขจำนวนเต็ม) + แคชต่อไฟล์ · offset ของ tzdb เป็นวินาทีเต็ม → floor ถูกต้อง
- เทสต์ใหม่จับบั๊กจริง: โจมตี 200×300 tz → TOO_LARGE เร็ว · Z/TZID/DATE × 300 tz ไม่กินงบ · ขอบงบ 10 vs 11 tz · floating แยกตาม eventTz · L3: `isoDateFromEpochDay` เทียบ Temporal ทุกวัน 1899-12 ถึง 2201-01 · ข้ามเที่ยงคืน/ข้ามปี/29 ก.พ./Pacific/Apia 2011-12-30

**คำสั่งที่รันเอง + ผลจริง**
- `npx tsc --noEmit` → ผ่าน (exit 0, ไม่มี error)
- `npx eslint .` → ผ่าน (ไม่มี output)
- `npm run build` → ผ่าน
- `npx vitest run` ทั้งชุด 1 รอบ → 191 ไฟล์ผ่าน / 2 ล้ม · 6739 ผ่าน / 2 ล้ม / 19 skipped (162 วินาที) · 2 ล้มตามคาด ไม่เกี่ยวโค้ดรอบนี้: `tests/ops/health.test.ts` (Node v26.13.0 ไม่ใช่ v24) และ `tests/calendar/free-time.test.ts` oracle.py (ไม่มี Python/zoneinfo ในเครื่อง) · ไม่มี timeout/EPERM ล้ม

**เอกสาร:** hash ที่อ้างใน PROGRESS / HANDOFF / ADR 0017 / security-v1.2.1.md มีอยู่จริงทั้งหมด (`git cat-file`) · CHANGELOG Unreleased ตรงงานจริง (ไม่อ้าง hash) · เฉพาะ security-v1.2.1.md ยังกล่าวถึง `a4e5d47`/`a265c40` ในฐานะประวัติรอบ 1 (ตั้งใจ ไม่แตะ)

**ตรวจไม่ได้:** CI Linux/e2e · Node 24 · Python oracle
