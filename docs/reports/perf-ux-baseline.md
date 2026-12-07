# Perf/UX baseline — ก่อน-หลัง (P0 + หลังแก้)

> **อัปเดต 2026-12-07:** ชุด "หลัง" วัดใหม่ทั้งหมดบน build ของ HEAD หลังถอด React `<ViewTransition>` (frontend `a2b8042` → CSS fade) และปรับ `--loader-hold` 300→200 ms (ux `3c3d748`) · ชุดเดิมที่มาจาก ViewTransition ถูกแทนที่ · หมายเหตุ: รอบแรก "คลิก → เนื้อหาขึ้น" ช้าลง ~85→~520 ms เพราะ ViewTransition เล่น transition ของ `loading.tsx` ให้จบก่อนสลับ DOM จึงถูกถอด
> ผู้วัด: test · 2026-12-06 · branch `feat/perf-ux` · contract: [PERF_UX_CONTRACT.md](../contracts/PERF_UX_CONTRACT.md) §3 P0
> "ก่อน" วัดก่อนแตะ `src/` ของรอบนี้ (HEAD `a6971a1` + ไฟล์ของ ux ที่ยังไม่ commit: `messages/*.json`, `brand.css`, `tokens.css` — CSS/ข้อความ ไม่กระทบจำนวน query หรือโครงหน้าที่ใช้จับเวลา)
> **ตัวเลขทั้งหมดมาจากเครื่อง Windows ของ boss (local) ไม่ใช่ production** — DB เป็นไฟล์ libSQL บนดิสก์เดียวกัน ไม่มี network ไป Turso จึงเวลา DB ต่ำกว่าของจริงมาก · ใช้เทียบ "ก่อน/หลัง" บนเครื่องเดียวกันเท่านั้น · สิ่งที่ใช้ตัดสินผลบน Turso คือ **จำนวน query** และ **waves** (จำนวนรอบที่ต้องรอต่อกัน = critical path)

## สภาพเครื่อง
- Windows 11 (10.0.26300) · Intel Core i5-13600KF 20 logical CPU · RAM 32 GB
- Node v26.13.0 · Next.js 16.4.5 (production build, `npm run build` + `next start`) · Playwright 1.64.1 (Chromium) · Vitest 5.0.5
- เซิร์ฟเวอร์ e2e ใช้พอร์ต 3107 (`E2E_PORT=3107`) เพราะพอร์ต 3000 ของเครื่องมี process อื่นที่ไม่ใช่แอปนี้ค้างอยู่

## 1) เซิร์ฟเวอร์: จำนวน query / round-trip / เวลาต่อเส้นทาง (`tests/perf/r7-baseline.test.ts`)
คำสั่ง: `R7_BASELINE_OUT=<ไฟล์.json> npx vitest run tests/perf/r7-baseline.test.ts --reporter=agent` → 1 file passed (รันซ้ำ 2 ครั้ง ผ่านทั้งคู่; ตารางจากครั้งแรก)

ฐานทดสอบ: กลุ่ม 10 คน + กลุ่มที่สอง 4 คน · busy ~8 รายการ/คน + ชุดรายวัน 2 ชุด · นัด 5+1 พร้อม RSVP · มัธยฐาน 7 รอบ หลัง warm-up 1 รอบ · จำนวน query เท่ากันทุกรอบ
- **q** = จำนวน query (execute/batch/ธุรกรรม/commit รวมกัน) · **waves** = จำนวนรอบ DB ที่ต้องรอต่อกัน (critical path) · **db ms** = เวลารวมที่ใช้ใน DB · **total ms** = เวลาทั้ง request/โหลดหน้า (ฝั่งเซิร์ฟเวอร์ ไม่รวมเครือข่าย/เรนเดอร์)
- หน้า RSC (`PAGE …`) จำลองการโหลดหนึ่งครั้งด้วยฟังก์ชันเดียวกับที่ layout + page + generateMetadata เรียก (ดูหัวไฟล์เทสต์)
- เพิ่มรอบนี้: แถว `PAGE /notifications` (เดิมไม่ได้วัด) เพดาน = 5

| เส้นทาง | ชนิด | q ก่อน | waves ก่อน | db ms ก่อน | total ms ก่อน | q หลัง | waves หลัง | total ms หลัง |
|---|---|---|---|---|---|---|---|---|
| PAGE / | page | 9 | 3 | 22.2 | 9.7 | 6 | 3 | 2.9 |
| PAGE /calendar?v=month | page | 9 | 4 | 11.9 | 6.4 | 6 | 3 | 3.1 |
| PAGE /calendar?v=free | page | 9 | 4 | 11.9 | 8.8 | 6 | 3 | 3.9 |
| PAGE /calendar?v=day | page | 9 | 4 | 11.3 | 6.1 | 6 | 3 | 2.8 |
| PAGE /calendar?v=mine | page | 11 | 5 | 12.2 | 7.5 | 8 | 3 | 3.1 |
| PAGE /groups | page | 5 | 3 | 3.4 | 3.2 | 4 | 2 | 1.4 |
| PAGE /groups/[gid] | page | 10 | 5 | 12 | 7.1 | 7 | 4 | 2.9 |
| PAGE /appointments/[id] | page | 6 | 4 | 6 | 4.9 | 5 | 3 | 1.8 |
| PAGE /notifications | page | 5 | 3 | 5.6 | 3.9 | 3 | 2 | 1.5 |
| PAGE /me | page | 3 | 3 | 1.4 | 2.1 | 2 | 2 | 0.6 |
| GET /api/groups/:gid/calendar (เดือน) | api | 7 | 4 | 14.2 | 9 | 5 | 4 | 3.8 |
| GET /api/groups/:gid/availability (เดือน) | api | 7 | 4 | 13.4 | 9.8 | 5 | 4 | 4.9 |
| GET /api/me/busy | api | 3 | 3 | 4.1 | 5.2 | 3 | 3 | 2.7 |
| GET /api/me/appointments?rsvp=going | api | 7 | 4 | 10.8 | 7.3 | 5 | 4 | 3.6 |
| GET /api/me/appointments?limit=5 (home refresh) | api | 7 | 4 | 11.4 | 7.8 | 5 | 4 | 3.8 |
| GET /api/me/notifications?limit=1 (bell) | api | 4 | 4 | 4.4 | 5.3 | 3 | 3 | 2.8 |
| GET /api/groups | api | 3 | 3 | 3.4 | 4.2 | 3 | 3 | 2.1 |
| GET /api/groups/:gid | api | 4 | 4 | 4.1 | 5.4 | 4 | 4 | 2.5 |
| GET /api/groups/:gid/appointments | api | 8 | 5 | 11.1 | 7.7 | 6 | 5 | 3.8 |
| GET /api/me/invites | api | 3 | 3 | 4 | 4.8 | 3 | 3 | 2.3 |
| GET /api/appointments/:id | api | 5 | 4 | 6.1 | 6.5 | 5 | 4 | 3.2 |
| PUT /api/me/current-group | api | 3 | 3 | 3.6 | 4.4 | 3 | 3 | 2.3 |
| POST /api/groups/:gid/appointments/check | api | 6 | 3 | 8 | 3.7 | 4 | 3 | 1.9 |
| SVC openGroupCalendar → load (เดือน · B-2) | page | 5 | 2 | 8.6 | 3.5 | 3 | 2 | 1.9 |
| SVC openGroupAvailability → load (เดือน · B-2) | page | 5 | 2 | 9.8 | 5.8 | 3 | 2 | 2.5 |
| PUT /api/appointments/:id/rsvp | api | 9 | 8 | 9.2 | 9.8 | 9 | 8 | 5.1 |
| PUT /api/appointments/:id/rsvp (แจ้งผู้สร้าง) | api | 11 | 10 | 9.3 | 10.2 | 11 | 10 | 5.6 |
| POST /api/me/busy (timed) | api | 5 | 5 | 6.5 | 7.4 | 5 | 5 | 3.7 |
| DELETE /api/me/busy/:id | api | 6 | 6 | 7.1 | 8.2 | 6 | 6 | 6 |

หมายเหตุอ่านผล: `/me` = 3 query แต่ 3 waves (session → membership/ผู้ใช้ → ยอดแจ้งเตือน ต่อกันหมด) · `/groups/[gid]` = 10 query / 5 waves เป็นหน้าที่ลึกที่สุดในหน้า RSC · `PUT …/rsvp` 8–10 waves เป็น API เขียนที่ลึกที่สุด (อยู่ในธุรกรรม — ห้ามย้ายออกตาม contract P1)

## 2) เวลาเห็นเนื้อหาจริง: คลิก → เนื้อหาหลักขึ้น (`tests/perf/nav-timing.spec.ts`)
คำสั่ง:
```
npm run build
E2E_PORT=3107 PERF_NAV=1 PERF_NAV_OUT=<ไฟล์.json> npx playwright test -c tests/perf/playwright.perf.config.ts --reporter=line
```
- production build ในเครื่อง · Chromium มือถือ viewport 390×844 touch · locale th · ธีมสว่าง · workers=1
- วงจร: หน้าหลัก → ปฏิทิน → กลุ่ม → หน้าหลัก → (กระดิ่ง) แจ้งเตือน → ฉัน → หน้าหลัก · warm-up 2 รอบ + วัด 10 รอบ · มัธยฐาน (min–max)
- จับ "เนื้อหาขึ้น" = element ข้อมูลจริงของหน้าปลายทาง: หน้าหลัก `home-next-card` · ปฏิทิน `cal-month` · กลุ่ม ลิงก์ไปกลุ่มที่ seed · แจ้งเตือน `notif-empty`/`notif-list` · ฉัน `me-privacy` — ตัวจับเดียวกันใช้วัดหลังแก้ (ไม่ผูกกับตัวโหลด/skeleton)
- เวลาวัดฝั่ง Node (`performance.now` ก่อนคลิก → locator visible) overhead ของ Playwright คงที่ทุกครั้ง
- สภาพ: router/prefetch warm (ผ่านรอบ warm-up แล้ว) บน localhost + DB ไฟล์ → เป็น "ขอบล่าง" ของเวลาจริงบนมือถือ/เครือข่าย/Turso · การวัดนี้ไม่เห็นกล่องโหลด/แมวที่โผล่ช้ากว่าเกณฑ์ ~200 ms (เพราะหน้าเร็วกว่านั้นอยู่แล้ว) — ผลหลังแก้บนเครื่องนี้จึงควรเปลี่ยนน้อย อย่าอ้างว่า "เร็วขึ้น" ถ้าอยู่ในช่วงความผันผวน

| การเปลี่ยนหน้า | ก่อน (รอบที่ 1) median ms (min–max) | ก่อน (รอบที่ 2) median ms (min–max) | หลัง median ms (min–max) |
|---|---|---|---|
| หน้าหลัก → ปฏิทิน | 90.1 (65.3–105.3) | 99.7 (56.3–130.2) | 78.2 (65.5–87.2) · รอบ 2: 76.3 (72.1–83.4) |
| ปฏิทิน → กลุ่ม | 76.5 (53.3–112.2) | 76.8 (52.5–137.8) | 68.5 (62.8–93.3) · รอบ 2: 64.4 (42.3–84.2) |
| กลุ่ม → หน้าหลัก | 88.6 (80.9–149.2) | 83.2 (60.8–118.3) | 77.4 (73.5–83.5) · รอบ 2: 74.5 (65.2–88.9) |
| หน้าหลัก → แจ้งเตือน (กระดิ่ง) | 86.4 (71.6–125.4) | 82.6 (74.4–87.4) | 77.8 (71.2–90.5) · รอบ 2: 81.4 (70.7–147.9) |
| แจ้งเตือน → ฉัน | 92.1 (68.9–129.1) | 83.8 (53.3–105.1) | 74.6 (52–87.8) · รอบ 2: 73.9 (49.6–139.4) |
| ฉัน → หน้าหลัก | 87.1 (82.1–117.1) | 84.4 (63.9–145.1) | 77.9 (69–142.1) · รอบ 2: 73.5 (67.1–86.8) |

ความผันผวนระหว่างรอบรัน ~±10 ms (ตัวอย่าง: หน้าหลัก→ปฏิทิน 90.1 vs 99.7) — ผลหลังแก้ที่ต่างกันไม่เกินนี้ถือว่าไม่ต่าง

## 3) ตัวโหลดค้างขั้นต่ำเมื่อโหลดช้า (`tests/perf/loader-hold.spec.ts`) — ก่อน = commit `3f57ffc` (skeleton) · หลัง = แมว (delay 200 + hold 200)
วัด "คลิก → ตัวโหลด (`cal-loading`) หายไป" เมื่อหน่วงคำตอบ API ปฏิทิน D ms (`route.fetch` + sleep เหมือนกันทั้งสองฝั่ง · production build · 6 รอบต่อค่า · มัธยฐาน ms)
คำสั่ง: `E2E_PORT=… PERF_NAV=1 PERF_HOLD_OUT=<ไฟล์.json> npx playwright test -c tests/perf/playwright.perf.config.ts tests/perf/loader-hold.spec.ts --reporter=line` (ก่อน: git worktree ชั่วคราวที่ `3f57ffc` build แยก แล้วลบทิ้ง)

| หน่วง D | ก่อน (skeleton 150 + 250 = 400 ms) | หลัง (แมว 200 + 200 = 400 ms) | ต่าง |
|---|---|---|---|
| 0 ms | 18.9 | 17.5 (17–28.7) | ไม่ต่าง (ไม่เห็นตัวโหลด) |
| 100 ms | 123.3 | 123.8 (113.4–130.2) | ไม่ต่าง (เสร็จก่อนตัวโหลดโผล่) |
| 300 ms | 412.3 (405.5–418.1) | 412.9 (407.1–419.3) | **ไม่ต่าง** (แมวค้างถึง 400 ms เท่าเดิม) |
| 1000 ms | 1024.7 | 1031.7 (1018.7–1035.7) | ไม่ต่าง (ภายใน ±10 ms) |

ผลตรงๆ: ขั้นต่ำรวมของตัวโหลดเท่าก่อนถอด skeleton (400 ms) ทุกค่า D · ที่ 300 ms ลดจาก ~514 (ชุดก่อนปรับ hold) เหลือ ~413 · การถอด skeleton **ไม่ได้ทำให้เห็นเนื้อหาเร็วขึ้น** (แค่เท่าเดิม) — contract §3 ห้ามอ้างว่าเร็วขึ้น

## 4) สรุปก่อน-หลัง (ตรงๆ)
**ดีขึ้น (ตัวเลขที่ใช้ตัดสินบน Turso = จำนวน query และ waves)**
- หน้า: `/` 9→6 q · 3→3 waves · `/calendar` (เดือน/ว่างตรงกัน/วัน) 9→6 q · 4→3 waves · `/calendar?v=mine` 11→8 q · 5→3 waves · `/groups` 5→4 q · 3→2 waves · `/groups/[gid]` 10→7 q · 5→4 waves · `/appointments/[id]` 6→5 q · 4→3 waves · `/notifications` 5→3 q · 3→2 waves · `/me` 3→2 q · 3→2 waves
- API: `GET …/calendar` 7→5 q · `…/availability` 7→5 q · `GET /api/me/appointments` 7→5 q · `GET /api/groups/:gid/appointments` 8→6 q · `GET /api/me/notifications` (bell) 4→3 q · 4→3 waves · `GET /api/appointments/:id` 5→5 q (4 waves เท่าเดิม) · `POST …/appointments/check` 6→4 q · service ปฏิทิน/วันว่าง 5→3 q
- รอบ DB ที่ต่อกันหลายขั้น (เส้นทางเขียนในธุรกรรม) เท่าเดิม ตั้งใจ: `PUT …/rsvp` 8/10 waves · `POST/DELETE /api/me/busy` 5/6 waves · และ API อ่านง่ายๆ (`/api/groups`, `/api/me/busy`, invites) ไม่เปลี่ยน
- เวลาฝั่งเซิร์ฟเวอร์บนเครื่องนี้ (ไฟล์ libSQL ในเครื่อง) ลดลงตามจำนวน query (เช่น `/` 9.7→3 ms · `/groups/[gid]` 7.1→2.8 ms) แต่ **ไม่ใช่ตัวเลขของ prod** — มัธยฐานต่างระหว่างรอบรัน ±1–2 ms ในเส้นทางเล็ก
- เพดาน `r7-baseline` กันถอย: query (platform ปรับแล้ว) + **เพิ่มเพดาน waves** ทุกเส้นทาง (test, รอบนี้)

**เท่าเดิม (ไม่ดีขึ้น แต่ไม่แย่ลงแล้ว)**
- **เวลาคลิก → เนื้อหาหน้าปลายทางขึ้น (§2): ~85–100 ms → ~65–80 ms (มัธยฐาน 64–81 ms สองรอบ) บนเครื่องนี้** — ชุดแรกหลังแก้แย่ลงเป็น ~500–540 ms เพราะ ViewTransition (ดูหมายเหตุบนสุด) · หลังถอด ViewTransition กลับมาอยู่ในช่วงเดียวกับก่อนแก้ (ต่างกันราว −10 ถึง −25 ms แต่ความผันผวนระหว่างรอบรัน ~±10 ms และรอบวัดนี้ warm → ไม่อ้างว่าเร็วขึ้น) · fade `mm-page-in` 220 ms เป็น CSS บน `<main>` ใหม่ ไม่บล็อกการสลับ DOM จึงไม่เพิ่มเวลาเห็นเนื้อหา
- ตัวโหลดเมื่อโหลดช้า 200–400 ms: ขั้นต่ำ 400 ms เท่าก่อนถอด skeleton (§3)
- หน้าที่ query ไม่ลด (`GET /api/groups`, `/api/me/busy`, invites, `GET /api/groups/:gid`, `PUT current-group`) = ไม่ดีขึ้น เพราะอ่านไม่ขึ้นต่อกันอยู่แล้ว (session → ข้อมูล)

## ข้อจำกัดของการวัดชุดหลัง
- เครื่อง/ขั้นตอนเหมือนก่อน (Windows boss · production build ในเครื่อง · พอร์ต 3107) · build ของ HEAD `263f018` (ถอด ViewTransition + hold 200) · r7: รัน 1 ครั้งรอบนี้ — จำนวน query/waves เท่ากับชุดก่อนหน้าทุกแถว (ตรวจด้วยสคริปต์) คอลัมน์ total ms เป็นค่าจากรอบนี้ · nav-timing 2 รอบ · loader-hold 6 รอบต่อค่า D
- ยังไม่ได้วัด WebKit/Safari (ตอนนี้ทุกเบราว์เซอร์ใช้ CSS fade เดียวกัน — ไม่คาดว่าต่าง แต่ไม่ได้ลอง) · ช่วง pending (`data-nav-pending`) สั้นมากเมื่อมี loading boundary จึงวัดผลของการจางเหลือ .55 ไม่ได้ในสภาพนี้ · มือถือจริง · Turso จริง

## ที่ยังไม่ได้วัด
- เวลาบนมือถือจริง / เครือข่ายจริง / Turso จริง · โหลดแบบ cold (เปิดแอปครั้งแรก) · viewport 375/768 · ธีมมืด/EN (ไม่คาดว่าต่าง แต่ไม่ได้ลอง)
- เวลาที่ไม่รวม hydrate/ปุ่มกดได้ (วัดถึง "เนื้อหาเห็น" เท่านั้น)
