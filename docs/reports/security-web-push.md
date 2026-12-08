# Security review — รอบ Web Push (`feat/web-push`)

- ผู้ตรวจ: `security` (อิสระ · Claude Code subagent · Claude Opus 5.5 — คนละ agent กับผู้ทำ `platform` / `frontend` / `ops` / `ux` / `test`)
- ขอบเขต: 2026-12-08 · branch `feat/web-push` · โค้ดที่ตรวจ = `5b444fb` · ช่วง `git diff main..HEAD -- src public drizzle next.config.ts package.json package-lock.json .env.example tests/e2e/support/env.ts` · เทียบ [WEB_PUSH_CONTRACT](../contracts/WEB_PUSH_CONTRACT.md) + [ADR 0018](../adr/0018-web-push.md) §2–§9 + กฎเหล็ก `CLAUDE.md` ข้อ 6–8
- วิธี: อ่านโค้ดจริงทุกไฟล์ใน `src/lib/integrations/push/**`, `src/lib/data/{repos,services}/push.ts`, `notify.ts`, route `/api/me/push*`, `route.ts` (ลำดับด่าน), `public/sw.js`, `src/components/push/**`, migration `0008` · อ่านซอร์ส `node_modules/web-push/src/web-push-lib.js` (เส้นทาง `generateRequestDetails`) · ยิงตัวตรวจ endpoint ด้วยสำเนาใน scratch นอก repo (`node` type-strip) 25 กรณี · ไม่แก้ `src/`/`tests/`/config
- ✅ = ยืนยันด้วยการรันจริง · 📖 = ยืนยันจากการอ่านโค้ด · ❓ = ยืนยันไม่ได้
- ระดับ: 🔴 ร้ายแรง (ต้องแก้) · 🟡 กลาง · 🟢 ต่ำ/ข้อสังเกต

## สรุป
| ระดับ | จำนวน (ที่ `5b444fb`) | หลังตรวจซ้ำ (`a8aad74`) |
|---|---|---|
| 🔴 | 0 | 0 |
| 🟡 | 1 (S1 — ข้อเสนอเดิมที่ยังไม่ทำ · ไม่บล็อก merge แต่ควรทำ) | **0** (S1 ปิดแล้วที่ `599870f`) |
| 🟢 | 4 (ข้อสังเกต S2–S5) | **2** (S3, S4 ปิดแล้วที่ `a8aad74` · คงเหลือ S2, S5 เป็นข้อสังเกต) |

**Verdict: ผ่านแบบมีข้อสังเกต (ที่ `5b444fb`) → ผ่าน (หลังตรวจซ้ำ `d399c8f..HEAD` ที่ `a8aad74`)** — actor จาก session เท่านั้น · ของคนอื่น = 404 เหมือนไม่มี · CSRF/must_change_pin/rate limit ผ่านด่านกลาง · SSRF allowlist ไม่ถูกหลอก (✅ 25 กรณี) · ตรวจ endpoint ซ้ำตอนส่งจริง (`PUSH_HOST` ไม่ยิงเครือข่าย) · fetch ไม่ตาม redirect + timeout · ตรวจผู้รับซ้ำตอนส่ง (session/สถานะบัญชี/เจ้าของ subscription/NOT_VISIBLE/READ/SUPERSEDED) · payload ไม่มีสถานที่/PIN/token · sw.js ไม่มี fetch/cache/importScripts/message · CSP ไม่เปลี่ยน · ไม่มีความลับจริงใน repo/log · `deployedEnvSchema` ปฏิเสธคีย์ทดสอบ e2e · logout ปิดแจ้งเตือนค้างในถาดแล้ว · migration เพิ่มอย่างเดียว · `npm audit` 0

> หมายเหตุตรวจซ้ำท้ายรอบ: Claude `security` (Claude Opus 5.5) ตรวจเต็มรอบที่ `5b444fb` แล้ว และ boss ยกเว้นให้ตรวจส่วนแก้ท้ายรอบ (`git diff d399c8f..HEAD` ถึง `a8aad74`) ด้วย Antigravity ข้ามโมเดล (Gemini 4 Hydrogen) แทน — ดูรายละเอียดท้ายรายงาน

---

## ผลตรวจตามจุด

### 1. API `/api/me/push*` — 📖✅ ผ่าน
- manifest ครบ 5 route (`src/app/api/_lib/manifest.ts:124-128`) `auth: 'actor'` · action `self.read`/`self.update` → `route.ts:275-310`: CSRF (Origin + JSON) ก่อน zod → สถานะบัญชี → `mustChangePin && !isPinChangeAllowed` (`PIN_CHANGE_ALLOWED` = pin.change/logout/prefs.cookie เท่านั้น — `src/lib/rbac/actions.ts:117`) → push route ถูกบล็อกระหว่าง must_change_pin ✅ (`tests/auth/must-change-pin.test.ts` เพิ่ม sample body แล้ว ผ่าน)
- service ทุกตัว `authorize` บรรทัดแรก · userId = `asUser(actor).id` · schema `.strict()` ไม่มีช่อง `userId` · session ผูกจาก `readSessionId(req)` (SHA-256 ของคุกกี้)
- DELETE ของคนอื่น/ไม่มี: `deleteOwnPushSubscription` ใช้ `WHERE id AND user_id` คำสั่งเดียว → 404 เดียวกัน · กิน slot rate limit ทั้งสองกรณี → ไม่เป็น oracle ✅ (`web-push.test.ts` "A ลบของ B ไม่ได้", `web-push-authz.test.ts:47`)
- rate limit: write 20/10 นาที (PUT/DELETE/PATCH) · test 3/10 นาที — `takeSlots` ก่อนตรวจ endpoint/ก่อนยิงเครือข่าย
- GET ไม่คืน endpoint/คีย์ (DTO = id, createdAt, lastSuccessAt, isThisSession)

### 2. SSRF — 📖✅ ผ่าน
- `src/lib/integrations/push/endpoint.ts:41-55`: https · ไม่มี userinfo · `port === ''` · ไม่มี fragment · ≤ 1024 · **`url.href !== raw` → INVALID** (ตัดตัวพิมพ์ใหญ่/IDN unicode/`%2e`/`:443`/ช่องว่าง/`\`/dot-segment ทั้งหมด) · subdomain จับที่ขอบ label (`endsWith('.'+host)`)
- ✅ ยิงจริง: `evil-push.apple.com`, `push.apple.com.evil.com`, `a.push.apple.com.` (จุดท้าย), `WEB.push…`, `:443`, `:8443`, `u:p@`, `#f`, `http:`, `\@evil.com`, punycode, Cyrillic `а`, `x.fcm.googleapis.com`, `127.0.0.1`, `[::1]`, `%2eevil.com`, `/../`, `.push.apple.com`, ช่องว่างหน้า/แท็บท้าย → **ปฏิเสธทั้งหมด** · Apple/FCM/WNS รูปจริงผ่าน
- ส่ง: `client.ts:108-115` `fetch(details.endpoint, { redirect: 'manual', signal: AbortSignal.timeout(10s) })` · `details.endpoint` = ค่าในฐานที่ผ่านตัวตรวจ (เก็บ `endpoint.url.href`) · 3xx/status 0 → dead `PUSH_REDIRECT` ไม่ตาม · ไม่ใช้ `sendNotification` ของไลบรารี (ไม่มี proxy/agent/https.request) ✅ ตรวจซอร์ส web-push
- allowlist ของ FCM/Mozilla/WNS ยัง "ไม่ยืนยันกับ endpoint จริง" ตาม ADR — ตรวจใน D7 บน preview (❓)

### 3. คีย์และความลับ — 📖✅ ผ่าน
- VAPID private อยู่ใน env เท่านั้น (`config.ts`) · public key ส่งเป็น prop จาก server component (ไม่ใช้ `NEXT_PUBLIC_`)
- log ใหม่มี 3 จุด: `dispatch-after.ts:20`, `dispatch.ts:141` (เฉพาะ `e.name`) และ `dispatch.ts:146` (ตัวเลขล้วน) · ไม่มี endpoint/p256dh/auth/JWT/id ผู้ใช้ · `generateRequestDetails`/`getVapidHeaders` ที่อาจโยน error ที่มี subject อยู่ใน try ที่ไม่ log (`client.ts:90-102`)
- `last_error` = `PUSH_HTTP_<n>` (+ `:<reason>` เฉพาะ `/^[A-Za-z][A-Za-z0-9]{0,63}$/`) / `PUSH_TIMEOUT` / `PUSH_NETWORK` / `PUSH_ENCRYPT` / `PUSH_REDIRECT` / `READ` / `STALE` ฯลฯ — รหัสล้วน
- env validation (`env.ts` `vapidIssues`): ข้อความทั่วไป ไม่มีค่า · ตรวจคู่คีย์ด้วย ECDH · subject ห้าม localhost/loopback · มีบางตัว = EnvError
- `/api/health`: `push: boolean` เท่านั้น ✅ (`tests/ops/health.test.ts`, `tests/security/health-prefs.test.ts`)
- คีย์ e2e (`tests/e2e/support/env.ts:17-21`): ✅ เป็นคู่ P-256 ที่ถูกต้อง (ECDH คำนวณ public จาก private ตรง) · `git grep` พบ private key เฉพาะไฟล์นั้น (public key ใช้ใน `tests/ui/push-render.test.ts` อีกที่ — ไม่ลับ) · ไม่อยู่ใน `.env.example`/workflow → ดู 🟢 S4
- `.env.example` มีแต่ชื่อ ไม่มีค่า

### 4. วงจรชีวิต session / ผู้รับ — 📖✅ ผ่าน
- `push_subscription.session_id → session ON DELETE CASCADE`, `user_id → user CASCADE`, `notification_outbox.push_subscription_id → CASCADE` (`drizzle/0008_r19_web_push.sql:19-20,26`) · session ถูก **ลบ** ในทุกกรณี (logout/logout-all/เปลี่ยน PIN เหลือเครื่องนี้/ระงับ `admin-users.ts:68`/ลบบัญชี + `account.ts` ลบซ้ำชัดเจน/cron หมดอายุ)
- ชั้นสอง ตอนส่ง (`dispatch.ts:38-56`): แถวกระดิ่งหาย → SUPERSEDED · อ่านแล้ว → READ · บัญชีไม่ active หรือ subscription ไม่ใช่ของผู้รับ → STALE · `session.expires_at <= now` หรือไม่มี session → STALE · fingerprint คีย์ต่าง → VAPID_KEY_CHANGED · **`isNotificationVisibleToOwner` (กติกาเดียวกับกระดิ่ง) → NOT_VISIBLE** · เตือนนัดตรวจนัด active + startAt + minLead
- endpoint ย้ายบัญชี: `upsertPushSubscription` (ใน `inTx`) ลบแถวของผู้ใช้อื่นที่ endpoint เดียวกันก่อน (outbox ค้างหายตาม cascade) + unique index → เป็นของคนใหม่คนเดียว
- ไม่มี push โดยไม่มีแถวกระดิ่ง: outbox เขียนจาก `rows` ของ `notify()` ใน tx เดียวกัน (`notify.ts:226-231`) · `after()` ทำงานหลัง commit · POST test ไม่เขียนกระดิ่งแต่ส่งเฉพาะเครื่องของ session ตัวเองด้วยข้อความกลาง
- ✅ `tests/notifications/web-push.test.ts` ("logout ลบเฉพาะ…", "logout-all / เปลี่ยน PIN / ระงับ / ลบบัญชี / session หมดอายุ", "NOT_VISIBLE", "READ/SUPERSEDED") ผ่าน

### 5. payload / ความเป็นส่วนตัว — 📖✅ ผ่าน
- ค่าตัวแปรมาจาก `notificationView` ตัวเดียวกับกระดิ่ง: groupName/title/when/ชื่อคน/role/changes(`time|place|both` — ชนิด ไม่ใช่ค่าสถานที่)/response/expiresAt · ไม่มีสถานที่/รายละเอียด/PIN/token/โค้ด
- hidden (`payload.ts:84-86`): `push.hidden.*` = "แมวเจอกัน · มีการแจ้งเตือนใหม่…" ไม่มีชื่อนัด/กลุ่ม/คน · URL ยังเป็น path ภายใน (เช่น `/appointments/<uuid>` — ไม่มีชื่อ)
- URL: `safeInternalPath` (ขึ้นต้น `/` ไม่ใช่ `//` ไม่มี `\`) · `navigate` = `configuredAppOrigin(env)` (APP_ORIGIN → `https://VERCEL_URL`) + path · ไม่ใช้ Host header
- Topic = HMAC-SHA256 ด้วยคีย์ HKDF จาก APP_SECRET ตัด 32 ตัว base64url — ไม่มี id ดิบ · tag `n-<notificationId>` อยู่ในส่วนที่เข้ารหัส (push service อ่านไม่ได้)
- ตัด bidi isolate/override (U+2066–2069, U+202A–202E) ออกจากค่าก่อนใส่ข้อความ

### 6. `public/sw.js` — 📖✅ ผ่าน
- มีแค่ install/activate/push/notificationclick · ไม่มี `fetch`/`caches`/`importScripts`/`message` handler/`postMessage`
- `safePath`: ปฏิเสธที่ไม่ขึ้นต้น `/`, `//`, `\`, อักขระควบคุม, แล้วแปลงเป็น URL ต้อง origin เดิม → อื่น ๆ = `/notifications` · ใช้ทั้งตอนสร้าง `data.url` และตอน click (ไม่เชื่อ `navigate` จาก payload) ✅ `tests/ui/push-sw.test.ts`

### 7. CSP / headers — 📖✅ ผ่าน
- `next.config.ts` เพิ่มเฉพาะบล็อก `/sw.js` (`Cache-Control: no-cache, no-store, must-revalidate` + Content-Type) · CSP ทั้งเว็บไม่แตะ ✅ `tests/ops/headers.test.ts` ผ่าน
- ไม่มี `dangerouslySetInnerHTML`/`<script>` ใหม่ · `PushProvider` เป็น client component ธรรมดา

### 8. migration 0008 — 📖✅ ผ่าน
- CREATE TABLE ใหม่ + ADD COLUMN 2 คอลัมน์ (nullable / default + CHECK) · ไม่ rebuild ไม่ปิด `foreign_keys` · FK cascade ครบตามข้อ 4 · ไม่เก็บ UA/IP เพิ่ม (มีแค่ endpoint+คีย์+เวลา+ตัวนับ) ✅ `tests/platform/migration-0008.test.ts` ผ่าน

### 9. dependency `web-push@4.0.0` — ✅ ผ่าน
- `npm ls web-push` → `web-push@4.0.0` ตัวเดียว · license `MPL-2.0` (ใช้เป็นไลบรารีไม่แก้ซอร์ส — ไม่มีภาระเปิดโค้ดเรา) · deps ใหม่ทั้งหมด resolved จาก `registry.npmjs.org` + `sha512` integrity (agent-base, asn1.js, bn.js, http_ece, https-proxy-agent, jwa, jws, proxy-agent-negotiate ฯลฯ — MIT/ISC/BSD/Apache)
- ใช้เฉพาะ `generateRequestDetails` (เข้ารหัส aes128gcm) + `getVapidHeaders` (JWT) · `vapidDetails: null` + `headers.Authorization` ของเรา → ตรวจซอร์สแล้วไม่ถูกเขียนทับ (ไม่ใช่ GCM, ไม่มี gcmAPIKey) · ไม่เรียก `sendNotification` → `https-proxy-agent` ไม่ถูกใช้
- `npm audit` / `npm audit --omit=dev` → `found 0 vulnerabilities`

### 10. client — 📖 ผ่าน
- logout / logout-all / ลบบัญชี → `unsubscribeBestEffort()` (timeout 1.5 วิ ไม่บล็อก) แล้ว `location.replace('/login')` · เซิร์ฟเวอร์ลบเองผ่าน cascade อยู่แล้ว
- localStorage เก็บแค่ flag `PUSH_PROMPT_KEY = "1"` (ปิดแถบชวน) — ไม่มีอะไรลับ · ไม่ log endpoint/คีย์

### 11. ข้อเสนอเดิมจากรอบ Perf/UX
- ตรวจสิทธิ์ผู้รับตอนส่ง — **ทำแล้ว** (NOT_VISIBLE + READ + STALE ข้อ 4)
- ปิดแจ้งเตือนค้างในถาดตอน logout — **ยังไม่ทำ** → S1

---

## ข้อพบ

### 🟡 S1 — logout ไม่ปิดแจ้งเตือนที่ค้างในถาด/หน้าจอล็อก **[ปิดแล้วที่ `599870f`]**
- ที่: `src/components/push/push-client.ts:61-75` (`unsubscribeBestEffort` — มีแค่ `unsubscribe()` ไม่มี `reg.getNotifications()` → `n.close()`) · เรียกจาก `AccountActions.tsx:25`, `DeleteAccountSheet.tsx:43`
- ทำซ้ำ: เครื่องที่ใช้ร่วมกัน · A เปิดแจ้งเตือน (ค่าปริยาย D2 = `full`) → ได้ push "ย้ายนัด <ชื่อนัด> · <ชื่อกลุ่ม>" ยังไม่แตะ → A กดออกจากระบบ → ข้อความของ A ยังอยู่ในถาด/หน้าจอล็อกให้คนถัดไปเห็น และแตะแล้วเปิด `/appointments/<id>` (ได้หน้า login/404 — ไม่รั่วเพิ่ม แต่ชื่อนัด/กลุ่มเห็นแล้ว)
- ความรุนแรงกลาง-ต่ำ: ไม่ข้ามสิทธิ์เซิร์ฟเวอร์ · เป็นข้อมูลที่ส่งถึงเจ้าของเองแล้ว · แต่ค่าปริยาย `full` ทำให้ชื่อนัด/กลุ่มค้าง
- แก้: ใน `unsubscribeBestEffort` ก่อน unsubscribe เพิ่ม `(await reg?.getNotifications())?.forEach((n) => n.close())` (อยู่ใน timeout เดิม) — frontend · ไม่บล็อก merge ถ้า boss รับได้ แต่แนะนำทำในรอบนี้ (แก้ 1 บรรทัด + เทสต์)

### 🟢 S2 — race แคบ ตอน endpoint ย้ายบัญชีระหว่างกำลังส่ง
- `dispatch.ts:68-80`: `loadPushSendContext` อ่าน endpoint/คีย์ แล้ว `await staleReason` + `sendPush` (สูงสุด 10 วิ) · ถ้าในช่วงนี้ B ลงทะเบียน endpoint เดียวกัน (A เพิ่ง logout บนเครื่องเดียวกัน) ข้อความของ A ที่จองไว้แล้วอาจถึงเครื่องนั้น 1 ข้อความ
- เครื่องเดียวกับที่ A เพิ่งใช้ · หน้าต่างเป็นมิลลิวินาที–วินาที · ยอมรับได้ · ไม่ต้องแก้ (บันทึกไว้)

### 🟢 S3 — ไม่ตรวจ endpoint ซ้ำตอนส่ง **[ปิดแล้วที่ `a8aad74`]**
- `client.ts:109` ส่งตามค่าในฐาน (ตรวจตอนรับแล้ว) · ถ้าวันหน้าตัดโฮสต์ออกจาก allowlist แถวเดิมยังถูกส่งจนกว่าจะหาย · defense-in-depth: เรียก `isAllowedPushHost(new URL(endpoint).hostname)` ใน `sendPush` แล้ว dead `PUSH_HOST` — เสนอ ไม่บังคับ

### 🟢 S4 — คีย์ VAPID ทดสอบอยู่ใน repo สาธารณะ **[ปิดแล้วที่ `a8aad74`]**
- `tests/e2e/support/env.ts:17-21` ใช้เฉพาะ e2e และมีคำเตือนแล้ว · ถ้ามีใครคัดไปตั้งใน Vercel ผิด คนอื่นจะปลอม JWT ของเราได้ · เสนอ: `deployedEnvSchema` ปฏิเสธ public key ค่านี้ (หรือ ops checklist ใน `docs/OPERATIONS.md` ส่วน L ย้ำ "สร้างคู่ใหม่เท่านั้น") — ไม่บล็อก

### 🟢 S5 — ผู้ใช้คนถัดไปบนเครื่องเดียวกันถูกลงทะเบียนอัตโนมัติ
- `PushProvider.tsx:120-126`: เปิดแอปแล้วถ้าเบราว์เซอร์ยังมี subscription + สิทธิ์ granted → PUT ทันที · ถ้า A ออกแบบที่ `unsubscribe` ไม่ทัน (timeout/ออฟไลน์/session หมดอายุเอง) แล้ว B ล็อกอิน → endpoint ย้ายเป็นของ B โดย B ไม่ได้กดเปิด
- ตรงกับ ADR 0018 §2/§3 ("endpoint เดิมของผู้ใช้อื่น = ย้ายมาเป็นของคนนี้") · ไม่รั่วข้อมูล A (แถว A ถูกลบ) · B ปิดได้ใน `/me` · บันทึกเป็นข้อสังเกตเท่านั้น

---

## คำสั่งที่รัน + ผลจริง (เครื่อง boss · Windows · Node v26.13.0)
```
npx vitest run tests/notifications tests/security tests/platform tests/rbac tests/auth tests/ui/push-model.test.ts tests/ui/push-render.test.ts tests/ui/push-sw.test.ts --reporter=agent
→ Test Files 91 passed (91) · Tests 4531 passed | 1 skipped (4532) · 81.31s · EXIT=0

npx vitest run tests/ops/headers.test.ts tests/ops/health.test.ts tests/i18n/push-messages.test.ts --reporter=agent
→ Test Files 1 failed | 2 passed (3) · Tests 1 failed | 38 passed (39)
  ล้มข้อเดียว: health.test.ts "argon2: true บน Node 24" — expected 'v26.13.0' to match /^v24\./ (เครื่องนี้เป็น Node 26 · assertion เดิม ไม่เกี่ยวกับรอบนี้ · body รวม push:false ผ่านก่อนถึงบรรทัดนั้น)

npm ls web-push            → web-push@4.0.0
npm audit                  → found 0 vulnerabilities
npm audit --omit=dev       → found 0 vulnerabilities
node (ECDH)                → คู่คีย์ e2e ตรงกัน: true
node run.mts (สำเนา endpoint.ts ใน scratch) → 25 กรณี: ปฏิเสธทุกตัวหลอก · รูปจริงของ Apple/FCM/WNS ผ่าน
```
หมายเหตุ: ชุด `tests/security` (รวม config-hygiene) ผ่านทั้งหมดในรอบนี้บนเครื่องนี้

## ตรวจไม่ได้ (❓)
- e2e `tests/e2e/web-push.spec.ts` — ไม่ได้รันในเครื่อง Windows นี้ (ดูผล CI)
- การรับ push จริงบน iPhone/Android และโฮสต์ endpoint จริงของ FCM/Firefox/Edge — ต้องทำใน D7 บน preview
- พฤติกรรม `redirect: 'manual'` บน runtime ของ Vercel จริง (อ่านโค้ด + เทสต์ด้วย fetch ที่ inject เท่านั้น)

---

## ตรวจซ้ำส่วนแก้ท้ายรอบ (`git diff d399c8f..HEAD` · ถึง `a8aad74`)

- ผู้ตรวจซ้ำ: `security` (อิสระ · Antigravity · Gemini 4 Hydrogen — คนละเครื่องมือ/คนละโมเดลกับผู้ทำเดิม และคนละโมเดลกับรอบตรวจเต็ม)
- หมายเหตุ: **Claude `security` (Claude Opus 5.5) ตรวจเต็มรอบที่ `5b444fb` แล้ว และ boss ยกเว้นให้ตรวจส่วนแก้ท้ายรอบด้วย Antigravity ข้ามโมเดลแทน**
- ขอบเขต: 2026-12-09 · commit `599870f` (`frontend`) และ `a8aad74` (`platform`) · เทียบ S1, S3, S4 ในรายงานนี้
- **Verdict รอบซ้ำ: ผ่าน** (0 ข้อพบใหม่)

### ผลตรวจรายจุด (📖✅)
1. **S1 (`src/components/push/push-client.ts:61-76`, `tests/ui/push-signout.test.ts`) — ✅ ปิดแล้ว:**
   - `unsubscribeBestEffort(timeoutMs = 1500)` เรียก `await reg?.getNotifications().then((list) => list.forEach((n) => n.close())).catch(() => undefined)` ก่อน `getSubscription()` และ `unsubscribe()` ภายใน `Promise.race` เดิม (timeout 1.5 วิ ไม่บล็อกการออก)
   - ผู้เรียกทั้งหมด (`src/components/auth/AccountActions.tsx:25` สำหรับ logout / logout-all / `onAuthLost` และ `src/components/account/DeleteAccountSheet.tsx:43` สำหรับ delete account / `authLost`) ผ่านเส้นทางนี้ทั้งหมด · ไม่มีการส่งข้อมูลหรือ log ค่าลับ
   - `tests/ui/push-signout.test.ts` (4 กรณี: ปิดแจ้งเตือน+unsubscribe, `getNotifications` reject ยัง unsubscribe ต่อ, ไม่มี serviceWorker/registration, และค้างไม่เกิน timeout) ผ่านจริง
2. **S3 (`src/lib/integrations/push/client.ts:89-96`, `tests/notifications/web-push.test.ts:235-251`) — ✅ ปิดแล้ว:**
   - `sendPush()` เรียก `checkPushEndpoint(target.endpoint)` ก่อน `generateRequestDetails()` และ `pushFetch()` · ถ้า `!checked.ok` คืน `{ outcome: 'dead', code: 'PUSH_HOST' }` ทันที (ไม่ยิงเครือข่ายเด็ดขาด) และส่งต่อ `checked.url.origin` / `checked.url.href` แทนสตริงดิบ (ตรวจครบทั้ง allowlist, https, no userinfo, default port, no fragment, canonical `url.href === raw`)
   - ไล่ผู้เรียกทั้งหมด (`git grep sendPush`): มีเพียง `src/lib/integrations/push/dispatch.ts:79` (ลง `status: 'dead'`, `last_error: 'PUSH_HOST'`, log เฉพาะตัวเลขรวม) และ `src/lib/data/services/push.ts:157` (`sendMyTestPush` นับ `failed += 1` คืน `{ sent: 0, failed: 1 }` ไม่คืน endpoint/เหตุผลภายในให้ client)
   - `tests/notifications/web-push.test.ts` กรณี `S3` จำลองค่า `endpoint` นอก allowlist/ผิดรูปใน DB ทั้ง `dispatch()` และ `POST /api/me/push/test` → `push.calls` = 0, outbox = `dead` (`PUSH_HOST`) ผ่านจริง
3. **S4 (`src/lib/shared/env.ts:87-91,153-158`, `tests/platform/env.test.ts:243-263`) — ✅ ปิดแล้ว:**
   - `E2E_TEST_VAPID_PUBLIC_KEY_BYTES` ตรงกับ `E2E_VAPID.publicKey` (`tests/e2e/support/env.ts:18`) แบบไบต์ต่อไบต์ (ไม่มี private key ใน `src/`)
   - `deployedEnvSchema` (`VERCEL_ENV` = `preview` | `production`) ปฏิเสธเมื่อ `decodeBase64Url(env.VAPID_PUBLIC_KEY)` เท่ากับ `E2E_TEST_VAPID_PUBLIC_KEY_BYTES` โดยโยน `EnvError` ระบุเฉพาะชื่อตัวแปร `VAPID_PUBLIC_KEY` (ไม่พิมพ์ค่าคีย์ใน `message`) · คู่กับ `vapidIssues` ที่ตรวจ ECDH keypair จึงกันการใช้คู่คีย์ e2e บน preview/production ได้ครบ โดยไม่กระทบ `dev`/`test` (`baseEnvSchema`)
   - `tests/platform/env.test.ts` กรณี `S4` ทดสอบทั้ง `preview` และ `production` และยืนยันไม่รั่วคีย์ใน `EnvError.message` ผ่านจริง

### คำสั่งที่รันในรอบตรวจซ้ำ (เครื่อง Windows)
```
npm run lint                                               → ผ่าน (EXIT=0)
npm run typecheck                                          → ผ่าน (EXIT=0)
bash <(tr -d '\r' < .github/scripts/check-env-example.sh) .env.example → ผ่าน (EXIT=0)
npx vitest run tests/notifications tests/security tests/platform/env.test.ts tests/ui/push-model.test.ts tests/ui/push-render.test.ts tests/ui/push-signout.test.ts tests/ui/push-sw.test.ts tests/auth/must-change-pin.test.ts tests/i18n/push-messages.test.ts tests/ops/headers.test.ts tests/ops/docs-sync.test.ts tests/ops/operations-doc.test.ts --reporter=agent
→ Test Files 24 passed (24) · Tests 715 passed | 1 skipped (716) · 74.27s · EXIT=0
```

### สิ่งที่ไม่ได้รันซ้ำหลัง `d399c8f`
- Playwright E2E `tests/e2e/web-push.spec.ts` / `npm run build` (ไม่ได้รันซ้ำในเครื่อง Windows นี้ — ดูผล CI) · การทดสอบบนเครื่องจริง (D7) ยังเป็นขั้นของ boss บน preview
