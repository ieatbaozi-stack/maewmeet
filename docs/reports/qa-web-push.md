# QA WEB_PUSH — ตรวจอิสระทั้ง branch

> ผู้ตรวจ: qa (อิสระ) · branch `feat/web-push` เทียบ `main` (ตรวจที่ HEAD 5b444fb; commit ถัดมา b1472a0 เป็นรายงาน security ล้วน) · ตรวจ 2026-12-08
> เทียบ: `docs/contracts/WEB_PUSH_CONTRACT.md` §5 + `docs/adr/0018-web-push.md` Test requirements 1–9 + `docs/design/WEB_PUSH_UI.md`

## Verdict: ผ่าน
ไม่พบ Blocker · ไม่ต้องแก้โค้ด (ไม่มี commit แก้ของ qa — มีแต่ commit รายงานนี้) · CI ทุกขั้นที่รันในเครื่องได้เขียว · ข้อสังเกต 🟢 ท้ายรายงาน
ที่ยังไม่ปิดและ qa ปิดให้ไม่ได้: **ข้อ 10 ของ ADR (ทดสอบมือบนเครื่องจริง D7)** และการยืนยัน allowlist โฮสต์ push service กับ endpoint จริงของ iPhone/Android (boss ทำบน preview ก่อน merge)

## คำสั่งที่รันจริง (ทุกขั้นของ `.github/workflows/ci.yml` ที่รันในเครื่องได้)
Node ในเครื่อง = v26.13.0 (CI ใช้ 24) · ไม่มี Python
| job / ขั้น | คำสั่ง | ผล |
|---|---|---|
| lint | `npm run lint` | ผ่าน (ไม่มี warning) |
| lint | `bash .github/scripts/check-env-example.sh .env.example` | ผ่าน |
| lint | `bash .github/scripts/check-style-literals.sh src` | ผ่าน (ไม่มี hex/px นอก tokens — `push.css` ใช้ var(--*) ล้วน) |
| typecheck | `npm run typecheck` | ผ่าน |
| test + migration | `npm run db:check` | "Everything's fine" |
| test + migration | `npx drizzle-kit migrate` ×2 บน DB ว่าง (env สุ่ม แบบ ci-env.sh) | สำเร็จทั้งสองรอบ (migrate ซ้ำได้) |
| test + migration | `npx vitest run --reporter=agent` ทั้งชุด | **203 ไฟล์ผ่าน · 2 ไฟล์ล้ม · 6925 tests ผ่าน / 2 ล้ม / 19 skip** (168 วินาที) |
| build | `npm run build` (ใน worktree scratch ชั่วคราว ลบแล้ว · ไม่มี env VAPID) | สำเร็จ (Node 26 จึงข้ามขั้นยืนยัน Node 24 ใน job build) |
| contrast | `npm run contrast` | 330 คู่ ไม่ผ่าน 0 · ต่ำสุด 4.54:1 · token มืดตรงกัน |
| e2e | `E2E_PORT=3187 npx playwright test --workers=4 --reporter=line` **ทั้งชุด 3 project** บน production build ใน worktree scratch | **1126 passed · 158 skipped · 0 failed** (22.8 นาที) |

เทสต์ที่ล้ม 2 ตัว = ปัญหาเครื่อง ไม่ใช่ของใหม่ (ไม่เกี่ยวกับ push):
- `tests/calendar/free-time.test.ts` oracle.py — ไม่มี Python (`status 9009`)
- `tests/ops/health.test.ts` "รูป body ตามสัญญา + argon2 … Node 24" — `process.version` เป็น v26 (assertion `push: false` ในไฟล์เดียวกันถึงบรรทัดนั้นผ่าน)
(`config-hygiene` / `release` CLI ที่หมายเหตุเครื่อง boss บอกว่าอาจล้ม — ครั้งนี้ผ่านหรือไม่ถูกเรียก ไม่มีชื่ออื่นล้ม)

## ไม่มี env VAPID = เหมือน v1.3.0 (ตรวจเอง ไม่พึ่ง e2e เพราะ e2e ใส่คีย์ทดสอบทุก spec)
build ใน worktree แล้ว `next start` พอร์ต 3187 โดย **ไม่ตั้ง VAPID_*** + Playwright สมัครผู้ใช้จริง (mobile-390, ให้สิทธิ์ notifications):
- `/api/health` → `"push":false` · ok:true
- `/me`: ไม่มี `data-testid="me-push"` (การ์ดไม่เรนเดอร์) · `navigator.serviceWorker.getRegistrations()` = **0** หลังรอ 1.5 วินาที (ไม่ลงทะเบียน sw)
- หน้าหลัก: ไม่มีแถบชวน (`push-prompt` = 0)
- `GET /api/me/push` → 200 `{"available":false,"vapidPublicKey":null,"preview":"full","devices":[]}` · `PUT /api/me/push/subscription` → 503 `FEATURE_DISABLED`
- `notify()` ไม่เขียน outbox เมื่อไม่มี env: ไล่โค้ด `notify.ts` (`if (vapidConfig(getEnv()) !== null)`) + เทสต์ `web-push.test.ts` "ไม่มี env VAPID = ไม่เขียน outbox" ผ่านในชุดเต็ม
- `/sw.js` ยังถูกเสิร์ฟ (ไฟล์ static) แต่ไม่มีใครลงทะเบียน — ไม่มีผลกับ v1.3.0
- `getVapidPublicKey()` ใน layout เรียก `getEnv()` ซึ่งเป็นพฤติกรรมเดิมของหน้าที่ล็อกอินอยู่แล้ว

## เกณฑ์ผ่านใน contract §5
| เกณฑ์ | ผล | หลักฐาน |
|---|---|---|
| ADR ข้อ 1–9 ครบ · CI เขียว | ผ่าน (ข้อ 10 = ทดสอบมือ รอ boss) | ตารางด้านล่าง |
| ไม่มีความลับใน log/DB นอกตารางที่กำหนด · สิทธิ์ที่เซิร์ฟเวอร์ · ไม่รับ userId จาก client | ผ่าน | อ่าน `services/push.ts`: ทุกฟังก์ชัน `authorize(actor,'self.*')` + `asUser(actor).id` · schema `.strict()` · DELETE ของคนอื่น = 404 เหมือนไม่มี · `web-push.test.ts` ข้อ 5/7 + `web-push-authz.test.ts` ผ่าน · log ใน dispatch มีแต่จำนวน |
| ไม่มี env = เหมือน v1.3.0 | ผ่าน | หัวข้อด้านบน |
| TH/EN × สว่าง/มืด × 375/390/768 · a11y | ผ่าน | หัวข้อ UI ด้านล่าง |
| qa + security ผ่าน | qa ผ่าน · security ดู `security-web-push.md` | — |
| ทดสอบมือบนเครื่องจริง D7 บันทึกใน docs/reports | **ยังไม่ทำ (boss)** | — |

## ADR 0018 Test requirements
| ข้อ | ผล | หลักฐาน |
|---|---|---|
| 1 payload | ผ่าน | `web-push-payload.test.ts` วนจาก NOTIFICATION_KINDS × th/en × full/hidden: คีย์ครบ · ≤ 3993 ไบต์ (รวมชื่อยาว 3000 ตัว) · hidden ไม่มีชื่อ · path ภายในเท่านั้น · `tests/i18n/push-messages.test.ts` |
| 2 outbox | ผ่าน | `web-push.test.ts` ข้อ 2 (แถว = ผู้รับ × เครื่อง · ไม่มี env ไม่เขียน · ตัดด้วยเพดาน unread ไม่มี push · rollback ทั้งก้อน) — ไล่โค้ด `notify()`: `byUser.get(...)!` ปลอดภัยเพราะ `userIds` ถูกกรองด้วยเพดานก่อนสร้าง rows |
| 3 dispatcher | ผ่าน | ตาราง §5 ครบทุกแถว (201/404/410/413/429+Retry-After/5xx/timeout/redirect/read/superseded/not_visible/vapid-changed/reminder stale) · after() × cron ไม่ส่งซ้ำ · JWT ใช้ซ้ำต่อ aud · ไล่ `dispatch.ts` ทุกเส้นทางแล้วไม่พบ race (claim ก่อนส่ง, serialized) |
| 4 วงจรชีวิต | ผ่าน | logout ลบเฉพาะ session · logout-all/เปลี่ยน PIN/ระงับ/ลบบัญชี/หมดอายุ · สลับบัญชี endpoint เดิม · เพดานเครื่อง |
| 5 สิทธิ์ | ผ่าน | manifest 5 รายการ (`self.read/update`) + 401 + A×B (404 ไบต์เท่ากัน) + คีย์เกิน = 400 |
| 6 SSRF/input + rate limit | ผ่าน | `endpoint.ts` allowlist ชื่อโดเมนล้วน · `url.href !== raw` กันรูปแปลก · เทสต์ 400 ครบ + 429 |
| 7 ไม่มีความลับใน log/last_error | ผ่าน | เทสต์ flow เต็ม · `reasonOf` รับเฉพาะคำล้วน |
| 8 header/CSP | ผ่าน | `tests/ops/headers.test.ts` + curl จริง: `/sw.js` → `Cache-Control: no-cache, no-store, must-revalidate`, CSP เดิม (`worker-src 'self'`) |
| 9 service worker + e2e | ผ่าน | `tests/ui/push-sw.test.ts` (static) + `web-push.spec.ts` ผ่านทั้ง 3 project: ลงทะเบียน sw จริง · เปิด/ปิด/ทดสอบ/ลบเครื่อง/สวิตช์ซ่อน · ไม่รองรับ/iPhone/blocked · แถบชวน D4 · `default` ≠ error · logout → unsubscribe · TH/EN × สว่าง/มืด × 375/390/768 · การรับ push จริงใน CI ทำไม่ได้ (Chromium ไม่มี push service → ใช้ pushManager ปลอม ตามที่ผู้ทำเขียนเหตุผลไว้ใน `support/push.ts`) |
| 10 ทดสอบมือ | **ยังไม่ทำ** | boss (D7) |

## `public/sw.js`
ไล่ทั้งไฟล์: มีเฉพาะ install/activate/push/notificationclick · **ไม่มี** `fetch` listener, cache, `importScripts` · push แสดงเสมอ (payload เสีย → ข้อความกลางตามภาษาเครื่อง; `showNotification` ล้ม → ลองแบบเปล่า) · `safePath`: ต้องขึ้นต้น `/` ไม่ใช่ `//` ไม่มี `\` ไม่มีอักขระควบคุม และ `new URL(...).origin` ต้องเท่า origin เดิม ไม่งั้น `/notifications` · `notificationclick` ใช้ `safePath` ก่อน `openWindow/navigate` เสมอ · ไอคอน `/brand/app/icon-192.png` มีอยู่จริง

## migration 0008
อ่าน `drizzle/0008_r19_web_push.sql`: CREATE TABLE + INDEX + `ALTER TABLE … ADD` สามตัว · **ไม่มี** `__new_`/DROP/PRAGMA ในคำสั่ง (คำเหล่านี้ปรากฏเฉพาะใน comment หัวไฟล์ที่อธิบายเหตุผล) · คอลัมน์ใหม่ nullable/มี default → v1.3.0 รันคู่ระหว่าง deploy ได้ · `drizzle-kit migrate` ซ้ำ 2 รอบ สำเร็จ · `db:check` ผ่าน · `tests/platform/migration-0008.test.ts` ผ่าน

## UI (`WEB_PUSH_UI.md`) — ภาพหน้าจอจริงจาก e2e บน build ใน worktree
ดูภาพ 375 (การ์ดเปิดอยู่ th/สว่าง + en/มืด · iPhone ติดตั้ง th/สว่าง · blocked en/มืด · แถบชวน th/สว่าง + en/มืด) และ 768 (แถบชวน th/สว่าง) ด้วยตา:
- ครบทุกสถานะที่ spec ระบุ (unavailable/ios-install/unsupported/off/enabling/on/blocked/error/test sent) ผ่านโค้ด `PushSection` + e2e `data-state` · ป้ายสถานะเป็นข้อความเสมอ (ไม่ใช้สีอย่างเดียว) + ไอคอน
- ไม่ล้นจอ ไม่มีเลื่อนแนวนอน (`checkLayout` ของ e2e ตรวจเลย์เอาต์/เป้าแตะ ≥ 44px ผ่านทุก viewport) · ปุ่มเต็มกว้างสูงเท่า `--tap` · ปุ่ม "ลบ/Remove" ต่อเครื่องกว้างพอ มี `aria-label` ระบุวันที่ · 768: แถบชวนข้อความซ้าย ปุ่มเรียงแถวขวา ตาม spec
- คอนทราสต์ (คำนวณเองจาก tokens): danger-ink บน accent-soft (ข้อความ error ในแถบชวน) สว่าง 6.90 / มืด 7.28 · ink-muted บน surface-2 5.67 / 6.13 · free-ink/free 6.46 / 8.27 · warn-ink/warn 6.80 / 8.43 · accent-soft-ink/accent-soft 7.86 / 8.54 — ผ่าน ≥ 4.5 ทั้งหมด
- a11y: `<section aria-labelledby>`, `aria-busy`, สวิตช์ `role="switch"` + `aria-checked` + `aria-labelledby/-describedby`, `role="alert"` ข้อผิดพลาด, `role="status"` ผลลัพธ์, แถบชวน `role="region"` + `aria-label`, ย้ายโฟกัสไปหัวหน้าเมื่อปิดแถบ (ไม่ปล่อยโฟกัสหาย)
- Anti-slop: พื้นเรียบ ไม่มี gradient/เงาใหม่/อีโมจิ/เลขสุ่ม · ใช้คลาสกลางเดิม (`settings`, `btn`, `switch-row`) · รูปร่างตรงกับการ์ด LINE ที่อยู่ติดกัน · ไม่ซ้อนกับการ์ดแนะนำ (แถบชวนรอจนปิด IntroCard)
- ข้อความ TH/EN อ่านเป็นธรรมชาติ ไม่แปลตรงตัว ("ซ่อนรายละเอียดบนหน้าจอล็อก" / "Hide details on the lock screen" · iOS ติดตั้ง 4 ขั้นระบุชื่อปุ่มจริงของ iOS · "No thanks" / "ไม่ต้อง") · ชื่อแอปในข้อความแจ้งเตือน TH "แมวเจอกัน" / EN "maewmeet" ตาม spec

## Code review (สรุป)
- ตรง contract ไม่ทำเกินขอบเขต: LINE_KINDS/CSP ไม่ถูกแตะ · ไฟล์ที่แตะอยู่ในขอบเขตบทบาท (platform: schema/repos/services/integrations · frontend: sw.js/components · ops: next.config/env/OPERATIONS · architect: ADR/ARCHITECTURE · ux: messages/UI doc)
- สถาปัตยกรรม: UI → API → service → repo (ไม่ข้ามชั้น) · `deletePendingOutboxOfUser` และ `claimOutboxRow` ของ LINE ถูกจำกัด `channel = 'line'` — เพดาน LINE และการล้างคิวตอนยกเลิกการเชื่อมต่อไม่ปนกับแถว web_push (ตรวจแล้วว่าไม่ถอยหลัง) · VAPID env ตรวจรูป+คู่คีย์+subject ตอนบูต (ครบ 3 / ไม่มีเลย / ไม่ครบ = ล้ม) ตรงข้อกำหนด
- เทสต์ไม่ flaky: e2e ใช้ poll/expect ไม่ใช้ sleep · mock ที่ระดับ pushManager กับ POST `/test` เท่านั้น (API ที่เหลือยิงเซิร์ฟเวอร์จริง) · รัน e2e ทั้งชุด 1 รอบ 0 ล้ม (ยังไม่ได้รันซ้ำ 2 รอบตาม H5 ของ CI)
- ไม่มีความลับในโค้ด: `E2E_VAPID` เป็นคีย์ทดสอบที่ประกาศชัดว่าไม่ใช้นอกเทสต์ (public/private คู่ทดสอบ — ยอมรับได้ ไม่ใช่ของ preview/prod) · `.env.example` ผ่าน check-env
- commit: ทั้ง 18 commit ใน `main..HEAD` เขียนโดยบทบาท (`main`/`architect`/`platform`/`frontend`/`ux`/`ops`/`test`/`secretary`/`security`) อีเมล noreply `309017158+ieatbaozi-stack@users.noreply.github.com` และมี trailer `Co-Authored-By: Claude Opus 5.5` ครบทุกอัน
- เอกสารตรงของจริง: README (บูลเล็ต Web Push) · CHANGELOG [Unreleased] เสนอ v1.4.0 · `.env.example` · OPERATIONS ส่วน L (ลำดับ ก่อน merge ตรง contract §3/§6; health `push`) · ARCHITECTURE (ตาราง/route/env/cron/rate limit) · ADR 0018 Accepted · quickstart-th.html ปรับแล้ว — ตรงกับโค้ดที่อ่าน

## ข้อสังเกต (🟢 ไม่บังคับ ไม่ใช่ Blocker)
1. (🟢) **[ปิดแล้วที่ `599870f`]** `src/components/push/PushSection.tsx` — `<p className="push-note" role="status">` ถูกซ่อนด้วย `display:none` เมื่อว่าง (`push.css` `.push-note:empty`) แล้วโผล่ตอนมีข้อความ: live region ที่สลับ display อาจไม่ถูกประกาศโดย screen reader บางตัว · e2e ตรวจข้อความแสดงผลได้ถูกต้อง · ทางแก้ถ้าจะทำ: ใช้ `visibility`/คงองค์ประกอบไว้แล้วแสดงด้วยพื้นหลัง/ขนาดแทน *(แก้แล้วใน `599870f` ด้วย visually-hidden ใน `.push-note:empty`)*
2. (🟢) `PushProvider.disable` ปิดทับค่า `server` จาก closure (ใช้เป็น fallback เมื่อ `reload()` ล้ม) — ถูกต้องและปลอดภัยเพราะ fallback เท่านั้น ไม่ใช่บั๊ก
3. (ข้อมูล) allowlist โฮสต์ push service (`endpoint.ts`) ผู้ทำระบุเองว่าต้องยืนยันกับ endpoint จริงบน preview — ถ้า iPhone/Android ได้โฮสต์นอกรายการ `PUT` จะ 400 → ผู้ใช้เห็น "เปิดแจ้งเตือนไม่สำเร็จ" · เป็นรายการในขั้นทดสอบมือ D7 ของ boss

## ตรวจไม่ได้ / ไม่ได้ทำ
- ข้อ 10 (ทดสอบมือ iPhone/Android จริง, รับ push จริง, 410 หลังลบไอคอน) — ต้อง boss
- Lighthouse / CI บน Linux Node 24 / H5 (e2e เขียว 2 รอบ) — ผลจริงดูจาก CI
- ไม่ได้ลองรับ push จริงผ่าน push service (ไม่มีเครือข่ายภายนอก/ไม่มีเครื่องจริง) — ตรวจ dispatcher ด้วย push service จำลองของเทสต์ผู้ทำ
- e2e รอบเดียว ไม่ได้รันซ้ำตรวจ flaky

---

## ตรวจซ้ำส่วนแก้ท้ายรอบ (`git diff d399c8f..HEAD` · `599870f` + `a8aad74`)

> ผู้ตรวจซ้ำ: `qa` (อิสระ · Antigravity · Gemini 4 Hydrogen — คนละโมเดลกับรอบตรวจเต็มและตรวจเฉพาะส่วนแก้เพิ่มต่อจาก `d399c8f`) · ตรวจ 2026-12-09
> หมายเหตุ: **Claude `security` (Claude Opus 5.5) ตรวจเต็มรอบที่ `5b444fb` แล้ว และ boss ยกเว้นให้ตรวจส่วนแก้ท้ายรอบ (`d399c8f..HEAD`) ด้วย Antigravity ข้ามโมเดลแทน** (ดูผลด้าน security ใน `docs/reports/security-web-push.md`)

### Verdict รอบซ้ำ: ผ่าน
ไม่พบ Blocker · ไม่ต้องแก้โค้ดเพิ่ม · `ข้อสังเกต 1` และข้อพบด้าน security (`S1`, `S3`, `S4`) ปิดครบตามโค้ดและเทสต์ · lint / typecheck / style literals / env-example / contrast / db:check / ชุดเทสต์ที่เกี่ยวข้อง 24 ไฟล์ (715 passed, 1 skipped) ผ่านทั้งหมด

### ผลตรวจรายจุด (QA + Code review)
1. **ข้อสังเกต 1 — `.push-note:empty` (`src/components/push/push.css:25-26`, `src/components/push/PushSection.tsx:190-192`):**
   - เปลี่ยนจาก `display: none` เป็น `position: absolute; width: var(--border); height: var(--border); padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap;` (รูปแบบเดียวกับ `.sr-only` ใน `src/app/globals.css:110` บวก `padding: 0` เพื่อทับ padding ของ `.push-note` และใช้ `var(--border)` ไม่ฝ่ากฎ style literals)
   - `<p className="push-note" role="status" data-testid="me-push-note">` คืน `null` เมื่อ `note === null` จึงไม่มีช่องว่างภายใน element (`:empty` ทำงาน) คงอยู่ใน a11y tree ตลอดเวลา และไม่เพิ่มช่องว่างแถวใน `.settings` grid
2. **S1 — ปิดแจ้งเตือนค้างในถาดเมื่อออกจากระบบ (`src/components/push/push-client.ts:61-76`, `tests/ui/push-signout.test.ts`):**
   - `unsubscribeBestEffort(timeoutMs = 1500)` เรียก `reg?.getNotifications().then((list) => list.forEach((n) => n.close())).catch(() => undefined)` ก่อน `getSubscription()` / `unsubscribe()` ภายใต้ timeout เดิม · ผู้เรียกทุกจุด (`AccountActions.tsx:25`, `DeleteAccountSheet.tsx:43`) ใช้ฟังก์ชันนี้ · เทสต์ใหม่ 4 กรณี (ปิดแจ้งเตือน+unsubscribe, `getNotifications` reject, ไม่มี worker/registration, timeout ไม่บล็อก) ผ่านจริง
3. **S3 — ตรวจ endpoint ซ้ำตอนส่ง (`src/lib/integrations/push/client.ts:89-96`, `tests/notifications/web-push.test.ts:235-251`):**
   - `sendPush()` เรียก `checkPushEndpoint(target.endpoint)` ก่อนสร้าง request/ยิง `pushFetch()` → ไม่ผ่านคืน `{ outcome: 'dead', code: 'PUSH_HOST' }` ทันที ใช้ `checked.url.origin` / `checked.url.href` แทนสตริงดิบ · `dispatch.ts` ลง `dead` (`PUSH_HOST`) และ `services/push.ts` นับ `failed` · เทสต์จำลอง endpoint ผิดรูป/นอก allowlist ใน DB ทั้ง `dispatch()` และ `/api/me/push/test` ผ่านจริง
4. **S4 — ปฏิเสธคีย์ทดสอบ e2e บน deployed (`src/lib/shared/env.ts:87-91,153-158`, `tests/platform/env.test.ts:243-263`):**
   - `deployedEnvSchema` เทียบ `decodeBase64Url(env.VAPID_PUBLIC_KEY)` กับ `E2E_TEST_VAPID_PUBLIC_KEY_BYTES` (ตรงกับ `tests/e2e/support/env.ts:18` · ไม่มี private key ใน `src/`) และโยน `EnvError` ระบุชื่อตัวแปร `VAPID_PUBLIC_KEY` (ไม่มีค่าคีย์ใน error) สำหรับ `VERCEL_ENV` = `preview` | `production` · dev/test ยังใช้ได้ปกติ · เทสต์ `S4` ผ่านจริง
5. **วินัย git / ขอบเขต:**
   - commit `599870f` (`frontend`) และ `a8aad74` (`platform`) ใช้อีเมล `309017158+ieatbaozi-stack@users.noreply.github.com` และ trailer `Co-Authored-By: Gemini 4 Hydrogen <noreply@google.com>` · แตะเฉพาะไฟล์ในบทบาท + เทสต์ของงานนั้นตามกฎ 3 (และ `9a5b404` อัปเดตรายงาน `security-web-push.md` โดย `security`)

### คำสั่งที่รันซ้ำในเครื่อง Windows (หลัง `a8aad74`)
| รายการ | คำสั่ง | ผล |
|---|---|---|
| lint | `npm run lint` | ผ่าน (0 error/warning · `EXIT=0`) |
| style literals | `bash <(tr -d '\r' < .github/scripts/check-style-literals.sh) src` | ผ่าน (ไม่มี hex/px นอก tokens · `EXIT=0`) |
| env example | `bash <(tr -d '\r' < .github/scripts/check-env-example.sh) .env.example` | ผ่าน (`EXIT=0`) |
| typecheck | `npm run typecheck` | ผ่าน (`EXIT=0`) |
| contrast | `npm run contrast` | ผ่าน (330 คู่ · ไม่ผ่าน 0 · ต่ำสุด 4.54:1 · `EXIT=0`) |
| migration check | `npm run db:check` | ผ่าน ("Everything's fine" · `EXIT=0`) |
| unit/integration ที่เกี่ยวข้อง | `npx vitest run tests/notifications tests/security tests/platform/env.test.ts tests/ui/push-model.test.ts tests/ui/push-render.test.ts tests/ui/push-signout.test.ts tests/ui/push-sw.test.ts tests/auth/must-change-pin.test.ts tests/i18n/push-messages.test.ts tests/ops/headers.test.ts tests/ops/docs-sync.test.ts tests/ops/operations-doc.test.ts --reporter=agent` | **24 ไฟล์ผ่าน (24) · 715 tests passed \| 1 skipped (716)** (74.27s · `EXIT=0`) |

### ตรวจไม่ได้ / ไม่ได้รันซ้ำในรอบหลัง `d399c8f`
- `npm run build` และ Playwright E2E `tests/e2e/web-push.spec.ts` บนโค้ดหลัง `d399c8f` (ไม่ได้รันซ้ำในรอบนี้ — ตรวจผลจริงจาก CI)
- การอ่านประกาศ live region ด้วย screen reader จริง และข้อ 10 ของ ADR (D7: ทดสอบมือบนเครื่องจริงของ boss บน preview)
