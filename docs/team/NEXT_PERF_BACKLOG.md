# NEXT_PERF_BACKLOG — งานถัดไป: ลื่นขึ้น เร็วขึ้น (ยังไม่เริ่ม · ยังไม่มี contract)

> จดเมื่อ 2026-12-02 โดย secretary (Antigravity · Claude Opus 5.5) ตามคำขอ boss · ตรวจกับโค้ดบน `main` `66cfc4c`
> สถานะ: **backlog เท่านั้น** — boss บอกว่าจะกลับมาทำวันหลัง · ก่อนเริ่มต้องมี contract (กฎเหล็กข้อ 1) และเลือกระดับงานตาม `AGENTS.md` §3
> ที่มา: boss ลองปรับอีกโปรเจกต์ (Next.js + Neon/PostgreSQL) แล้วอยากได้แนวเดียวกันที่นี่ — **ต้องแปลงให้เข้ากับ stack ของ maewmeet** (Turso/libSQL + session PIN ของเราเอง ไม่ใช่ better-auth/Neon)
> เป้าหมาย boss: เร็วขึ้น ลื่นตาขึ้น (fade in/out ตอนสลับหน้า/กดหลายจุด ไม่กระตุก) · หลังบ้านไวขึ้น · **ความถูกต้องและความปลอดภัยต้องเท่าเดิมหรือดีกว่า**

## 0. ก่อนเริ่ม (ทำก่อนอย่างอื่น)
1. เปลี่ยน repo กลับเป็น **Public** (Actions ฟรีไม่จำกัดนาที) แล้วเปิด **Dependabot security updates** (ปิดไว้ 2026-12-02 เพื่อประหยัดนาที CI ตอน repo เป็น private)
2. วัดก่อนแก้ (baseline): เวลาโหลดหน้าหลัก (`/calendar`, `/groups/[gid]`, หน้านัด) และจำนวน query ต่อหน้า/route — ใช้ `tests/**/r7-baseline.test.ts` ที่มีอยู่ล็อกจำนวน query · ไม่มีตัวเลขก่อน-หลัง = ห้ามอ้างว่า "เร็วขึ้น"

## 1. ของที่มีแล้ว (ไม่ต้องทำซ้ำ)
| แนวคิดจากอีกโปรเจกต์ | สถานะใน maewmeet | หลักฐาน |
|---|---|---|
| ตรวจ session ครั้งเดียวต่อ request (`React.cache`) | ✅ มีแล้ว | `src/app/_lib/session.ts` `getPageUser = cache(...)` · `src/app/(app)/groups/_lib/load.ts`, `appointments/_lib/load.ts` |
| session + user ใน query เดียว | ✅ มีแล้ว (R7 B-1 JOIN) | `src/app/_lib/session.ts` คอมเมนต์ R7 B-1 |
| Function region ใกล้ฐานข้อมูล | ✅ boss ตั้ง Vercel `hnd1` คู่กับ Turso ญี่ปุ่น (2026-11-01) — ตั้งใน dashboard ไม่ใช่ `vercel.json` | `docs/NEXT_PHASE.md` "งานตั้งค่าที่ boss ทำเอง" |
| `router.refresh()` หลัง mutation สำเร็จ | ✅ มีแล้วเกือบทุกจุด | `src/components/groups/*`, `account/*`, `appointments/AppointmentDetail.tsx` |
| skeleton ตอนโหลด + แถบ progress ตอนนำทาง | ✅ `loading.tsx` + NavProgress + skeleton ค้างขั้นต่ำ 250 ms (R15a) | `src/app/(app)/loading.tsx` · `tests/e2e/r6e-loading.spec.ts` |
| ลด query RSVP แบบไม่เสี่ยง | ✅ R15b §3 | `docs/contracts/R15_CONTRACT.md` §3 |

## 2. ทำได้ — หน้าบ้าน (ลื่นตา) · ระดับ A
- **F-1 fade ตอนสลับหน้า:** ใช้ View Transitions (React 19 `<ViewTransition>` / Next `experimental.viewTransition`) หรือ CSS fade-in สั้นๆ (~150–200 ms) บนเนื้อหาหน้า · ต้องเคารพ `prefers-reduced-motion` · ห้ามทำให้ skeleton ขั้นต่ำ 250 ms (R15a) เพี้ยน · ทั้งธีมสว่าง/มืด
- **F-2 กดรัวหลายจุดไม่กระตุก:** ปุ่มที่ยิง API ปิดระหว่างรอ (บางจุดมี `busy` แล้ว — ไล่ให้ครบ) · ใช้ `startTransition`/`useTransition` กับการนำทางที่ยังไม่ใช้ · ตรวจว่า Link หลักใน bottom nav prefetch อยู่
- **F-3 Bottom sheet / dialog:** เปิด-ปิดมี fade/slide สม่ำเสมอทุกตัว (`src/components/shell/Sheet`)
- เกณฑ์: e2e 375/390/768 × TH/EN × light/dark ผ่าน · ไม่มี layout shift ใหม่ · reduced-motion = ไม่มีแอนิเมชัน

## 3. ทำได้ — หลังบ้าน (ไวขึ้น) · ระดับ B (แตะ data layer / API / ข้อมูลคน → ต้องผ่าน security)
- **B-1 รวม query อิสระเป็นรอบเดียว:** Drizzle + libSQL รองรับ `db.batch([...])` (ส่งหลาย query ใน round-trip เดียว) — ไล่หน้าที่อ่านหลาย query แบบไม่ขึ้นต่อกันตามลำดับ (เช่น หน้ากลุ่ม, ปฏิทิน, หน้าตั้งค่า/แอดมิน) · ตอนนี้ `src/lib/data` ยังไม่มี `.batch(` · เกณฑ์เดียวกับ R15b §3: **JSON ผลลัพธ์เท่าเดิมทุกไบต์** · `r7-baseline` ล็อกจำนวน round-trip ใหม่ · ห้ามย้ายการอ่านที่ต้องอยู่ใน transaction ออกมา
- **B-2 ทำงานคู่ขนานในหน้า:** ส่วนที่ไม่ขึ้นต่อกันใช้ `Promise.all` / แยก `<Suspense>` ให้ส่วนที่ช้าไม่บล็อกทั้งหน้า
- **B-3 ออกจากระบบล้าง client cache:** ตอนนี้ `src/components/auth/AccountActions.tsx` ใช้ `router.replace("/login")` + `router.refresh()` → พิจารณา `window.location.replace("/login")` ให้ล้าง router cache/หน่วยความจำทั้งหมด (กันเครื่องที่ใช้ร่วมกันกด Back แล้วเห็นหน้าคนก่อน) · ทำทั้ง logout และ logout-all

## 4. ต้องให้ boss ตัดสิน — มีข้อแลกเปลี่ยนด้านความปลอดภัย/ความถูกต้อง (ค่าเริ่มต้น: **ไม่ทำ**)
- **D-1 cache session ใน cookie เข้ารหัส 60 วินาที (JWE):** ขัดกับ ADR 0002 §4 ที่อ่าน session/`is_admin`/`must_change_pin` สดจาก DB ทุก request → ถ้าทำ การแบน/ถอนสิทธิ์/ออกจากระบบทุกเครื่องจะช้าได้ถึง 60 วินาที · ตอนนี้ session เป็น JOIN เดียวที่ region เดียวกันอยู่แล้ว ได้ไม่คุ้มเสีย · ถ้าจะทำต้องมี ADR ใหม่ + security
- **D-2 `experimental.staleTimes.dynamic`:** ทำให้กดกลับหน้าเดิมเร็ว แต่ข้อมูลกลุ่มที่สมาชิกคนอื่นเพิ่งแก้อาจเก่าได้ตามจำนวนวินาทีที่ตั้ง · ถ้าทำให้ค่าต่ำ (เช่น ≤ 30 s) และยืนยันว่าทุก mutation เรียก `router.refresh()` แล้ว
- **D-3 เปิด `cacheComponents`:** ADR 0001 §1 ห้ามใน v1 (ทุกหน้าอ่าน cookie ธีม/ภาษา/session) — ไม่ทำโดยไม่มี ADR ใหม่

## 5. เพิ่มเติมที่ควรทำในรอบเดียวกัน
- **เทสต์ไม่นิ่ง:** `tests/e2e/r6e-loading.spec.ts:155` (skeleton ≥ 385 ms) ล้มบน CI `main` run `46740891408` ได้ 379 ms — ไม่เกี่ยวกับโค้ด (PR #60 ผ่านด้วยโค้ดเดียวกัน) · ต้องปรับเกณฑ์ให้ทนความคลาดเคลื่อนของเครื่อง CI โดยยังจับบั๊กจริงได้ (เจ้าของ: test)
- **ลดนาที CI (ops):** e2e 4 shard × ~35 นาที ≈ 160 นาที/รอบ และรันซ้ำทั้งตอน PR และตอน push `main` → พิจารณาไม่รัน e2e ซ้ำบน push `main` (ต้องแก้ ruleset ที่บังคับ check `e2e (Playwright) (1..4)` ให้สอดคล้อง) · สำคัญถ้า repo ยังเป็น private
- **วัดผลหลังแก้:** แนบตัวเลขก่อน-หลังใน PR (เวลาโหลด + จำนวน query) · ห้ามแต่งตัวเลข

## 6. บทบาทที่คาดว่าเกี่ยวข้อง (ยืนยันใน contract)
frontend (§2, B-3) · platform (B-1, B-2) · auth (B-3 ถ้าแตะ flow logout ฝั่งเซิร์ฟเวอร์) · ops (`next.config.ts` ถ้าทำ D-2/F-1, CI) · test (เทสต์ไม่นิ่ง, baseline) · qa + security (ผู้ตรวจอิสระ คนละโมเดล)
