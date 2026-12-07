# QA — รอบ Perf/UX (`feat/perf-ux` เทียบ `main`) · ผู้ตรวจ: qa · 2026-12-07

Contract: [PERF_UX_CONTRACT.md](../contracts/PERF_UX_CONTRACT.md) · HEAD ที่ตรวจ `54f2e99` (รวม `d6f47f4`)
เครื่อง Windows 11 · Node v26.13.0 (ไม่ใช่ 24) · e2e รันบน production build ใน worktree scratch (พอร์ต 3111 — ไม่แตะ `.next`/พอร์ต 3000 ของ boss) แล้วลบทิ้งแล้ว

## Verdict: ผ่านแบบมีข้อสังเกต (ไม่มี 🔴)

## ผลคำสั่งจริง
| คำสั่ง | ผล |
|---|---|
| `npx tsc --noEmit` | ผ่าน (ไม่มี error) |
| `npx eslint .` | ผ่าน (ไม่มี warning/error) |
| `npm run build` (worktree HEAD) | ผ่าน |
| `npx vitest run` ทั้งชุด | 193 ไฟล์ผ่าน · **3 ล้ม** · 6756 test ผ่าน · 19 skip (469 s) |
| `r7-baseline` รันเอง | ผ่าน · q/waves ตรงตาราง "หลัง" ใน `docs/reports/perf-ux-baseline.md` ครบ 29 แถว |

### เทสต์ vitest ที่ล้ม (ทั้ง 3 เป็นปัญหาเครื่อง ไม่ใช่ของใหม่ — ไม่มีไฟล์ใน diff แตะ 3 ไฟล์นี้หรือสิ่งที่มันทดสอบ)
1. `tests/calendar/free-time.test.ts` › ADR 0005 fixtures T1–T24 › `oracle.py (Python zoneinfo) ให้ค่าตรง expected.json…` — ไม่มี Python บนเครื่อง (`spawnSync('python3')` → status 9009)
2. `tests/ops/health.test.ts` › GET /api/health — 200 › `รูป body ตามสัญญา + argon2: true บน Node 24…` — `expected 'v26.13.0' to match /^v24\./`
3. `tests/release/release.test.ts` › runRelease › `--dry-run: แสดงแผน+diff…` — timeout 30 s (ปัญหา Windows/release CLI เดิมตามหมายเหตุเครื่อง boss)
(ไม่ได้รัน `main` เทียบ: ทั้ง 3 มีสาเหตุเชิงเครื่องชัดเจนจากข้อความ error)

### e2e (Playwright, build ของ HEAD, `E2E_PORT=3111`)
- `perf-ux-nav r6e-loading groups-guards groups-story groups-responsive appt-story` ทั้ง 3 project (375/390/768), `--workers=4`: **150 passed · 36 skipped (เทสต์ตั้งใจรันเฉพาะ mobile-390) · 3 failed** — ทั้ง 3 เป็น `Test timeout 60000ms` ตอนรัน 4 workers พร้อมกัน (`groups-responsive:300` ที่ 375 th/light · `groups-guards:43` en และ th ที่ 390) ไม่มี assertion ล้ม/ไม่มี #419
- รันซ้ำเฉพาะ 3 ตัวนั้น (`groups-guards` + `groups-responsive:300`, project 375/390, `--workers=2`): **15 passed · 7 skipped** → ล้มเพราะโหลดเครื่อง ไม่ใช่บั๊ก (แต่ควรรู้ว่า groups-guards:43 หนัก — ทำ goto หลายรอบ ใกล้เพดาน 60 s เมื่อเครื่องช้า)
- ตัวซ้ำ #419: `groups-guards --repeat-each=5 --workers=4` (3 project): **35 passed · 70 skipped · จำนวน "#419" = 0** (ไม่ได้ใส่โหลด CPU เพิ่มจากภายนอก — มีแค่ 4 workers)
- ภาพจริง: สคริปต์ scratch ถ่ายแมวโหลดกลางจอ 3 viewport × TH/EN × สว่าง/มืด = 12 ภาพ ผ่านทั้งหมด (ไม่มี h-scroll · แมวกลางพื้นที่เหนือแถบแท็บ · ไม่มีกล่อง/เส้น progress · ไม่มีข้อความโหลดที่เห็น · ข้อความ sr-only ตรงภาษา `states.loaderLabel` · animation `mm-loader-head` ทำงาน) — ดูภาพ 375 th dark และ 768 en light: คอนทราสต์ชัด (เส้นขอบแมวสีอ่อนบนพื้นมืด/สีเข้มบนพื้นสว่าง)

## ตรวจตาม contract
- L1/L2/L4/L5: แมวกลางจอ + `role=status` + sr-only จาก `messages/*.json` ✓ · `grep nav-start|NavProgress|SkeletonHold|useMinSkeleton|skeleton` ใน `src` ไม่เหลือโค้ดใช้งาน (เหลือแค่คอมเมนต์/css ใน `appointments.css`, `tokens.css` — ตรวจแล้วเป็นข้อความอธิบาย) ✓
- L3: หน่วงโผล่ 200 ms ด้วย CSS (`.mm-loader` opacity 0) + hold 200 ms ฝั่ง client (`useLoaderHold`) · e2e `r6e-loading` L3 ผ่าน ✓
- reduced-motion: แมวนิ่ง · fade/transition เป็น 0 (`--dur*`) · e2e ผ่าน ✓
- F1: CSS fade `mm-page-in` 220 ms บน `.main` ไม่บล็อกการสลับ DOM · TabBar/TopBar อยู่นอก main ✓ · F2: กดแท็บปัจจุบัน (ไม่มี query) `preventDefault` ✓ · F3: sheet ผ่าน e2e
- P3: logout/logout-all ใช้ `window.location.replace("/login")` · e2e Back ไม่เห็นข้อมูลเดิม ผ่านทั้ง 3 project ✓
- P1/P2: `readBatch` ใช้เฉพาะหลังผ่านด่านสิทธิ์/ผูก user_id ผู้เรียก · `getGroupPage` เริ่มอ่านนัดล่วงหน้าหลัง `authorize('group.view')` และใช้ `can()` กลาง (ไม่เริ่มเมื่อ SA นอกกลุ่ม) ✓ · golden test (`perf-ux-golden`) ผ่านใน vitest ชุดเต็ม
- ตัวเลข `docs/reports/perf-ux-baseline.md`: คอลัมน์ q/waves "หลัง" ตรงผล r7-baseline ที่รันเองครบ 29 แถว ✓ (คอลัมน์ "ก่อน" ตรวจย้อนไม่ได้โดยไม่ build `main` — ไม่ได้ทำ) · รายงานเขียนตรงว่าเวลา click→content ไม่ได้เร็วขึ้น ✓
- `d6f47f4` (not-found เรนเดอร์เอง): ทุกกรณี (คนนอกกลุ่ม/ไม่มีกลุ่ม/id เพี้ยน/กลุ่มที่ลบ) → คอมโพเนนต์เดียวกัน (`@/app/not-found` สำหรับกลุ่ม · `appointments/[id]/not-found` สำหรับนัด — ตรงกับ not-found ที่ Next เคยเลือกให้) · e2e `groups-guards:43`/`groups-responsive` "not-found ของกลุ่ม" ผ่าน · ไม่ข้ามสิทธิ์ (null มาจาก service เดิม) · เทสต์ `tests/ui/streamed-not-found.test.ts` เป็นเทสต์เชิงข้อความ (grep ซอร์ส) ไม่ใช่พฤติกรรม แต่ e2e ครอบพฤติกรรมจริง
- commit: ทั้ง 24 commit ผู้เขียนเป็นบทบาท + `309017158+ieatbaozi-stack@users.noreply.github.com` · trailer `Claude Opus 5.5` ครบทุกอัน ✓

## ข้อสังเกต
- 🟡 `messages/*.json` `states.loading` ยังโชว์เป็นข้อความ "กำลังโหลด…/Loading…" บนปุ่ม "โหลดเพิ่ม" ขณะ busy (`AppointmentList.tsx:162`, `NotificationsView.tsx:263` `notifications.loadingMore`, `AdminParts.tsx:124`) — contract §7 ข้อ "ไม่เห็นคำว่า 'กำลังโหลด' ในทุกหน้าของแอป" ตีความได้ 2 ทาง: ถ้าถือว่าเป็น feedback ของปุ่ม (BusyButton · §1 "ไม่เปลี่ยน") ก็ผ่าน · ถ้าตีกรอบเข้ม ต้องเปลี่ยนเป็นวงหมุนอย่างเดียว · ให้ main ตัดสิน (ไม่ได้แก้เอง เพราะเปลี่ยนพฤติกรรม)
- 🟡 `tests/e2e/groups-guards.spec.ts:43` (ทุก goto `networkidle` หลายรอบในเทสต์เดียว) ใกล้เพดาน 60 s เมื่อเครื่องช้า — ล้มได้เมื่อ workers=4 บน Windows (ผ่านเมื่อรันเดี่ยว/`--workers=2`) · CI 2 vCPU เคยตั้ง timeout นี้ไว้แล้ว ถ้าเริ่ม flaky ให้แยกเทสต์
- 🟢 คอมเมนต์หัวไฟล์ `groups/_lib/load.ts:2` และ `appointments/_lib/load.ts:2,41` ยังเขียน "→ notFound()" ทั้งที่โค้ดคืน null แล้ว
- 🟢 หน้า not-found ที่เรนเดอร์เองไม่มี `<meta name="robots" content="noindex">` ที่ `notFound()` เคยใส่ — เป็นหน้าหลัง login จึงไม่มีผลต่อ SEO
- ไม่ได้ตรวจ: WebKit/Safari จริง · มือถือจริง · Turso จริง · e2e ชุดเต็มทั้งรอบ (ตามเกณฑ์คือ CI) · `npm test` ฝั่ง main เทียบ

## การแก้ของ qa
ไม่มี (ไม่พบบั๊กเล็ก/a11y ที่ต้องแก้) — เฉพาะไฟล์รายงานนี้

---

## ตรวจเพิ่ม: `002d0bb` (frontend — noindex ของ not-found 4 หน้า · BfcacheGuard · แก้คอมเมนต์) · HEAD ที่ตรวจ `74af654`
**Verdict: ผ่าน** (ไม่มี 🔴/🟡 ใหม่)

| คำสั่ง | ผลจริง |
|---|---|
| `npx tsc --noEmit` | ผ่าน |
| `npx eslint .` | ผ่าน |
| `npx vitest run tests/ui` | 41 ไฟล์ · 699 test ผ่านหมด |
| `npm run build` (worktree scratch ที่ `002d0bb`/`74af654` · ลบแล้ว · ไม่แตะ `.next`/พอร์ต 3000) | ผ่าน |
| e2e `E2E_PORT=3112` `groups-guards appt-story account guards perf-ux-nav r6e-loading` ทั้ง 3 project `--workers=3` | **85 passed · 44 skipped · 0 failed · ไม่มี #419** (รวม `guards.spec.ts:60` ผ่านทั้ง 3 project) |
| stress: `guards.spec` (regex จับ `groups-guards` ด้วย) `--repeat-each=3 --workers=4` | 160 passed · 42 skipped · **5 failed** = `groups-guards:43` en/th ที่ 390 (รวม 4 ครั้ง) + `guards.spec:32` (ล็อกอินแล้ว /login /signup /forgot → หน้าหลัก) 1 ครั้ง · ไม่ได้ดูรายละเอียด error ของ :32 (ตัดผลเหลือบรรทัดสรุป) |

**`guards.spec.ts:60` (ปุ่มออกจากระบบที่ /set-pin):** ไม่ล้มในการรันของ qa เลย (ทั้งรอบ workers=3 และรอบ stress ×3 ×4 workers) · ไม่มีหลักฐานว่าเป็นของ 002d0bb — เนื้อ commit ไม่แตะ `/set-pin`/ปุ่ม logout/`AccountActions`; BfcacheGuard อยู่ใน `(app)/layout` ส่วน `/set-pin` เป็นหน้านอก (app) (เทสต์นั้นยืนยันว่าไม่มีแถบนำทาง) จึงไม่ถูก mount · ไม่ได้ build `ab041f2` เทียบ A/B (ยืนยัน "pre-existing" แบบเด็ดขาดไม่ได้) แต่ประเภทความล้มเหลวที่เห็น (timeout 60 s ของเทสต์หนักเมื่อ workers=4 บน Windows) ตรงกับที่เกิดกับ `groups-guards:43` ในรอบ `54f2e99` ก่อน 002d0bb (ผ่านเมื่อรันเบา) → เป็นความไวต่อโหลดเครื่อง ไม่ใช่ regression

**BfcacheGuard (`src/components/shell/BfcacheGuard.tsx`)**
- โหลดปกติ: `pageshow.persisted === false` → `shouldReloadOnPageshow` คืน false → ไม่ทำอะไร (ไม่ render อะไร)
- reload-loop ไม่ได้: `window.location.reload()` เป็นการโหลดใหม่จากเซิร์ฟเวอร์ (ไม่เข้า bfcache) → pageshow ของหน้าใหม่ `persisted=false` → จบ · ฟังก์ชัน cleanup ถอด listener ตอน unmount · ไม่มี inline script (CSP เดิม)
- ผลข้างเคียงที่ยอมรับได้: เมื่อ bfcache คืนหน้า (เช่น Back จากเว็บอื่นบน Safari) หน้าจะโหลดใหม่ → สถานะที่ยังไม่บันทึกในฟอร์มหาย · ชนะแลกด้วยความถูกต้องของข้อมูลหลังออกจากระบบ (P3/#63) · ไม่ได้ทดสอบ bfcache จริงบน Safari/iOS (Chromium headless ไม่เปิด bfcache ใน Playwright) — ตรวจจากโค้ด + เทสต์หน่วย `tests/ui/bfcache-guard.test.ts`

**noindex 4 หน้า:** `generateMetadata` ของ `groups/[gid]`, `appointments/[id]` คืน `robots: {index:false, follow:false}` เฉพาะเมื่อโหลดไม่ได้ (ไม่รั่วชื่อกลุ่ม/นัด) · `groups/[gid]/settings`, `groups/[gid]/appointments` คืน noindex ทุกกรณี (ไม่อ่านข้อมูลกลุ่มใน metadata) · e2e not-found ทุกเคสผ่าน · คอมเมนต์ที่ค้าง "→ notFound()" แก้แล้ว (🟢 เดิมปิด)

---

## ตรวจเพิ่ม: CI `lint` ล้มที่ PR #71 → แก้โดย ux `3c3b8b0` + frontend `f01c41e` · HEAD ที่ตรวจ `f01c41e`
**Verdict: ผ่าน**

รันทุกขั้นของ job `lint` ใน `.github/workflows/ci.yml` เหมือน CI (ไม่ใช่แค่ eslint) + job อื่นที่เป็นสคริปต์:
| ขั้น CI | คำสั่ง | ผลจริง |
|---|---|---|
| lint | `npm run lint` | ผ่าน (exit 0) |
| lint | `bash .github/scripts/check-env-example.sh .env.example` | ผ่าน — "ไม่มีค่าลับ" |
| lint | `bash .github/scripts/check-style-literals.sh src` | ผ่าน — "src: ไม่มีค่าสี hex / px นอก tokens" (exit 0) |
| typecheck | `npm run typecheck` | ผ่าน |
| contrast | `npm run contrast` | ผ่าน — 330 คู่ · ไม่ผ่าน 0 · ต่ำสุด 4.54:1 · token ธีมมืดตรงกันครบ |
| test | `npm run db:check` | ผ่าน ("Everything's fine") |
| (vitest) | `npx vitest run tests/ui` | 41 ไฟล์ · 699 test ผ่าน |
| build + e2e | build ใน worktree scratch + `qa-cs` (สคริปต์ scratch) `r6e-loading` `perf-ux-nav` ที่ `E2E_PORT=3113` | 22 passed · 14 skipped (ตั้งใจรันเฉพาะ mobile-390) · 0 failed |

ไม่ได้รันซ้ำ: `drizzle-kit migrate` สองรอบ/`npm test` ทั้งชุด/e2e ทั้งชุด (diff รอบนี้เป็น CSS ล้วน ไม่แตะ migration) · `ci-env.sh`/`changed-code.sh`/`keepalive.sh` ไม่เกี่ยวกับ diff

**ค่าไม่เปลี่ยน** (computed-style บน production build ของ `f01c41e`, mobile-390): หัวแมว `transform-origin = 60px 64px` · หาง `82px 100px` · `--page-in-rise = 6px` · animation `mm-loader-head` ยังทำงาน · `.main` ยังใช้ `mm-page-in` · diff `b2d44fb..f01c41e` ใน `src` มีเฉพาะการแทน literal ด้วย `var()` 3 จุด + นิยาม token 3 ตัว (`tokens.css`) — ไม่มีค่าอื่นเปลี่ยน · เทสต์ F1/loader ใน `perf-ux-nav`/`r6e-loading` ผ่าน
บทเรียน: อัปเดตรายการตรวจ qa ให้รัน `check-style-literals.sh src` ทุกรอบที่แตะ CSS (รอบก่อนรันแค่ eslint/tsc/vitest จึงพลาด)
