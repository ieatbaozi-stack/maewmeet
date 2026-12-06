# PERF_UX_CONTRACT.md — ลื่นขึ้น เร็วขึ้น (หน้าโหลดแมว · fade · หลังบ้านเร็วขึ้น) + research Web Push

> ผู้เขียน: main (Claude Code) · 2026-12-06 · สถานะ: **boss เห็นชอบแล้ว** (2026-12-06)
> branch งาน: `feat/perf-ux` จาก `main` (`3ab17eb`) · **1 PR** · ไม่มี migration · ไม่มี env ใหม่ · ใช้คู่กับ [DOCS_SYNC_CONTRACT.md](DOCS_SYNC_CONTRACT.md)
> ระดับงาน: **ระดับ B** (แตะ data layer / API / flow ออกจากระบบ) → บังคับผ่าน `qa` + `security` ก่อน boss merge · เลขรุ่นที่เสนอ: **v1.3.0** (MINOR — หน้าตาเปลี่ยนที่ผู้ใช้เห็น)
> Issue: ใบหลัก #67 · ปิด #61 #62 #63 ในรอบนี้ · #65 #66 ไม่อยู่ในรอบนี้

---

## 0. เป้าหมาย (feedback boss 2026-12-06)
- **ข้อเท็จจริงก่อนรอบนี้:** ยังไม่เคยแก้ความเร็ว/ความลื่นเลย (#61–#63 เป็นแค่ backlog) — รอบนี้ต้องเห็นผลจริงบนมือถือ
- **หน้าโหลด:** เอากล่องสี่เหลี่ยม (skeleton) · คำว่า "กำลังโหลด…" ที่มองเห็น · เส้น progress ด้านบน **ออกทั้งหมด** → แทนด้วย **แมวขยับดุ๊กดิ๊กตรงกลาง**
- **ลื่น:** สลับหน้ามี fade · ไม่กระพริบแล้วโผล่พรึบ · กดหลายจุดไม่กระตุก
- **เร็ว:** หลังบ้านลดเวลาจริง มีตัวเลขก่อน-หลัง · ห้ามอ้างว่าเร็วขึ้นถ้าไม่มีตัวเลข
- **ความปลอดภัยและความถูกต้องเท่าเดิม:** ไม่ทำ D-1/D-2/D-3 (#66 · cache session ใน cookie, `staleTimes`, `cacheComponents`) · ข้อมูลที่ API ตอบต้องเหมือนเดิมทุกไบต์
- **Web Push:** research + ADR ร่างเท่านั้นในรอบนี้ (ลงมือรอบถัดไปหลัง boss ตัดสิน)

## 1. หน้าโหลดแบบแมว (`ux` → `frontend`)
- **L1 ดีไซน์ (ux):** ท่าแมวดุ๊กดิ๊กจากแมวของแบรนด์ (`src/components/brand/Cat.tsx`) · ทำด้วย SVG + CSS animation เท่านั้น (ไม่ใช้ GIF/วิดีโอ/ไลบรารีแอนิเมชัน — ไฟล์เล็ก ผ่าน CSP เดิม) · loop ~0.8–1.2 s นุ่มตา · สีจาก tokens ทั้งสว่าง/มืด · ขนาดกลางจอสำหรับทั้งหน้า และขนาดเล็กสำหรับโหลดเฉพาะส่วน · `prefers-reduced-motion` = แมวนิ่ง · อัปเดต `UI_DIRECTION` (§5 สถานะโหลด) ให้ตรงนโยบายใหม่
- **L2 ทั้งหน้า (frontend):** `src/app/(app)/loading.tsx` และ `src/app/loading.tsx` → แมวกลางจอ ไม่มีกล่อง ไม่มีข้อความที่มองเห็น · **ข้อความสำหรับ screen reader ยังต้องมี** (ซ่อนด้วย visually-hidden + `role="status"` · ข้อความจาก `messages/*.json` ทั้ง TH/EN — ห้าม hard-code)
- **L3 กันกระพริบ:** แมวโผล่ก็ต่อเมื่อโหลดนานเกิน ~200 ms · ถ้าโผล่แล้วให้ค้างอย่างน้อย ~300 ms ก่อนหาย (กันแวบเดียว) · หน้าโหลดเร็ว = ไม่เห็นแมวเลย เปลี่ยนหน้าทันทีพร้อม fade (§2) · ตัวเลขสุดท้ายให้ ux+frontend ตัดสินจากการลองจริง แล้วจดเหตุผลในคอมเมนต์
- **L4 โหลดเฉพาะส่วน:** จุดที่ตอนนี้ใช้ skeleton/ข้อความโหลด (`cal-loading` · `home-loading` · `notif-loading` · `free-loading` · `routine-mine-loading` · `ics-preview-loading` · `skeleton-hold`) → แมวขนาดเล็กกลางพื้นที่นั้น · ลบ `SkeletonHold` / `useMinSkeleton` / กล่อง `.skeleton*` ที่ไม่ใช้แล้ว
- **L5 เอาเส้น progress ด้านบนออก:** `NavProgress` (ใน `src/app/layout.tsx`) + `nav-start.ts` และจุดที่เรียกมันทั้งหมด (`grep -rn nav-start src` — ฟอร์ม login/signup, sheet นัด, กลุ่ม, ลิงก์แชร์ ฯลฯ) · ไม่ทิ้งโค้ดตาย · ถ้าจุดไหนใช้ nav-start เพื่อกันกดซ้ำ ให้คงการกันกดซ้ำไว้ด้วยวิธีอื่น (F2)
- **ไม่เปลี่ยน:** วงหมุนในปุ่มตอนกดส่ง (`BusyButton`/`Spinner` · R6E-10) — เป็น feedback ของปุ่ม ไม่ใช่หน้าโหลด
- **testid:** ใช้ชื่อเดิมของแต่ละจุดต่อได้ (ให้ e2e เดิมหาเจอ) หรือเปลี่ยนแล้วแก้ e2e ให้ครบ (test)

## 2. ลื่นตา (`frontend` · `ops`)
- **F1 fade สลับหน้า:** เนื้อหาหน้าใหม่ fade-in ~150–200 ms (View Transitions ของ React/Next ถ้าใช้ได้กับ Next ที่ใช้อยู่และเบราว์เซอร์ที่ไม่รองรับต้องเปลี่ยนหน้าปกติไม่พัง · ไม่อย่างนั้นใช้ CSS fade บน `<main>`) · TabBar / TopBar ไม่กระพริบ · reduced-motion = ไม่มีแอนิเมชัน · ถ้าต้องเปิด flag ใน `next.config.ts` → **ops** เป็นผู้แก้ไฟล์นั้น
- **F2 กดรัวไม่กระตุก:** ไล่ทุกปุ่มที่ยิง API ให้ปิดระหว่างรอ (บางจุดมี `busy` แล้ว) · การนำทางที่ยังไม่ใช้ `useTransition`/`startTransition` · Link หลักใน TabBar prefetch · กดแท็บเดิมซ้ำไม่โหลดซ้ำ
- **F3 Sheet/dialog:** เปิด-ปิดมี fade+slide สม่ำเสมอทุกตัว (`src/components/shell/Sheet.tsx`) · โฟกัส/aria เดิมไม่ถอยหลัง
- **เกณฑ์:** e2e 375/390/768 × TH/EN × สว่าง/มืด ผ่าน · ไม่มี layout shift ใหม่ · ไม่มีแอนิเมชันเมื่อ reduced-motion

## 3. เร็วขึ้น (`test` → `platform` · `frontend`)
- **P0 วัดก่อนแก้ (test):** ใช้ `tests/perf/r7-baseline.test.ts` เก็บจำนวน query + เวลาเซิร์ฟเวอร์ต่อเส้นทาง (หน้าหลัก `/`, `/calendar`, `/groups/[gid]`, หน้านัด `/appointments/[id]`, `/notifications`, `/me` + API หลัก) **ก่อนแตะโค้ด** และวัดเวลาเห็นเนื้อหาบน local production build (Playwright มือถือ 390) · เขียนผลที่ `docs/reports/perf-ux-baseline.md` · ห้ามแต่งตัวเลข
- **P1 รวม query เป็นรอบเดียว (platform):** query ที่อ่านแบบไม่ขึ้นต่อกันตามลำดับ → `db.batch([...])` (Drizzle + libSQL ส่งรอบเดียว) · ห้ามย้ายการอ่านที่ต้องอยู่ใน transaction ออกมา · ห้ามข้ามการตรวจสิทธิ์/membership ก่อนอ่านข้อมูล (กฎ 6) — ลำดับ "ตรวจสิทธิ์ก่อน อ่านทีหลัง" ต้องคงเดิม
- **P2 คู่ขนาน (platform · frontend):** งานที่ไม่ขึ้นต่อกันใน page/layout ใช้ `Promise.all` · ส่วนที่ช้าแยก `<Suspense>` ให้ส่วนอื่นขึ้นก่อน (ส่วนที่ยังรอแสดงแมวเล็ก L4)
- **P3 ออกจากระบบล้าง cache (frontend · #63):** logout และ logout-all ใช้การนำทางแบบเต็มหน้า (`window.location.replace("/login")`) ให้ router cache/หน่วยความจำฝั่ง client หายหมด · e2e: ออกจากระบบแล้วกด Back ต้องไม่เห็นข้อมูลคนเดิม · ถ้าต้องแตะ API ฝั่งเซิร์ฟเวอร์ → auth
- **เกณฑ์:** JSON ที่ API ตอบ **เหมือนเดิมทุกไบต์** (เทสต์เดิมทั้งหมดผ่าน) · `r7-baseline` ปรับเพดาน round-trip ลงตามจริง (กันถอยหลัง) · รายงานหลังแก้ใน `docs/reports/perf-ux-baseline.md` ตารางก่อน-หลัง · ถ้าบางหน้าไม่เร็วขึ้น ให้เขียนตรงๆ ว่าไม่เร็วขึ้นพร้อมเหตุผล

## 4. Research Web Push (`architect` · เอกสารเท่านั้น)
- **W1** `docs/research/WEB_PUSH.md` พร้อมแหล่งอ้างอิง (เอกสาร Apple/WebKit, Chrome/Android, MDN, web.dev, Vercel):
  - รองรับที่ไหน: iOS/iPadOS (รุ่นขั้นต่ำ · ต้อง Add to Home Screen ผ่าน Safari · ต้องกดขอสิทธิ์จากการแตะของผู้ใช้) · Android Chrome (ติดตั้ง/ไม่ติดตั้ง) · เดสก์ท็อป
  - ของที่ต้องมี: manifest (มีอยู่แล้วหรือยัง) · service worker · VAPID · ตารางเก็บ subscription (migration) · การส่งจากเซิร์ฟเวอร์ (ไลบรารี/Vercel function/cron เดิม) · ลบ subscription ที่หมดอายุ (410)
  - ส่งอะไร: แจ้งเตือนเดียวกับกระดิ่ง · ใช้กับ LINE OA อยู่ร่วมกันยังไง (ซ้ำไหม · ผู้ใช้เลือกได้ไหม)
  - ความเป็นส่วนตัว: ข้อความบนหน้าจอล็อก (ชื่อนัด/ชื่อกลุ่มโชว์ได้ไหม หรือควรมีโหมดไม่โชว์รายละเอียด) · ข้อมูลที่ส่งผ่าน push service ของ Apple/Google
  - ความปลอดภัย: เก็บ subscription ผูกกับผู้ใช้ · ลบเมื่อ logout-all/ถูกลบ · CSP/service worker scope · rate limit
  - ต้นทุนและข้อจำกัด: ฟรีไหม · เพดาน · ความน่าเชื่อถือบน iOS
- **W2** ร่าง ADR สถานะ **Proposed** ที่ `docs/research/ADR_0018_WEB_PUSH_PROPOSED.md` (ไม่วางใน `docs/adr/` เพราะ `tests/ops/docs-sync.test.ts` ห้าม ADR ค้างสถานะ Proposed · ย้ายเข้า `docs/adr/0018-web-push.md` เมื่อ boss ตัดสิน) พร้อมข้อที่ boss ต้องตัดสิน · **ไม่เขียนโค้ด** · ลงมือรอบถัดไปหลัง boss ตัดสิน (มี migration + env ใหม่ → ต้อง boss รัน migration ก่อน merge)

## 5. ขอบเขตบทบาท
| บทบาท | งาน |
|---|---|
| ux | L1 · คีย์ข้อความ screen reader ใน `messages/*.json` · UI_DIRECTION |
| frontend | L2–L5 · F1–F3 · P2 (ฝั่ง page/Suspense) · P3 |
| platform | P1 · P2 (ฝั่ง data/service) |
| ops | `next.config.ts` (ถ้า F1 ต้องใช้ flag) · CHANGELOG [Unreleased] · เสนอเลขรุ่น |
| test | P0 · ปรับ `tests/e2e/r6e-loading.spec.ts` และ e2e ที่อ้าง skeleton/nav-progress · e2e ใหม่ของ L3/F1/P3 · เพดาน `r7-baseline` |
| architect | W1–W2 |
| secretary | HANDOFF/PROGRESS (รวมแก้ข้อความ "จะเปิด Dependabot คืนหลัง merge" → เปิดแล้ว 2026-12-06 · alert = 0) · README/quickstart ถ้าภาพหน้าโหลดเปลี่ยน |
| qa | ตรวจอิสระทั้งรอบ · 375/390/768 × TH/EN × สว่าง/มืด · a11y · ทดลองว่าแมวไม่แวบเมื่อโหลดเร็ว · ไม่ถอยหลัง |
| security | P1–P3 (ลำดับตรวจสิทธิ์ · JSON ไม่รั่วเพิ่ม · logout ล้างจริง) · CSP ไม่ถูกผ่อน · อ่าน W1/W2 ด้านความเป็นส่วนตัว |
| auth | เฉพาะถ้า P3 ต้องแตะ `src/app/api/auth` หรือ session |

## 6. นอกขอบเขต
- D-1/D-2/D-3 (#66) · ลดนาที CI (#65) · โค้ด Web Push · migration ใดๆ · เปลี่ยน CSP · เปลี่ยนหน้าตาส่วนอื่นนอกจากสถานะโหลด/แอนิเมชันเปลี่ยนหน้า

## 7. เกณฑ์ผ่านทั้งรอบ
- `npx tsc --noEmit` · `npx eslint .` · `npx vitest run` · e2e ทั้งชุดบน CI · `npm run build` ผ่าน
- ตาราง perf ก่อน-หลังใน PR (จำนวน query + เวลา) · บอกตรงๆ ถ้าส่วนไหนไม่ดีขึ้น
- ไม่เห็นกล่องสี่เหลี่ยม · ไม่เห็นคำว่า "กำลังโหลด" · ไม่มีเส้น progress ในทุกหน้าของแอป
- qa ผ่าน · security ผ่าน (ไม่มี 🔴/🟡 ค้าง)

## 8. หลัง boss merge
- boss ลองบนมือถือจริง (iPhone ที่ติดตั้งลงหน้าจอ) ว่ารู้สึกลื่น/เร็วขึ้น · ถ้าไม่ผ่านความรู้สึก main เปิดรอบแก้ต่อทันที
- boss ออกรุ่น `npx tsx scripts/release.ts 1.3.0` (ไม่บังคับ)
- main เสนอรอบ Web Push จาก ADR 0018 ให้ boss ตัดสิน
