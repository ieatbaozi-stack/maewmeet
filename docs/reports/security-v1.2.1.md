# Security review — v1.2.1 เก็บงานค้างหลัง v1.2.0 (`fix/v1.2.1-cleanup`)

- ผู้ตรวจ: `security` (อิสระ · Claude Code subagent · Claude Opus 5.5 — คนละ agent กับผู้ทำ `platform` / `test` / `ops`)
- ขอบเขต: 2026-11-29 · branch `fix/v1.2.1-cleanup` HEAD `a265c40` (ฐาน `main` = `789616f`) · ช่วง `git diff 789616f..HEAD` · เทียบ [V1_2_1_CONTRACT](../contracts/V1_2_1_CONTRACT.md) I1–I4, W1–W3, D3 + [security-v1.2.md](security-v1.2.md) M1/L3/L4 + กฎเหล็ก `CLAUDE.md` ข้อ 6–9
- วิธี: อ่านโค้ดจริง `src/lib/calendar/ics-import.ts` (commit `020a0a7`, `6ba7c07`), `src/app/api/_lib/route.ts` (H2), `src/lib/calendar/zone.ts`, เทสต์ที่แตะ, `vitest.config.ts`, `.github/workflows/ci.yml` · ดึง `src/lib/calendar` ของ `HEAD`, `789616f`, `0e61f56` ด้วย `git archive` ไปไว้นอก repo (scratch) แล้วเขียนสคริปต์วัด/ฟัซซ์เทียบสามรุ่น · ไม่แก้ `src/`/`tests/`/config
- เครื่อง: Windows 11 · Intel i5-13600KF (20 logical cores) · Node `v26.13.0` · **มี agent อื่นใช้ CPU พร้อมกัน** — `Win32_Processor.LoadPercentage` ตอนวัด = 48–51% · ตัวเลขเวลาจึงแกว่งระหว่างรอบ (รายงานทุกรอบที่วัดได้ ไม่เลือกเฉพาะตัวดี)
- ✅ = ยืนยันด้วยการรันจริง · 📖 = ยืนยันจากการอ่านโค้ด · ❓ = ยืนยันไม่ได้
- ระดับ: 🔴 ร้ายแรง (ต้องแก้) · 🟡 กลาง · 🟢 ต่ำ/ข้อสังเกต

## สรุป
| ระดับ | จำนวน |
|---|---|
| 🔴 | 0 |
| 🟡 | 1 (M1 ใหม่ — RECURRENCE-ID × eventTz ไม่มีงบ) |
| 🟢 | 2 (L1 อีเมลเต็มค้างใน blob ของ `a4e5d47` · L2 ข้อสังเกตงบเดือนอดีต) |

**Verdict: FAIL (ไม่ผ่าน)** — ติดประเด็นเดียว **🟡 M1**: การแก้ I3 (`6ba7c07`) เปลี่ยนการสร้างชุด `RECURRENCE-ID` จาก "ครั้งเดียวต่อ UID" เป็น "ครั้งละคู่ (eventTz, UID)" โดยไม่มีงบรวมระดับไฟล์ → ไฟล์ ~65 KB (1 UID × 200 `RECURRENCE-ID` + 300 master `TZID` ไม่ซ้ำกัน) ใช้ CPU แบบ synchronous **~225–250 ms ต่อคำขอเมื่อวัดเดี่ยว และ 200–1,480 ms เมื่อเครื่องมีโหลด** เทียบรุ่นฐาน `789616f` ที่ **~8–16 ms** (ช้าลง ~30×) ซึ่งเกินเพดาน `< 100 ms` ที่ใช้เป็นเกณฑ์ DoS ของ ICS · แก้ได้ในไม่กี่บรรทัดใน `ics-import.ts` (ข้อเสนอด้านล่าง) แล้วส่งตรวจซ้ำเฉพาะจุดได้ทันที
ส่วนอื่นผ่านครบ: I1 (ชุดโจมตี M1 เดิม 5 แบบ + worst-case ใหม่ 10 แบบได้ `TOO_LARGE` median 4–11 ms · ไฟล์ปกติ L4 ผ่าน `ok` ผลตรง `0e61f56` ทุกไบต์), I2 (`lookupOwn` ครอบทุก lookup ที่ใช้คีย์จากไฟล์ · ฟัซซ์คีย์ prototype ไม่หลุด), I3 (ฟัซซ์ TZID แปลก 20,000 เคส ไม่ throw), UID ไม่หลุด, I4 ทดสอบจริงผ่าน route จริง, W1/W3 ไม่รันคำสั่งจาก input และไม่ลดเกตบน CI, `security-public-scan.md` สุทธิไม่ต่างจาก `main` และไม่มีค่าความลับ, ไม่พบความลับใน diff

---

## ข้อพบ

### 🟡 M1 (ใหม่ · จาก I3) — `RECURRENCE-ID` ถูกตีความ/ฉายใหม่ทุกคู่ (eventTz, UID) โดยไม่มีงบรวม → ไฟล์ ~65 KB ใช้ CPU ~0.25–1.5 s/คำขอ
- **ที่:** `src/lib/calendar/ics-import.ts:1524-1539` (`overridesFor` — แคชด้วยคีย์ `` `${eventTz}\n${uid}` `` แล้ววนทุก entry ≤ 200 ตัวเรียก `parseDateTimeToken(entry, eventTz)` + `addExclusion(…, eventTz)` ที่ `:737-746` ซึ่งสร้าง `Temporal.Instant…toZonedDateTimeISO(projectTz)` ทุกตัว) · เรียกจาก `processRawEvent` `:1268` ทุก master ที่มี RRULE
- **กลไก:** รุ่นฐาน `789616f` สร้าง `ExclusionSet` ต่อ UID ครั้งเดียวด้วย `defaultTz` (≤ 200 ครั้งต่อ UID ทั้งไฟล์) · รุ่นนี้สร้างใหม่ทุกครั้งที่ master ของ UID เดียวกันมี `eventTz` ต่างกัน · master หลายตัวใช้ UID เดียวกันได้ และ `TZID` ที่ถูกต้องมี ~418 ชื่อ (`Intl.supportedValuesOf('timeZone')`) → งาน = (จำนวน override ≤ 200) × (จำนวน master ที่ tz ไม่ซ้ำ) · ภายใต้ `ICS_IMPORT_MAX_EVENTS = 500` ได้สูงสุด 200 × 300 = **60,000** การ parse+ฉาย Temporal ต่อคำขอ ไม่มีงบ `ParseCtx` ใดนับส่วนนี้ (`rruleStepsUsed` / `rruleEvaluatedDates` / `rrulePastMonthsUsed` ไม่เกี่ยว)
- **ทำซ้ำ (✅ สคริปต์ `rid.mts` · process ใหม่ทุกครั้ง · 7 รอบ):**
  1. `VEVENT` 200 ตัว: `UID:X`, `RECURRENCE-ID:<YYYYMMDD>T020000` (floating), `DTSTART:<…>T100000Z`, `DURATION:PT1H`, `STATUS:CANCELLED`
  2. `VEVENT` 300 ตัว: `UID:X`, `DTSTART;TZID=<zone ที่ i ของ Intl.supportedValuesOf('timeZone')>:20200101T090000`, `DURATION:PT1H`, `RRULE:FREQ=DAILY;UNTIL=20200301T000000Z`
  3. `parseIcsToBusy(raw, { nowMs: 2026-11-29T03:00Z, defaultTz: 'Asia/Bangkok' })`
  ```
  789616f y2020       (65,309 B): cold=11.2 ms  median=7.8 ms   max=11.2 ms -> ok items=0
  HEAD    y2020       (65,309 B): cold=250.0 ms median=224.5 ms max=283.5 ms -> ok items=0
  789616f y1900       (65,309 B): cold=13.9 ms  median=9.1 ms   max=13.9 ms
  HEAD    y1900       (65,309 B): cold=231.2 ms median=245.5 ms max=252.6 ms
  789616f spreadYears (65,309 B): cold=14.0 ms  median=8.2 ms   max=14.0 ms
  HEAD    spreadYears (65,309 B): cold=236.9 ms median=236.9 ms max=285.9 ms
  ```
  วัดในชุดรวม (`sec121.mts` / `cmp.mts` · โหลดเครื่อง ~50%):
  ```
  R1 200 RECURRENCE-ID;TZID=Asia/Tokyo + 300 master tz ไม่ซ้ำ : HEAD med 201.99 / 297.36 ms   | 789616f med 16.02 ms
  R2 200 RECURRENCE-ID floating       + 300 master tz ไม่ซ้ำ : HEAD med 1,483.90 / 548.28 ms | 789616f med 8.45 ms
  R3 2 UID × 200 override + 100 master tz ไม่ซ้ำ              : HEAD med 1,080.96 / 178.17 ms | 789616f med 12.48 ms
  ```
  ผลลัพธ์ฟังก์ชันเป็น `ok` (ไม่ชนเพดานใด) จึงไม่มีอะไรหยุดก่อนทำงานครบ
- **ผลกระทบ:** ต้องล็อกอินผ่าน H2 ก่อน (จึงไม่ใช่ 🔴) และโควตา `busy:import:preview` 20 ครั้ง/10 นาทีต่อบัญชี → ~5–30 วินาที CPU ต่อ 10 นาทีต่อบัญชี บล็อก event loop ของ instance เดียวกันครั้งละ 0.25–1.5 s · ไม่รุนแรงเท่า M1 ของ v1.2 (10 s/คำขอ) แต่เป็นการถดถอย ~30× ที่ PR นี้นำเข้ามาในไฟล์ที่มีหน้าที่กัน DoS และเกินเกณฑ์ `< 100 ms` ของรอบ v1.2/v1.2.1
- **ข้อเสนอการแก้ (เจ้าของ `platform` · แตะเฉพาะ `ics-import.ts` + เทสต์ · เลือกข้อใดข้อหนึ่งหรือรวมกัน):**
  1. **งบรวมระดับไฟล์** ใน `ParseCtx` (เช่น `overrideResolutionsUsed` เพดาน ~`2_000`–`5_000` นับทุก entry ที่ parse ใน `overridesFor`) · เกิน → `{ status: 'too_large' }` → `TOO_LARGE` (fail-closed เหมือนงบอื่น)
  2. **ลดงานซ้ำ:** parse entry ที่มี `Z`/`TZID`/`VALUE=DATE` ครั้งเดียว (ไม่ขึ้นกับ eventTz) · ตีความใหม่ตาม eventTz เฉพาะ entry floating · และ master แบบ timed ใช้แค่ `epochs`/`dates` (ไม่อ่าน `dateFromDateTime` — ดู `:1325-1328`) ส่วน all-day มี eventTz = `defaultTz` เสมอ จึงไม่ต้องฉาย `dateFromDateTime` ต่อ tz ของ master timed
  3. เพิ่ม regression test: ไฟล์ตามขั้นตอนทำซ้ำข้างบน → `TOO_LARGE` หรือเสร็จใน `< 250 ms` (แบบเดียวกับเทสต์ M1 เดิม)

### 🟢 L1 — อีเมลส่วนตัวเต็มของ boss ยังอยู่ใน blob ของ commit `a4e5d47` บน branch นี้
- **ที่:** `a4e5d47` เปลี่ยน `docs/reports/security-public-scan.md` บรรทัด 44 จาก `ieat…@gmail.com` (ฉบับปกปิดบน `main`) เป็นอีเมลเต็ม · `a265c40` (qa) คืนการปกปิดแล้ว — ✅ `git diff 789616f..HEAD -- docs/reports/security-public-scan.md` สุทธิ = ไม่มีความต่าง (เกณฑ์ D3 "ไม่แก้เนื้อหา" ผ่านในผลสุทธิ)
- **ประเมิน:** อีเมลนี้เปิดเผยอยู่แล้วใน metadata ของ 33 commit เก่า (รายงาน public-scan ข้อ L1) จึงไม่ใช่การรั่วใหม่ระดับสูง แต่ถ้า PR ถูก merge แบบ merge commit/rebase ตัว blob ที่มีอีเมลเต็มจะเข้าประวัติ `main` ของ repo public · ✅ ตอนตรวจ branch นี้ยังไม่ถูก push (`git ls-remote --heads origin` มีแค่ `main`)
- **ข้อเสนอ (main):** ก่อน push ให้รวม/ทิ้ง `a4e5d47`+`a265c40` ออกจากประวัติ branch หรือให้ boss ใช้ **Squash and merge** สำหรับ PR นี้ · รายงานฉบับนี้ไม่พิมพ์อีเมลเต็ม

### 🟢 L2 — เดือนอดีตไม่กิน `MAX_TOTAL_EVALUATED_DATES` แล้ว (ข้อสังเกต ไม่ใช่ช่องโหว่)
- **ที่:** `ics-import.ts:997-1001` — สาขา `isStrictlyBeforeCutoff` ตัด `consumeEvaluatedDates(ctx, needed)` ออก นับเฉพาะ `consumeRrulePastMonth` (`:981`)
- **ประเมิน:** 📖 ✅ ปลอดภัย — ต้นทุนต่อเดือนอดีตเป็น O(1) จริง (`maskCache`/`popCache` 28 ช่องต่อ VEVENT, `monthlyDayMask` คำนวณ ≤ 28 ครั้งต่อ VEVENT, เลื่อนเดือนด้วยเลขคณิต ≤ `INTERVAL` 12 รอบ) · งบต่อ VEVENT `MAX_RRULE_STEPS = 2_000` ยังนับทุกเดือน · งบรวม 100,000 เดือน ✅ วัดแล้วกรณีหนักสุด (`INTERVAL=12`) 23 ms · ไม่มี module-level cache ใหม่ (`maskCache` เป็น local ต่อการเรียก) · ไม่ต้องแก้

---

## ผลต่อเกต
| เกต | ผล | หลักฐาน |
|---|---|---|
| **I1: ชุดโจมตี M1 เดิมยัง `TOO_LARGE` และ < 100 ms** | **PASS** | ✅ 500 VEVENT `DTSTART 19000101` median ของ 7 รอบ: `BYDAY=MO..SU COUNT=10000` 8.12 ms · `BYMONTHDAY=1..31` 8.42 ms · `BYDAY=-1MO..-1FR COUNT=7500` 4.29 ms · single-day `COUNT=1500` 4.11 ms · `BYMONTHDAY=31 COUNT=1500` 6.13 ms — ทั้งหมด `TOO_LARGE/events` (max ≤ 13.61 ms) |
| **I1: worst-case ใหม่ / เลี่ยงงบ** | **PASS** | ✅ `BYDAY` ordinal +1..+5×7 (35) 10.83 ms · −1..−5×7 10.12 ms · ผสม ± 7.60 ms · `BYMONTHDAY=-1..-31` 7.19 ms · ผสม ± 7.08 ms · `BYDAY=5SU` (เดือนอดีตเต็มต่อ VEVENT) 5.61 ms · `BYMONTHDAY=31` เริ่มวันที่ 15 6.44 ms · timed `TZID=America/New_York` 5.11 ms → ทั้งหมด `TOO_LARGE` · `INTERVAL=12;BYMONTHDAY=31;COUNT=10000` 23.25 ms → `ok items=500` (ชนเพดาน 500) · WEEKLY/DAILY `COUNT=10000` 10.00 / 4.43 ms (`ok` past=500) · หลาย VEVENT ใช้งบรวมร่วมกันผ่าน `ParseCtx` ต่อคำขอ (📖 `:1394-1398`) — **ยกเว้นเส้นทาง RECURRENCE-ID ดู 🟡 M1** |
| **I1: ไฟล์ปกติจาก L4 + differential** | **PASS** | ✅ differential สุ่ม 4,000 กฎเทียบ `0e61f56` → same=4000 diff=0 ·  `500× MONTHLY;COUNT=60` จาก 2022-01 → HEAD `ok items=500` (789616f `TOO_LARGE` · 0e61f56 `ok items=500`) · `100× COUNT=240` จาก 2010-01 → HEAD `ok items=300` (789616f `TOO_LARGE` · 0e61f56 `ok items=300`) · อีก 3 แบบ (`COUNT=24` 2025, `COUNT=2000` 1990, `INTERVAL=12` 2000) ผลเท่าทุกรุ่น · `JSON.stringify(HEAD) === JSON.stringify(0e61f56)` = `true` ทั้ง 5 ไฟล์ |
| **I2: `Object.hasOwn` ครอบ lookup ด้วยคีย์จากไฟล์** | **PASS** | 📖 `lookupOwn` ใช้ที่ `WINDOWS_TO_IANA` (`:395`), `MAX_INTERVAL` (`:607`), `WEEKDAY_TO_ISO` ทั้ง `WKST` (`:650`) และ `BYDAY` WEEKLY/MONTHLY (`:669`, `:681`) · lookup อื่นด้วยคีย์จากไฟล์เป็น `Map`/`Set` (`WINDOWS_TO_IANA_LOWER`, `RRULE_ALLOWED_KEYS`, `overrideEntriesByUid`, `overrideSetCache`) หรือ `Object.create(null)` (`params` `:293`, `kv` `:588`) · การเลือก property ของ VEVENT เป็น `switch` บน `ALLOWED_PROPS` · ✅ ฟัซซ์ `__proto__`/`constructor`/`toString`/`valueOf`/`hasOwnProperty` (+ตัวพิมพ์ใหญ่) ใน `WKST`, `BYDAY`, `1<key>`, `FREQ`, คีย์ RRULE และ `TZID` → ทุกเคส `skipped.rrule`/`invalid` · `Object.keys(Object.prototype)` = `[]` |
| **I3: tz ของ UNTIL/EXDATE/RECURRENCE-ID ไม่เปิดช่อง crash** | **PASS (ด้านความถูกต้อง/crash)** · ด้าน CPU ดู 🟡 M1 | 📖 `eventTz` มาจาก `resolveIcsTimeZone` (≤ 64 ตัว, `TZID_CHARS`, `isValidTimeZone`) หรือ `'UTC'`/`defaultTz` เสมอ → `toZonedDateTime(…, 'compatible')` / `toZonedDateTimeISO` ไม่ throw · คีย์แคช `` `${eventTz}\n${uid}` `` ไม่ชนกันเพราะทั้ง tz และ UID ไม่มี `\n` (บรรทัดถูก unfold แล้ว) · ✅ ฟัซซ์ 20,000 ไฟล์สุ่ม (TZID 21 แบบรวม `Etc/GMT+12`, `Pacific/Kiritimati`, `Australia/Lord_Howe`, Windows name, `/Asia/Bangkok`, ตัวพิมพ์เล็ก, `+07:00`, 64 ตัวอักษร · เวลา DST gap/fold, 1900/2200, วินาที 60 · UNTIL/EXDATE/RECURRENCE-ID ทุกรูป · defaultTz 4 แบบ) → `threw=0` |
| **UID ไม่หลุด DTO/DB/log** | **PASS** | 📖 UID อยู่เฉพาะ `RawEvent.uid`, `overrideEntriesByUid`, `overrideSetCache` (local ใน `parseIcsToBusy`) · ไม่มี `console.*` ใน `ics-import.ts` · ✅ `tests/busy/ics-import-api.test.ts` (ตรวจ response, `dumpAllTables`, spy console) ผ่าน |
| **I4: เทสต์ H2 raw body ทดสอบจริง** | **PASS** | 📖 `Client.req` ส่ง `rawBody` เป็น body ของ `Request` จริงเข้า handler จาก manifest (`tests/auth/harness.ts:104-110`) ไม่ mock route · ถ้าด่าน H2 (`route.ts:283-312`) ไม่ทำงาน `readJsonBody` จะ `JSON.parse("{broken-json…")` แล้วโยน `VALIDATION INVALID_JSON` (`route.ts:221-225`) → 400 ไม่ใช่ 401/401/403 → เทสต์จับได้ · ขนาด 70 KB > `MAX_BODY_BYTES` 64 KB · ✅ เทสต์ผ่าน |
| **W1/W3: ไม่รันคำสั่งจาก input ภายนอก / ไม่ลดเกตบน CI** | **PASS** | 📖 `spawnSync`/`execFileSync(process.execPath, [TSX_CLI, SCRIPT, …argv])` — อาร์เรย์อาร์กิวเมนต์ ไม่ผ่าน shell · `TSX_CLI` = `createRequire(…).resolve('tsx/cli')` จาก `node_modules` · argv เป็นค่าคงที่ในเทสต์ · `vitest.config.ts` ปรับ `maxWorkers`/timeout เฉพาะ `win32 && !CI` · CI รันบน Linux และตั้ง `CI: 'true'` ระดับ workflow (`.github/workflows/ci.yml:43`) → CI ได้ค่าเดิม · ไม่มี `retries` |
| **D3: `security-public-scan.md` ไม่มีความลับ** | **PASS** (ดู 🟢 L1 เรื่องประวัติ) | ✅ grep รูปแบบ JWT/`ghp_`/`github_pat_`/`libsql://`/hex ≥ 32/base64 ≥ 40/`@gmail.com` ในไฟล์ → พบเฉพาะ `ieat…@gmail.com` (ปกปิด) 2 บรรทัด · diff สุทธิ vs `main` = ว่าง |
| **ความลับใน diff ทั้งหมด** | **PASS** | ✅ grep บรรทัด `+` ของ `git diff 789616f..HEAD` หา JWT/`ghp_`/`github_pat_`/`gho_`/private key/`libsql://…turso`/`TOKEN=`/`SECRET=`/`PEPPER…=`/`@gmail`/`AKIA…`/`sk-…` → 0 · `TURSO_TOKEN = 'turso-token-should-never-print-9f3a'` เป็นค่าหลอกในเทสต์เดิม (ไม่อยู่ในบรรทัดที่เพิ่ม) · author/committer ทุก commit = role + noreply · ไม่มี migration / env ใหม่ |
| **RBAC / H2 / CSRF / เทสต์ security เดิม** | **PASS** | ✅ ชุดเทสต์ด้านล่างผ่านครบ |

---

## คำสั่งที่รันเอง + ผลจริง (HEAD `a265c40`)
```
$ npm run -s lint ; npm run -s typecheck
→ lint=0 · tc=0

$ npx vitest run tests/calendar/ics-import.test.ts tests/calendar/ics-tzid-guard.test.ts tests/calendar/zone-cache.test.ts tests/busy/ics-import-api.test.ts tests/busy/calendar-visibility.test.ts tests/auth/must-change-pin.test.ts tests/security tests/rbac/matrix.test.ts tests/platform/manifest.test.ts --reporter=agent
 Test Files  17 passed (17)
      Tests  2738 passed | 1 skipped (2739)
   Duration  92.40s

$ npx vitest run tests/release/release.test.ts tests/ops/admin-reset-pin-script.test.ts tests/ops/pepper-fingerprint-script.test.ts tests/ops/manual-delete-sql.test.ts tests/ops/docs-sync.test.ts --reporter=agent
 Test Files  5 passed (5)
      Tests  73 passed (73)
   Duration  18.88s
   (รวม 2 ข้อ CLI ของ release.test.ts ที่เคยล้ม ENOENT บน Windows — ผ่านแล้วในเครื่องนี้)

$ git archive {HEAD,789616f,0e61f56} src/lib/calendar | tar -x -C <scratch>/v/<rev>   (+ junction node_modules)
$ node node_modules/tsx/dist/cli.mjs <scratch>/sec121.mts <scratch>
→ ชุดโจมตี I1 + ไฟล์ปกติ L4 (ตัวเลขในตารางเกต) · R1–R3/E1 (🟡 M1)
$ node node_modules/tsx/dist/cli.mjs <scratch>/cmp.mts <scratch>
→ R1–R3, E1 เทียบ 789616f vs HEAD (E1 = 140× 200 EXDATE;TZID 469,635 B: 789616f 151.36 ms · HEAD 212.42 ms — ใกล้เคียงเดิม เป็นเส้นทางที่ยอมรับแล้วใน v1.2)
$ node node_modules/tsx/dist/cli.mjs <scratch>/rid.mts <scratch> <rev> <variant>   (×6 process ใหม่)
→ ตัวเลข 🟡 M1
$ node node_modules/tsx/dist/cli.mjs <scratch>/fuzz121.mts <scratch>
→ all prototype-key cases -> skipped (rrule/invalid) · Object.prototype polluted keys: [] · I3 fuzz: cases=20000 threw=0 ok=20000
$ node node_modules/tsx/dist/cli.mjs <scratch>/diff121.mts <scratch>
→ differential HEAD vs 0e61f56: same=4000 diff=0   (สุ่ม 4,000 กฎ 1 VEVENT · DAILY/WEEKLY/MONTHLY · BYDAY มี/ไม่มี ordinal ± · BYMONTHDAY ± · INTERVAL 1–4 · COUNT ≤ 3000 / UNTIL / ไม่มีจุดจบ · DTSTART 1990–2027 แบบ all-day/floating/UTC — เว้นกรณี TZID ที่ I3 ตั้งใจเปลี่ยนผล)
```

## สิ่งที่ตรวจไม่ได้
- ไม่ได้รัน `npm test` ทั้งชุด, `npm run build` และ Playwright E2E ในเครื่องนี้ (นอกขอบเขต security ของรอบ · ใช้ผล `qa` + CI)
- ตัวเลขเวลาวัดบนเครื่องที่มีโหลดจาก agent อื่น ~50% — ค่า absolute บน Vercel อาจต่าง แต่สัดส่วน HEAD/ฐาน (~30× สำหรับ M1) วัดซ้ำได้ใน process ใหม่ทุกครั้ง
