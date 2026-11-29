# Security review — v1.2.1 เก็บงานค้างหลัง v1.2.0 (`fix/v1.2.1-cleanup`)

- ผู้ตรวจ: `security` (อิสระ · Claude Code subagent · Claude Opus 5.5 — คนละ agent กับผู้ทำ `platform` / `test` / `ops`)
- ขอบเขต: 2026-11-29 · branch `fix/v1.2.1-cleanup` · รอบ 1 ตรวจ HEAD เดิม `a265c40` (ก่อน main เขียนประวัติใหม่) · รอบ 2 ตรวจ HEAD `1566c93` (โค้ดแก้ M1 = `b752fc3` · ics commit หลังเขียนประวัติใหม่ = `1241d91` / `7e9d028`) · **รอบ 3 ตรวจ HEAD `72ca16e`** (แก้ 🟢 L3) (ฐาน `main` = `789616f`) · ช่วง `git diff 789616f..HEAD` · เทียบ [V1_2_1_CONTRACT](../contracts/V1_2_1_CONTRACT.md) I1–I4, W1–W3, D3 + [security-v1.2.md](security-v1.2.md) M1/L3/L4 + กฎเหล็ก `CLAUDE.md` ข้อ 6–9
- วิธี: อ่านโค้ดจริง `src/lib/calendar/ics-import.ts` (รอบ 1: commit `020a0a7`, `6ba7c07` = `1241d91`, `7e9d028` หลังเขียนประวัติใหม่ · รอบ 2: `b752fc3`), `src/app/api/_lib/route.ts` (H2), `src/lib/calendar/zone.ts`, เทสต์ที่แตะ, `vitest.config.ts`, `.github/workflows/ci.yml` · ดึง `src/lib/calendar` ของ `HEAD`, `789616f`, `0e61f56` ด้วย `git archive` ไปไว้นอก repo (scratch) แล้วเขียนสคริปต์วัด/ฟัซซ์เทียบสามรุ่น · ไม่แก้ `src/`/`tests/`/config
- เครื่อง: Windows 11 · Intel i5-13600KF (20 logical cores) · Node `v26.13.0` · **มี agent อื่นใช้ CPU พร้อมกัน** — `Win32_Processor.LoadPercentage` ตอนวัด = 48–51% · ตัวเลขเวลาจึงแกว่งระหว่างรอบ (รายงานทุกรอบที่วัดได้ ไม่เลือกเฉพาะตัวดี)
- ✅ = ยืนยันด้วยการรันจริง · 📖 = ยืนยันจากการอ่านโค้ด · ❓ = ยืนยันไม่ได้
- ระดับ: 🔴 ร้ายแรง (ต้องแก้) · 🟡 กลาง · 🟢 ต่ำ/ข้อสังเกต

## สรุป
| ระดับ | จำนวน |
|---|---|
| 🔴 | 0 |
| 🟡 | 0 (M1 แก้แล้วใน `b752fc3` — ✅ ตรวจซ้ำรอบ 2) |
| 🟢 | 1 เปิดเป็นข้อสังเกต (L2 งบเดือนอดีต) · L1 ปิดแล้ว · L3 ปิดแล้วใน `72ca16e` (✅ ตรวจซ้ำรอบ 3 · เหลือส่วนต่าง ~1.2–1.3× เฉพาะเคสแย่สุด ต่ำกว่า 100 ms) |

**Verdict รอบ 3 (HEAD `72ca16e`): ผ่านแบบมีข้อสังเกต (PASS with observations)** — 🟢 L3 ปิดแล้ว: ผลตรงกับรอบ 2 ทุกไบต์ (differential 6,000 + 3,000 ไฟล์) · เวลาของเคสแย่สุดกลับมาใกล้ฐาน `789616f` · แคชใหม่ผูกกับคำขอเดียวและมีขนาดจำกัด · `isoDateFromEpochDay` ถูกทุกวันในช่วงที่รับ · ชุด M1 ยัง `TOO_LARGE` ครบ · ฟัซซ์ threw=0 — ดู "ตรวจซ้ำรอบ 3 (L3)" · ข้อสังเกตที่ยังเปิด: L2 เท่านั้น

~~**Verdict รอบ 2 (HEAD `1566c93`): ผ่านแบบมีข้อสังเกต (PASS with observations)**~~ — 🟡 M1 ปิดแล้ว: ไฟล์โจมตีรอบ 1 ทุกแบบได้ `TOO_LARGE` median 2.5–8.3 ms (เดิม 200–1,480 ms) · ลองเลี่ยงงบ 20 แบบ (หลาย UID, ผสม floating/Z, Z/TZID/DATE ล้วน, master ทั้งวัน, timed+ทั้งวันปน, ขอบงบ 10/11 tz, override ที่เป็น master เอง) median ≤ 8.6 ms ทุกแบบ · ไฟล์ปกติไม่ชนงบ (differential 3,000 ไฟล์มี RECURRENCE-ID/EXDATE ผลเท่ารุ่นก่อนแก้ทุกไบต์ · `TOO_LARGE` = 0) · L1 ปิดแล้ว (ไม่มีอีเมลเต็มในช่วง `789616f..HEAD`) · ข้อสังเกตใหม่ 🟢 L3 ไม่บล็อก — ดู "ตรวจซ้ำรอบ 2"

~~**Verdict รอบ 1: FAIL (ไม่ผ่าน)**~~ — ติดประเด็นเดียว **🟡 M1**: การแก้ I3 (`6ba7c07`) เปลี่ยนการสร้างชุด `RECURRENCE-ID` จาก "ครั้งเดียวต่อ UID" เป็น "ครั้งละคู่ (eventTz, UID)" โดยไม่มีงบรวมระดับไฟล์ → ไฟล์ ~65 KB (1 UID × 200 `RECURRENCE-ID` + 300 master `TZID` ไม่ซ้ำกัน) ใช้ CPU แบบ synchronous **~225–250 ms ต่อคำขอเมื่อวัดเดี่ยว และ 200–1,480 ms เมื่อเครื่องมีโหลด** เทียบรุ่นฐาน `789616f` ที่ **~8–16 ms** (ช้าลง ~30×) ซึ่งเกินเพดาน `< 100 ms` ที่ใช้เป็นเกณฑ์ DoS ของ ICS · แก้ได้ในไม่กี่บรรทัดใน `ics-import.ts` (ข้อเสนอด้านล่าง) แล้วส่งตรวจซ้ำเฉพาะจุดได้ทันที
ส่วนอื่นผ่านครบ: I1 (ชุดโจมตี M1 เดิม 5 แบบ + worst-case ใหม่ 10 แบบได้ `TOO_LARGE` median 4–11 ms · ไฟล์ปกติ L4 ผ่าน `ok` ผลตรง `0e61f56` ทุกไบต์), I2 (`lookupOwn` ครอบทุก lookup ที่ใช้คีย์จากไฟล์ · ฟัซซ์คีย์ prototype ไม่หลุด), I3 (ฟัซซ์ TZID แปลก 20,000 เคส ไม่ throw), UID ไม่หลุด, I4 ทดสอบจริงผ่าน route จริง, W1/W3 ไม่รันคำสั่งจาก input และไม่ลดเกตบน CI, `security-public-scan.md` สุทธิไม่ต่างจาก `main` และไม่มีค่าความลับ, ไม่พบความลับใน diff

---

## ข้อพบ

### ~~🟡 M1~~ ✅ แก้แล้ว `b752fc3` (ตรวจซ้ำรอบ 2) · (ใหม่ · จาก I3) — `RECURRENCE-ID` ถูกตีความ/ฉายใหม่ทุกคู่ (eventTz, UID) โดยไม่มีงบรวม → ไฟล์ ~65 KB ใช้ CPU ~0.25–1.5 s/คำขอ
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

### ~~🟢 L1~~ ✅ ปิดแล้ว (ตรวจซ้ำรอบ 2) — อีเมลส่วนตัวเต็มของ boss ยังอยู่ใน blob ของ commit `a4e5d47` บน branch นี้ (รอบ 1)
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
| **I1: worst-case ใหม่ / เลี่ยงงบ** | **PASS** (รอบ 2 ยืนยันซ้ำบน `1566c93` · ตัวเลขใน "ตรวจซ้ำรอบ 2") | ✅ `BYDAY` ordinal +1..+5×7 (35) 10.83 ms · −1..−5×7 10.12 ms · ผสม ± 7.60 ms · `BYMONTHDAY=-1..-31` 7.19 ms · ผสม ± 7.08 ms · `BYDAY=5SU` (เดือนอดีตเต็มต่อ VEVENT) 5.61 ms · `BYMONTHDAY=31` เริ่มวันที่ 15 6.44 ms · timed `TZID=America/New_York` 5.11 ms → ทั้งหมด `TOO_LARGE` · `INTERVAL=12;BYMONTHDAY=31;COUNT=10000` 23.25 ms → `ok items=500` (ชนเพดาน 500) · WEEKLY/DAILY `COUNT=10000` 10.00 / 4.43 ms (`ok` past=500) · หลาย VEVENT ใช้งบรวมร่วมกันผ่าน `ParseCtx` ต่อคำขอ (📖 `:1394-1398`) — ~~ยกเว้นเส้นทาง RECURRENCE-ID ดู 🟡 M1~~ → รอบ 2: มีงบ `MAX_TOTAL_OVERRIDE_RESOLUTIONS` แล้ว |
| **I1: ไฟล์ปกติจาก L4 + differential** | **PASS** | ✅ differential สุ่ม 4,000 กฎเทียบ `0e61f56` → same=4000 diff=0 ·  `500× MONTHLY;COUNT=60` จาก 2022-01 → HEAD `ok items=500` (789616f `TOO_LARGE` · 0e61f56 `ok items=500`) · `100× COUNT=240` จาก 2010-01 → HEAD `ok items=300` (789616f `TOO_LARGE` · 0e61f56 `ok items=300`) · อีก 3 แบบ (`COUNT=24` 2025, `COUNT=2000` 1990, `INTERVAL=12` 2000) ผลเท่าทุกรุ่น · `JSON.stringify(HEAD) === JSON.stringify(0e61f56)` = `true` ทั้ง 5 ไฟล์ |
| **I2: `Object.hasOwn` ครอบ lookup ด้วยคีย์จากไฟล์** | **PASS** | 📖 `lookupOwn` ใช้ที่ `WINDOWS_TO_IANA` (`:395`), `MAX_INTERVAL` (`:607`), `WEEKDAY_TO_ISO` ทั้ง `WKST` (`:650`) และ `BYDAY` WEEKLY/MONTHLY (`:669`, `:681`) · lookup อื่นด้วยคีย์จากไฟล์เป็น `Map`/`Set` (`WINDOWS_TO_IANA_LOWER`, `RRULE_ALLOWED_KEYS`, `overrideEntriesByUid`, `overrideSetCache`) หรือ `Object.create(null)` (`params` `:293`, `kv` `:588`) · การเลือก property ของ VEVENT เป็น `switch` บน `ALLOWED_PROPS` · ✅ ฟัซซ์ `__proto__`/`constructor`/`toString`/`valueOf`/`hasOwnProperty` (+ตัวพิมพ์ใหญ่) ใน `WKST`, `BYDAY`, `1<key>`, `FREQ`, คีย์ RRULE และ `TZID` → ทุกเคส `skipped.rrule`/`invalid` · `Object.keys(Object.prototype)` = `[]` |
| **I3: tz ของ UNTIL/EXDATE/RECURRENCE-ID ไม่เปิดช่อง crash** | **PASS** (รอบ 2: ด้าน CPU ปิด M1 แล้ว · ฟัซซ์ซ้ำ 20,000 เคส threw=0 · รอบ 3: 🟢 L3 ปิดแล้ว ฟัซซ์ 20,000 เคส threw=0 · differential 6,000 ไฟล์ diff=0) | 📖 `eventTz` มาจาก `resolveIcsTimeZone` (≤ 64 ตัว, `TZID_CHARS`, `isValidTimeZone`) หรือ `'UTC'`/`defaultTz` เสมอ → `toZonedDateTime(…, 'compatible')` / `toZonedDateTimeISO` ไม่ throw · คีย์แคช `` `${eventTz}\n${uid}` `` ไม่ชนกันเพราะทั้ง tz และ UID ไม่มี `\n` (บรรทัดถูก unfold แล้ว) · ✅ ฟัซซ์ 20,000 ไฟล์สุ่ม (TZID 21 แบบรวม `Etc/GMT+12`, `Pacific/Kiritimati`, `Australia/Lord_Howe`, Windows name, `/Asia/Bangkok`, ตัวพิมพ์เล็ก, `+07:00`, 64 ตัวอักษร · เวลา DST gap/fold, 1900/2200, วินาที 60 · UNTIL/EXDATE/RECURRENCE-ID ทุกรูป · defaultTz 4 แบบ) → `threw=0` |
| **UID ไม่หลุด DTO/DB/log** | **PASS** | 📖 UID อยู่เฉพาะ `RawEvent.uid`, `overrideEntriesByUid`, `overrideSetCache` (local ใน `parseIcsToBusy`) · ไม่มี `console.*` ใน `ics-import.ts` · ✅ `tests/busy/ics-import-api.test.ts` (ตรวจ response, `dumpAllTables`, spy console) ผ่าน |
| **I4: เทสต์ H2 raw body ทดสอบจริง** | **PASS** | 📖 `Client.req` ส่ง `rawBody` เป็น body ของ `Request` จริงเข้า handler จาก manifest (`tests/auth/harness.ts:104-110`) ไม่ mock route · ถ้าด่าน H2 (`route.ts:283-312`) ไม่ทำงาน `readJsonBody` จะ `JSON.parse("{broken-json…")` แล้วโยน `VALIDATION INVALID_JSON` (`route.ts:221-225`) → 400 ไม่ใช่ 401/401/403 → เทสต์จับได้ · ขนาด 70 KB > `MAX_BODY_BYTES` 64 KB · ✅ เทสต์ผ่าน |
| **W1/W3: ไม่รันคำสั่งจาก input ภายนอก / ไม่ลดเกตบน CI** | **PASS** | 📖 `spawnSync`/`execFileSync(process.execPath, [TSX_CLI, SCRIPT, …argv])` — อาร์เรย์อาร์กิวเมนต์ ไม่ผ่าน shell · `TSX_CLI` = `createRequire(…).resolve('tsx/cli')` จาก `node_modules` · argv เป็นค่าคงที่ในเทสต์ · `vitest.config.ts` ปรับ `maxWorkers`/timeout เฉพาะ `win32 && !CI` · CI รันบน Linux และตั้ง `CI: 'true'` ระดับ workflow (`.github/workflows/ci.yml:43`) → CI ได้ค่าเดิม · ไม่มี `retries` |
| **D3: `security-public-scan.md` ไม่มีความลับ** | **PASS** (รอบ 2: L1 ปิด — ประวัติ branch ไม่มีอีเมลเต็มแล้ว) | ✅ grep รูปแบบ JWT/`ghp_`/`github_pat_`/`libsql://`/hex ≥ 32/base64 ≥ 40/`@gmail.com` ในไฟล์ → พบเฉพาะ `ieat…@gmail.com` (ปกปิด) 2 บรรทัด · diff สุทธิ vs `main` = ว่าง |
| **ความลับใน diff ทั้งหมด** | **PASS** | ✅ grep บรรทัด `+` ของ `git diff 789616f..HEAD` หา JWT/`ghp_`/`github_pat_`/`gho_`/private key/`libsql://…turso`/`TOKEN=`/`SECRET=`/`PEPPER…=`/`@gmail`/`AKIA…`/`sk-…` → 0 · `TURSO_TOKEN = 'turso-token-should-never-print-9f3a'` เป็นค่าหลอกในเทสต์เดิม (ไม่อยู่ในบรรทัดที่เพิ่ม) · author/committer ทุก commit = role + noreply · ไม่มี migration / env ใหม่ |
| **RBAC / H2 / CSRF / เทสต์ security เดิม** | **PASS** | ✅ ชุดเทสต์ด้านล่างผ่านครบ |

---

## คำสั่งที่รันเอง + ผลจริง รอบ 1 (HEAD เดิม `a265c40`)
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

---

## ตรวจซ้ำรอบ 2 (HEAD `1566c93` · โค้ดแก้ `b752fc3`)
วันที่ 2026-11-29 · ผู้ตรวจ `security` (คนละ agent กับ `platform`) · `git diff --stat b752fc3 1566c93` = เอกสารล้วน (`CHANGELOG.md`, `docs/NEXT_PHASE.md`, `docs/adr/0017-ics-import.md`, `docs/team/HANDOFF.md`, `docs/team/PROGRESS.md`) → `src/` ของ HEAD = `b752fc3` · ดึง `src/lib/calendar` ของ HEAD ใหม่ด้วย `git archive` (เทียบกับ working tree แบบไม่สน CR = เหมือนกัน) และของ `951e522` (= โค้ดก่อนแก้ M1 · เรียก "pre") ไว้นอก repo · โหลด CPU ตอนวัด 2–28% (ต่ำกว่ารอบ 1)

### 1) การแก้ M1 — อ่านโค้ด 📖
- `ics-import.ts:42` `MAX_TOTAL_OVERRIDE_RESOLUTIONS = 2_000` · `:1558-1576` เฟส 2 parse `RECURRENCE-ID` ครั้งเดียวต่อ VEVENT แยก `dates` (VALUE=DATE) / `epochs` (Z, TZID) / `floating` (`PlainDateTime`) · เพดาน 200 ต่อ UID เดิม
- `:1578-1581` `consumeOverrideResolutions` บวกก่อนแล้วเทียบ · เรียก**ก่อน**ลูปแปลง Temporal ทั้งสองสาขา (`:1597`, `:1616`) → เกินงบไม่ทำงานจริงเลย · ตัวนับไม่ถูกคืน → การเรียกครั้งถัดไปก็ `too_large`
- `:1585-1628` timed: แปลงเฉพาะ floating ต่อคู่ (eventTz, UID) ด้วยแคช · ไม่มี floating → ชุดว่าง ไม่หักงบ ไม่ทำงาน (ค่า Z/TZID/DATE ใช้ `Set` ร่วม O(1)) · all-day: eventTz = `defaultTz` เสมอ (`:1297`) จึงฉาย ≤ 1 ครั้งต่อ UID
- `:1306` `'too_large'` → `{ status: 'too_large' }` → `:1645` คืน `TOO_LARGE` ทั้งไฟล์ (fail-closed เหมือนงบอื่น) · `:749-760` master timed ไม่ฉาย `dateFromDateTime` ของ EXDATE แล้ว (`projectTz = null`)
- งานรวมสูงสุดที่ผ่านงบได้ = 2,000 การแปลง floating + parse เฟส 2 ≤ 500 ค่า → ขอบบนคงที่ไม่ขึ้นกับจำนวน tz/master

### 2) ไฟล์โจมตีรอบ 1 ✅
```
$ node node_modules/tsx/dist/cli.mjs <scratch>/rid.mts <scratch> <rev> <variant>   (process ใหม่ทุกครั้ง · 7 รอบ)
789616f y2020       (65309 B): cold=14.7 ms median=9.0 ms -> ok items=0
HEAD    y2020       (65309 B): cold=7.8 ms  median=4.0 ms -> TOO_LARGE
789616f y1900       (65309 B): cold=12.4 ms median=7.6 ms -> ok items=0
HEAD    y1900       (65309 B): cold=8.4 ms  median=4.1 ms -> TOO_LARGE
789616f spreadYears (65309 B): cold=13.4 ms median=8.4 ms -> ok items=0
HEAD    spreadYears (65309 B): cold=9.2 ms  median=4.8 ms -> TOO_LARGE
$ node node_modules/tsx/dist/cli.mjs <scratch>/sec121.mts <scratch>   (R1–R3, E1)
R1 200 RID;TZID + 300 master tz ไม่ซ้ำ    : med=5.11 ms  -> ok items=0 (ค่า TZID ไม่หักงบ · ไม่ทำงานซ้ำ)
R2 200 RID floating + 300 master tz ไม่ซ้ำ : med=2.50 ms  -> TOO_LARGE/events
R3 2 UID × 200 override + 100 master       : med=8.33 ms  -> TOO_LARGE/events
E1 140× 200 EXDATE;TZID (469,635 B)       : med=51.83 ms -> ok   (รอบ 1: 212.42 ms)
```

### 3) พยายามเลี่ยงงบใหม่ ✅ (`byp.mts` · median ของ 11 รอบ · pre = `951e522` ก่อนแก้)
| แบบ | HEAD median | ผล HEAD | pre median | 789616f median |
|---|---|---|---|---|
| B1 หลาย UID: 10 UID × 20 floating + 30 master/UID tz ไม่ซ้ำ | 5.16 ms | `TOO_LARGE` | 26.04 ms | 6.92 ms |
| B1 20 UID × 10 floating + 15 master/UID | 6.09 ms | `TOO_LARGE` | 13.99 ms | 6.17 ms |
| B1 50 UID × 4 / 100 UID × 2 / 250 UID × 1 (ใต้งบ) | 6.66 / 6.18 / 5.25 ms | `ok` | 9.74 / 7.38 / 5.97 ms | 5.68 / 5.65 / 5.14 ms |
| B3 1 UID 100 floating + 100 Z + 300 master tz ไม่ซ้ำ | 2.52 ms | `TOO_LARGE` | 188.33 ms | 4.48 ms |
| B3b 200 RID Z / TZID / VALUE=DATE ล้วน + 300 master tz ไม่ซ้ำ (เส้นทางไม่หักงบ) | 4.81 / 4.40 / 4.11 ms | `ok` | 188.01 / 214.58 / 53.78 ms | 5.19 / 4.40 / 3.99 ms |
| B4a 200 RID TZID + 300 master ทั้งวัน UID เดียว | 8.79 ms (in-process แรก) | `ok` | 10.51 ms | 8.52 ms |
| B4b 250 UID × (1 RID Z + 1 master ทั้งวัน) | 7.66 ms (in-process แรก) | `ok` | 8.05 ms | 6.36 ms |
| B5 200 floating + 150 timed tz + 150 ทั้งวัน UID เดียว | 2.22 ms | `TOO_LARGE` | 96.89 ms | 3.80 ms |
| B6b ขอบงบ 200 floating × 10 tz (= 2,000 พอดี) / × 11 tz | 1.80 / 1.75 ms | `ok` / `TOO_LARGE` | 5.44 / 5.98 ms | 0.80 / 0.77 ms |
| B7 250 VEVENT ที่มีทั้ง RID floating + RRULE (tz ไม่ซ้ำ UID เดียว) | 0.70 ms | `ok` (skipped.rrule) | 0.92 ms | 0.84 ms |
| B8 500 RID TZID ไม่ซ้ำ (งานเฟส 2 ล้วน) | 1.55 ms | `ok` | 1.73 ms | 1.83 ms |
| B2 EXDATE แทน RID: ~150 master timed tz ไม่ซ้ำ × 200 EXDATE floating / TZID / Z (~521 KB) | 55.2 / 54.1 / 46.9 ms (process ใหม่ `ex1.mts`) | `ok` | — | 71.2 / 71.8 / 63.3 ms |
| B2 EXDATE: ~150 master **ทั้งวัน** × 200 EXDATE floating / TZID / Z (~521 KB) | 102.2 / 100.8 / 91.5 ms | `ok` | — | 71.3 / 73.1 / 64.3 ms → ดู 🟢 L3 |
- งบหักก่อนทำงานจริง: B6b × 11 tz ใช้ 1.75 ms (≈ × 10 tz ที่ทำครบ) และ B3/B5 `TOO_LARGE` ใน ≤ 2.5 ms ✅ · EXDATE อยู่นอกงบนี้แต่มีเพดาน 200/VEVENT × ขนาดไฟล์ 512 KB (เส้นทางเดิมของ v1.2) และสำหรับ master timed **เร็วขึ้น**กว่าฐาน (ตัดการฉายวัน)
- ชุดโจมตี M1 ของ v1.2 + worst-case รอบ 1 (`sec121.mts`) ✅ ยัง `TOO_LARGE` ทั้งหมด: M1-1..5 median 3.82–8.44 ms · N1–N5, N7–N9 4.93–13.27 ms · N6 22.49 ms (`ok items=500`) · W1/W2 11.41 / 4.90 ms (`ok` past=500)
- ไฟล์ปกติ L4 ✅ a–e ผล `ok` เท่ารอบ 1 และ `JSON.stringify(HEAD) === JSON.stringify(0e61f56)` = `true` ทั้ง 5 ไฟล์ · differential RRULE สุ่ม 4,000 กฎเทียบ `0e61f56` → same=4000 diff=0
- **ไฟล์ปกติที่มี RECURRENCE-ID ไม่ชนงบ** ✅ differential 3,000 ไฟล์สุ่ม (1–20 ซีรีส์ · master ต่อ UID เดียวแบบ RFC 5545 · DTSTART ทั้งวัน/TZID 8 แบบ/Z/floating · 0–5 RECURRENCE-ID ต่อ UID แบบ DATE/Z/TZID/floating ± CANCELLED · EXDATE 0–2 ค่าหลายรูป) เทียบ pre (`951e522`) → **same=3000 diff=0 · HEAD `TOO_LARGE` = 0** · 📖 ไฟล์ที่ 1 UID มี master เดียว: ทุก override ถูกนับ ≤ 1 ครั้ง (timed นับเฉพาะ floating · ทั้งวันนับครั้งเดียวต่อ UID) → รวม ≤ จำนวน VEVENT ≤ 500 < 2,000 · ไฟล์ที่จะชนงบต้องมี UID เดียวกันหลาย master ต่าง tz ≥ 11 ตัว (ผิด RFC 5545 · fail-closed `TOO_LARGE` ยอมรับได้)

### ~~🟢 L3~~ ✅ แก้แล้ว `72ca16e` (ตรวจซ้ำรอบ 3) · (ใหม่ · ข้อสังเกต ไม่บล็อก) — EXDATE ของ master ทั้งวันช้าขึ้น ~1.4× ที่ไฟล์ขนาดเพดาน
- **ที่:** `ics-import.ts:749-760` + `:1302` — master ทั้งวัน (`projectDates = true`) ฉาย EXDATE datetime ทุกค่าผ่าน `Temporal.Instant…toZonedDateTimeISO(eventTz)` (I3 · `1241d91`/`7e9d028`) แทน `plainDateTime.toPlainDate()` ของฐาน
- **วัด ✅ (`ex1.mts` · process ใหม่ทุกครั้ง · 11 รอบ · ทำ 2 ครั้ง):** ~150 master ทั้งวัน × 200 EXDATE (~521 KB ≈ เพดาน 512 KB) → HEAD median 100.3 / 102.2 ms (floating), 105.3 / 100.8 ms (TZID), 92.0 / 91.5 ms (Z) เทียบ `789616f` 70.4 / 71.3, 72.6 / 73.1, 64.6 / 64.3 ms · ในชุดรวมที่รันหลายไฟล์ใหญ่ใน process เดียวเคยแกว่งถึง 250–470 ms ทั้ง HEAD และฐาน (GC/โหลดเครื่อง · ไม่ใช้เป็นตัวเลขหลัก)
- **ประเมิน:** เป็นงานเชิงเส้นตามขนาดไฟล์ (ไม่มีการคูณแบบ M1) จำกัดด้วย `MAX_EXDATES_PER_EVENT = 200` และ `ICS_IMPORT_MAX_BYTES` · ต้องล็อกอิน + โควตา 20 ครั้ง/10 นาที · อยู่ระดับเดียวกับเส้นทาง EXDATE ที่ยอมรับใน v1.2 (E1) → ไม่บล็อก · **ข้อเสนอ (ไม่บังคับ · platform รอบหน้า):** ค่า EXDATE ที่มี `TZID` เดียวกับ `defaultTz` หรือ floating ของ master ทั้งวัน ใช้ `plainDateTime.toPlainDate()` ได้เลยโดยไม่ต้องผ่าน Instant (ผลเท่ากัน) จะได้ต้นทุนเท่าฐาน

### 4) L1 อีเมล ✅ ปิดแล้ว
```
$ git log -p 789616f..HEAD | grep -c "<อีเมลเต็ม>"          → 0
$ git grep -c "<อีเมลเต็ม>" HEAD -- . ; git grep … 789616f   → ไม่พบ (exit 1 ทั้งคู่)
$ git for-each-ref --contains a4e5d47                       → ว่าง (ไม่มี ref ใดชี้ถึง · เหลือเป็น object ค้างในเครื่องเท่านั้น ไม่ถูก push)
$ git log --format='%an <%ae> | %cn <%ce>' 789616f..HEAD    → 16 commit · author/committer ทุกตัวเป็น noreply
$ git ls-remote --heads origin                               → มีแค่ refs/heads/main (branch นี้ยังไม่ถูก push)
```

### 5) คำสั่งที่รันเอง + ผลจริง (HEAD `1566c93`)
```
$ npm run -s lint ; npm run -s typecheck
→ lint=0 · tc=0
$ npx vitest run tests/calendar/ics-import.test.ts tests/calendar/ics-tzid-guard.test.ts tests/calendar/zone-cache.test.ts tests/busy/ics-import-api.test.ts tests/busy/calendar-visibility.test.ts tests/security tests/rbac/matrix.test.ts tests/platform/manifest.test.ts --reporter=agent
 Test Files  16 passed (16)
      Tests  2708 passed | 1 skipped (2709)
   Duration  57.94s
   (รวม describe "v1.2.1 security M1 — RECURRENCE-ID × eventTz …" ที่ tests/calendar/ics-import.test.ts:1278)
$ node node_modules/tsx/dist/cli.mjs <scratch>/fuzz121.mts <scratch>
→ all prototype-key cases -> skipped (rrule/invalid) · Object.prototype polluted keys: [] · I3 fuzz: cases=20000 threw=0 ok=20000
$ node node_modules/tsx/dist/cli.mjs <scratch>/diff121.mts <scratch>
→ differential HEAD vs 0e61f56: same=4000 diff=0
$ node node_modules/tsx/dist/cli.mjs <scratch>/byp.mts <scratch> [filter] 11
→ ตาราง (3) · differential HEAD vs pre-fix: same=3000 diff=0 headTooLarge=0
$ node node_modules/tsx/dist/cli.mjs <scratch>/ex1.mts <scratch> {789616f,HEAD} {floating,tzid,z} [timed]   (×2 ต่อคู่ · process ใหม่)
→ ตัวเลข B2 / 🟢 L3
```

### สิ่งที่ตรวจไม่ได้ (รอบ 2)
- ไม่ได้รัน `npm test` ทั้งชุด, `npm run build`, Playwright E2E (ใช้ผล `qa` + CI) · ไม่ได้รันชุด `tests/auth/must-change-pin.test.ts` และ `tests/release`/`tests/ops` ซ้ำ เพราะ `b752fc3..1566c93` ไม่แตะไฟล์ที่เกี่ยว (แตะเฉพาะ `ics-import.ts` + เทสต์ + เอกสาร)
- ตัวเลขเวลาวัดบน Windows ที่มี agent อื่นทำงาน (โหลด 2–28%) · ค่า absolute บน Vercel อาจต่าง

## ตรวจซ้ำรอบ 3 (L3) (HEAD `72ca16e`)
วันที่ 2026-11-29 · ผู้ตรวจ `security` (คนละ agent กับ `platform`) · `git diff --stat 1566c93 HEAD` = `src/lib/calendar/ics-import.ts`, `tests/calendar/ics-import.test.ts`, รายงานนี้ · ใช้ `git archive 72ca16e src/lib/calendar` ไปไว้นอก repo (`R3`) เทียบกับ working tree แบบไม่สน CR = เหมือนกัน · ฐาน = `789616f` · รอบ 2 = `1566c93` · **ตอนวัดมี `qa` รัน `npm test` พร้อมกัน** ชุดแรกจึงแกว่งมาก รายงานทั้งสองชุด

### 1) อ่านโค้ด 📖
- `ics-import.ts:760-777` `addExclusion`: ถ้า `parsed.eventTz === projectTz` (floating ทุกค่า เพราะ `parseExdates` ส่ง `eventTz` ตัวเดียวกันเป็นทั้ง defaultTz และ projectTz · TZID ที่ resolve แล้วตรงกัน · `Z` เมื่อ projectTz = `UTC`) จะใช้ `parsed.zoned.toPlainDate()` — `zoned` คือ `pdt.toZonedDateTime(tz, 'compatible')` ตัวเดียวกับที่ใช้คิด `epochMs` จึงเป็น instant เดียวกันใน tz เดียวกัน = ผลเท่าการฉายผ่าน Instant รวม DST gap · ค่าอื่นไปทาง `projectEpochToDate`
- `:780-829` แคช `tz → epochMs → วัน` · ผลขึ้นกับ (tz, epochMs) เท่านั้น จึงแคชได้โดยผลไม่เปลี่ยน · `withTimeZone(tz)` + `offsetNanoseconds` ไม่ throw (tz มาจาก `resolveIcsTimeZone`/`defaultTz` ที่ตรวจแล้ว · offset ของ IANA เป็นวินาทีเต็ม หาร 1e6 แล้วได้จำนวนเต็ม · `Math.floor` ใช้กับค่าติดลบได้ถูก)
- **ขนาดแคช ✅ จำกัด ไม่ใช่ช่องใหม่:** สร้างใหม่ทุกครั้งที่เรียก `parseIcsToBusy` (`:1510` อยู่ใน `ctx` ภายในฟังก์ชัน · ไม่มีแคชระดับ module จึงไม่ค้างข้ามคำขอและไม่รั่วข้ามผู้ใช้/กลุ่ม) · ใช้เฉพาะ master ทั้งวัน (EXDATE) และ `RECURRENCE-ID` แบบ `Z`/`TZID` ของสาขาทั้งวัน (`:1690` · ผ่าน `consumeOverrideResolutions` ก่อนแล้ว) ซึ่ง projectTz = `defaultTz` เสมอ → ในทางปฏิบัติมีคีย์ tz ตัวเดียว · จำนวน entry ≤ จำนวนค่า datetime ที่ไม่ซ้ำในไฟล์ ซึ่งถูกจำกัดด้วย `MAX_EXDATES_PER_EVENT = 200` ต่อ VEVENT และขนาด 512 KB (≥ 16 ไบต์ต่อค่า) → ไม่เกิน ~33,000 entry (เคสแย่สุด `ex2` = 31,400) · ระดับเดียวกับที่ `Set` ต่อ event ถืออยู่แล้ว
- `:1693` floating ของ `RECURRENCE-ID` ในสาขาทั้งวัน: ตีความใน `eventTz` แล้วอ่านวันจาก zoned เดียวกัน = ผลเดิม · ยังอยู่หลัง `consumeOverrideResolutions` (งบ M1 ไม่เปลี่ยน)
- `isoDateFromEpochDay` (`:789`) เป็น export ใหม่ ใช้โดยเทสต์เท่านั้น · ไม่รับ input จากผู้ใช้โดยตรง

### 2) `isoDateFromEpochDay` ✅
- เทียบ Temporal ทุกวัน epoch day −27,569 … 86,372 (`1894-07-09` … `2206-06-25` = ช่วงที่รับ 1900–2200 ± ~5 ปี) → n=113,942 **bad=0**
- นอกช่วง (เข้าไม่ถึงจากโค้ด เพราะปีถูกจำกัด 1900–2200 ที่ `:433`/`:464` และ offset ไม่เกิน ±1 วัน): ปี < 1000 ได้ปีที่ไม่เติมศูนย์ (`0-03-01` เทียบกับ Temporal `0000-03-01`) · ปี > 9999 ไม่มี `+` · ค่าที่ไม่ใช่จำนวนเต็ม/NaN ได้สตริงแปลก — แต่ไม่ throw ทุกค่า · ไม่นับเป็นข้อพบเพราะเข้าไม่ถึง (คอมเมนต์ `:786` ระบุช่วงไว้แล้ว)

### 3) ผลเท่าเดิม ✅ / ไม่มีช่อง crash ✅
- differential ใหม่ `l3chk.mts` 6,000 ไฟล์สุ่ม (1–12 ซีรีส์ · master ทั้งวัน 2/3 · ปี 1900/1901/2011/2026/2027/2199/2200 · tz 17 แบบรวม `Pacific/Apia`, `Australia/Lord_Howe`, `America/Santiago`, `Etc/GMT±`, ชื่อ Windows · เวลาใกล้เที่ยงคืนและ DST gap/fold · EXDATE แบบ DATE/TZID/Z/floating หลายค่า · RECURRENCE-ID ทุกรูป ± CANCELLED · UID ซ้ำ · defaultTz 6 แบบ) เทียบกับ `1566c93` → **same=6000 diff=0 · threw=0 · TOO_LARGE=0** (มี items ไม่ว่าง 1,194 ไฟล์)
- `byp.mts` differential 3,000 ไฟล์ (R3 เทียบ `1566c93`) → same=3000 diff=0 headTooLarge=0 · `diff121.mts` RRULE 4,000 กฎ (R3 เทียบ `0e61f56`) → same=4000 diff=0
- `fuzz121.mts` บน R3 → prototype-key ทุกเคส skipped · `Object.prototype` ไม่มี key เพิ่ม · I3 fuzz cases=20000 **threw=0**

### 4) ชุดโจมตี M1 ✅ ยัง `TOO_LARGE` ครบ (`sec121.mts` / `byp.mts` บน R3 · เครื่องมีโหลด)
- M1-1..5 median 3.49–7.84 ms · N1–N5, N7–N9 4.89–10.19 ms → `TOO_LARGE` · N6 21.98 ms `ok items=500` · R2/R3 2.46 / 6.17 ms `TOO_LARGE` · R1 4.69 ms `ok` · E1 54.48 ms `ok` · L4 a–e: JSON ของ R3 เท่ากับ `0e61f56` = true ทั้ง 5 ไฟล์
- `byp.mts`: B1 (20×10) / B3 / B5 / B6 / B6b × 11 tz → `TOO_LARGE` เหมือนรอบ 2 · B6b × 10 tz `ok` · B7/B8 เท่าเดิม

### 5) เวลา L3 (process ใหม่ทุกครั้ง · median ของ 11 รอบ · ms)
ใช้ชุดที่วัดตอนเครื่องค่อนข้างว่าง (`ex2` รอบที่ 3–4) เป็นตัวเลขหลัก · ชุดแรกที่ `qa` รันพร้อมกันแกว่ง 64–193 ms ทั้งสามรุ่น

| ไฟล์ (~521 KB · master ทั้งวัน × 200 EXDATE) | `789616f` | `1566c93` (รอบ 2) | `72ca16e` |
|---|---|---|---|
| `ex2` floating (ค่าไม่ซ้ำทุก master) | 73.3 / 74.0 | 101.2 / 102.2 | **75.9 / 75.1** |
| `ex2` TZID=Asia/Tokyo (ฉายข้าม tz · แคช miss ทุกค่า) | 72.3 / 74.4 | 102.5 / 106.5 | **87.1 / 87.6** |
| `ex2` Z (แคช miss ทุกค่า) | 62.4 / 63.2 | 91.4 / 93.3 | **79.4 / 81.9** |
| `ex1` floating / TZID / Z (ค่าซ้ำข้าม master · ชุดมีโหลด ×2) | 95.1–127.0 / 104.1–118.0 / 71.5–72.0 | 127.2–160.4 / 120.0–147.9 / 108.8–149.8 | **95.4–100.8 / 68.4–91.9 / 64.1–87.3** |
| `ex1` master timed tz ไม่ซ้ำ × EXDATE TZID | 77.8 | — | 57.4 |

- ประเมิน: floating กลับมาเท่าฐาน · Z/TZID ข้าม tz ในเคสแย่สุดเหลือ ~1.2–1.3× ของฐาน (แคชช่วยเฉพาะค่าที่ซ้ำ) แต่ยังต่ำกว่า 100 ms และเร็วกว่ารอบ 2 · ตรงกับตัวเลขของ `platform` (ex2 75–87 เทียบฐาน 64–74) → **ปิด L3** ส่วนต่างที่เหลือเป็นงานเชิงเส้นตามขนาดไฟล์ที่มีเพดาน ไม่บล็อก

### 6) คำสั่งที่รันเอง + ผลจริง (HEAD `72ca16e`)
```
$ git archive 72ca16e src/lib/calendar | tar -x -C <scratch>/v/R3 ; diff --strip-trailing-cr -r <scratch>/v/R3/src/lib/calendar src/lib/calendar
→ เหมือนกัน
$ node node_modules/tsx/dist/cli.mjs <scratch>/r3/l3chk.mts <scratch> 6000
→ iso range -27569..86372 (1894-07-09..2206-06-25): n=113942 bad=0
→ differential R3 vs 1566c93: files=6000 same=6000 diff=0 threwR3=0 tooLargeR3=0 nonEmptyItems=1194
$ node node_modules/tsx/dist/cli.mjs <scratch>/r3/fuzz121.mts <scratch>
→ all prototype-key cases -> skipped (rrule/invalid) · Object.prototype polluted keys: [] · I3 fuzz: cases=20000 threw=0 ok=20000
$ node node_modules/tsx/dist/cli.mjs <scratch>/r3/diff121.mts <scratch>      → same=4000 diff=0
$ node node_modules/tsx/dist/cli.mjs <scratch>/r3/sec121.mts <scratch>       → ตาม (4)
$ node node_modules/tsx/dist/cli.mjs <scratch>/r3/byp.mts <scratch> "" 7     → ตาม (4) · differential same=3000 diff=0 headTooLarge=0
$ node node_modules/tsx/dist/cli.mjs <scratch>/{ex1,ex2}.mts <scratch> {789616f,HEAD,R3} {floating,tzid,z} [timed]   (ex1 ×2 · ex2 ×4)
→ ตาม (5)
$ npx vitest run tests/calendar/ics-import.test.ts tests/calendar/ics-tzid-guard.test.ts tests/busy/ics-import-api.test.ts --reporter=agent
 Test Files  3 passed (3)
      Tests  72 passed (72)
```

### สิ่งที่ตรวจไม่ได้ (รอบ 3)
- ไม่ได้รัน `npm test` ทั้งชุด, lint, typecheck, build, E2E (`qa` กำลังรันอยู่ · ใช้ผลของ `qa` + CI) · ตัวเลขเวลาวัดบน Windows ขณะ `qa` ใช้ CPU · ค่า absolute บน Vercel อาจต่าง
