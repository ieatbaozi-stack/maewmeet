# ADR 0018 — Web Push: ส่งแจ้งเตือนของกระดิ่งไปที่เครื่อง (ช่องทาง `web_push`)

- **Status**: Accepted (2026-12-08) · boss เห็นชอบ [WEB_PUSH_CONTRACT](../contracts/WEB_PUSH_CONTRACT.md) §1 (2026-12-07 "ทำเลยครับ" · 2026-12-08 "เห็นชอบ เริ่มเลย"): **D1** ทำ · **D2** ผู้ใช้เลือกเองใน `/me` ค่าปริยาย = โชว์เหมือนกระดิ่ง (`full`) + สวิตช์ซ่อนรายละเอียด · **D3** เปิด/ปิด push กับ LINE แยกกัน ไม่ข้าม LINE อัตโนมัติ · **D4** การ์ดใน `/me` + แถบชวนครั้งเดียวในหน้าหลัก · **D5** ทุกชนิดของกระดิ่ง · **D6** ยังไม่ทำตัวเลขบนไอคอน · **D7** boss ลองบนเครื่องจริงบน preview ก่อน merge · เสนอ Proposed 2026-12-06 (Architect · ร่างเดิมเก็บที่ `docs/research/` ระหว่างรอ boss ตัดสิน) · บันทึกเป็น Accepted โดย Architect 2026-12-08 ก่อน platform เริ่ม · มี migration `0008` + env ใหม่ 3 ค่า → boss รัน migration บน preview/prod ก่อน merge (ADR 0011 §9 ข้อ 2) · ข้อที่ไม่อยู่ในคำตัดสินของ boss และ Architect ตัดสินเอง ติดป้าย **[A]**
- **เกี่ยวข้อง**: [research/WEB_PUSH.md](../research/WEB_PUSH.md) (ข้อมูลและแหล่งอ้างอิงทั้งหมด — อ้างด้วยรหัส [W1], [A1] ฯลฯ ของไฟล์นั้น) · [WEB_PUSH_CONTRACT](../contracts/WEB_PUSH_CONTRACT.md) · [ADR 0007](0007-notifications.md) · [ADR 0011](0011-line-reminders.md) · [ADR 0002](0002-auth-pin.md) (session) · [ADR 0014](0014-csp-unsafe-inline-accepted.md) · [PERF_UX_CONTRACT §4](../contracts/PERF_UX_CONTRACT.md)
- **เจ้าของการ implement** (ตาม WEB_PUSH_CONTRACT §2): platform (migration `0008`, repos, service ส่ง, API, ต่อ `notify()`/cron, dependency `web-push`) · frontend (`public/sw.js`, ตัวลงทะเบียน, การ์ดใน `/me`, แถบชวน D4) · ux (ถ้อยคำ TH/EN, คำแนะนำติดตั้งบน iPhone, ข้อความแจ้งเตือน, `/privacy`) · ops (`next.config.ts` header ของ `/sw.js`, env validation, `.env.example`, `docs/OPERATIONS.md`) · test · ตรวจโดย qa + security

## Context
boss ถาม (2026-12-06): เอาแจ้งเตือนเดียวกับกระดิ่ง push ไปที่มือถือให้เห็นตอนปิดจอได้ไหม · ตอนนี้มีช่องทางนอกแอปเดียวคือ LINE OA (ADR 0011) ซึ่งส่งแค่ 4 ชนิด (`LINE_KINDS`) และมีเพดาน 300 ข้อความ/เดือน · ADR 0007 วางชั้นช่องทาง (`NotificationChannel`) + `notification_outbox` ไว้ให้เสียบช่องทางใหม่โดยไม่แตะโค้ดเหตุการณ์ · ของที่มีแล้ว: manifest `display: standalone` (ผ่านเงื่อนไข iOS) · `worker-src 'self'` ใน CSP · cron `/api/cron/reminders` ทุก 15 นาที (Vercel Schedules) · ชั้น rate limit `takeSlots` · ยังไม่มี service worker

ข้อเท็จจริงที่บังคับการออกแบบ (ดู research §1–§6):
1. iOS/iPadOS 16.4+ เฉพาะแอปที่เพิ่มลงหน้าจอโฮม · ขอสิทธิ์/subscribe ได้จากการแตะของผู้ใช้เท่านั้น และต้องเรียก **ทันที** ใน handler [W1][A1]
2. ทุก push ต้องแสดงแจ้งเตือน ไม่งั้น Safari ถอนสิทธิ์ [A1]
3. payload ≤ 4096 ไบต์หลังเข้ารหัส · push service อ่านเนื้อหาไม่ได้ [R1][D3]
4. 404/410 = subscription ตาย ต้องลบ · 429 = รอ `Retry-After` [D4][A1]
5. Apple: JWT `exp` ≤ 1 วัน และอย่าสร้างใหม่ถี่กว่าชั่วโมงละครั้ง · public key ต้องตรงกับตอน subscribe [A1]
6. `after()` เป็น best-effort ไม่ retry [NX2]

## Decision

### 1. ขอบเขต
- ช่องทางใหม่ `web_push` ใน `NotificationChannel` (ADR 0007 §2) · ส่ง **ทุกชนิดที่เขียนแถวกระดิ่ง** (D5) ให้ทุกเครื่องที่ผู้รับลงทะเบียนไว้ · ผู้รับ = ผู้ที่ได้แถว `notification` จริงจาก `notify()` (หลังเพดาน unread/การแทนที่) — ไม่มีใครได้ push โดยไม่มีแถวกระดิ่ง
- **ไม่แตะ LINE** (D3): `LINE_KINDS`, เพดาน 300/เดือน, การผูก/ยกเลิกการเชื่อม คงเดิม · ผู้ใช้เปิด/ปิดแต่ละช่องทางเอง — push เปิด/ปิด**ต่อเครื่อง** (subscribe/unsubscribe §2–§3) · LINE เปิด/ปิดด้วยการเชื่อม/ยกเลิกการเชื่อมเดิม (`POST`/`DELETE /api/me/line` · ADR 0011) · ระบบไม่ข้าม LINE เมื่อมี push · การ์ดใน `/me` แสดงทั้งสองช่องทางและบอกว่าเปิดทั้งคู่อาจได้ข้อความซ้ำ · **[A]** ไม่เพิ่มคอลัมน์สวิตช์ LINE แยก (การยกเลิกการเชื่อมคือการปิด) — ถ้า frontend/platform พบว่าต้องมีสวิตช์ที่ไม่ยกเลิกการเชื่อม ให้หยุดและเสนอแก้ ADR นี้ (ต้องมี migration)
- ไม่มี env VAPID = ช่องทางปิดทั้งหมด (ไม่เขียน outbox · การ์ดใน `/me` ไม่แสดง) แบบเดียวกับ `lineConfig()`

### 2. ฝั่งเครื่องผู้ใช้
- **`public/sw.js`** (ไฟล์ static · scope `/` · ลงทะเบียน `updateViaCache: 'none'`) มีแค่ 2 handler:
  - `push`: อ่าน JSON → `showNotification(title, {body, tag, data:{url}, icon, badge, lang})` **เสมอ** · payload เสีย/อ่านไม่ได้ → แสดงข้อความกลาง ("แมวเจอกัน · มีการแจ้งเตือนใหม่") ไม่ return เปล่า [A1]
  - `notificationclick`: ปิด notification → โฟกัสหน้าต่างของแอปที่เปิดอยู่หรือ `clients.openWindow(url)` · **รับเฉพาะ path ภายใน** (ขึ้นต้น `/` ไม่ใช่ `//`) ไม่งั้นเปิด `/notifications`
  - **ไม่มี `fetch` handler ไม่มี cache** (ไม่ให้ข้อมูลส่วนตัวค้างหลังออกจากระบบ · สอดคล้อง #63) · ไม่มี `importScripts` จากที่อื่น
  - payload ใช้รูปแบบ **Declarative Web Push** (`"web_push": 8030`, `notification.title`, `notification.navigate`, …) ซึ่ง iOS/iPadOS 18.4+ แสดงได้เองแม้ service worker ถูกลบ และเบราว์เซอร์อื่นอ่านผ่าน `sw.js` ได้ตามปกติ [W2] — ถ้า platform ทดสอบแล้วไม่เข้ากันให้ถอยไปใช้ JSON ธรรมดา
- **การ์ด "แจ้งเตือนบนเครื่องนี้" ใน `/me`** (ux ออกแบบ · ข้อความผ่าน `messages/*.json` ทั้ง TH/EN):
  - ตรวจความสามารถ: ไม่มี `serviceWorker`/`PushManager` → iPhone ที่ยังไม่ติดตั้ง แสดงขั้นตอน "Safari → แชร์ → เพิ่มไปยังหน้าจอโฮม แล้วเปิดจากไอคอน" · เบราว์เซอร์อื่นที่ไม่รองรับ แสดง "เครื่องนี้ยังไม่รองรับ"
  - ปุ่ม "เปิดแจ้งเตือน": VAPID public key ต้อง **โหลดมาก่อน** (ส่งจาก server component เป็น prop) เพื่อเรียก `pushManager.subscribe({userVisibleOnly: true, applicationServerKey})` ได้ทันทีใน handler ของการแตะ — ห้าม `await fetch` ก่อน subscribe [A1][M1]
  - `requestPermission()` คืน `'default'` ได้ (Chrome 155+ กล่องหมดเวลา) → ไม่ถือว่าล้ม · ฟัง `navigator.permissions.query({name:'notifications'}).onchange` แล้ว subscribe เมื่อกลายเป็น `granted` [C1]
  - ปุ่ม "ปิดบนเครื่องนี้" (`subscription.unsubscribe()` + ลบที่เซิร์ฟเวอร์) · ปุ่ม "ส่งทดสอบ" · รายการเครื่องที่เปิดไว้ (ลบทีละเครื่องได้)
  - **สวิตช์ "ซ่อนรายละเอียดบนหน้าจอล็อก"** (D2) — ค่าต่อบัญชี `user.push_preview` (§4) มีผลกับทุกเครื่องของผู้ใช้ · ค่าปริยายปิด (= `full` โชว์เหมือนกระดิ่ง)
  - **ส่วน LINE** (D3) — สถานะเชื่อม/ไม่เชื่อม + ปุ่มเดิม · ข้อความบอกว่าเปิดทั้ง push และ LINE อาจได้ซ้ำ
- **แถบชวนครั้งเดียวในหน้าหลัก** (D4): แสดงเฉพาะเมื่อ (ก) เปิดจากไอคอนหน้าจอโฮม (`display-mode: standalone`) (ข) มี env VAPID (ค) รองรับ push และ (ง) เครื่องนี้ยังไม่มี subscription และสิทธิ์ไม่ใช่ `denied` · ปุ่มในแถบเรียก subscribe แบบเดียวกับการ์ด (คีย์โหลดมาก่อน · subscribe ในการแตะ) · ปิดแถบได้และ**ไม่ถามซ้ำ** · **[A]** จำการปิดไว้ใน `localStorage` ของเครื่อง (ไม่เพิ่มคอลัมน์ · ล้างข้อมูลเบราว์เซอร์แล้วถามใหม่ได้หนึ่งครั้ง) · ไม่เปิดเองอัตโนมัติ (ทำไม่ได้ทางเทคนิค [W1][A1][M1])
- **ไม่ทำตัวเลขบนไอคอนแอป** (D6 · Badging API) ในรอบนี้ — ทำภายหลังได้โดยไม่แก้ schema
- **ทุกครั้งที่เปิดแอป (หลังล็อกอิน)**: ถ้าเบราว์เซอร์มี subscription → `PUT` ไปเซิร์ฟเวอร์ (upsert · ผูก session ปัจจุบัน · อัปเดต `last_seen_at`) · ถ้า public key ของ subscription ไม่ตรงกับคีย์ปัจจุบัน → unsubscribe แล้ว subscribe ใหม่ · ใช้แทนการพึ่ง `pushsubscriptionchange` ซึ่งยังไม่ยืนยันบน Safari
- **ออกจากระบบ** (เครื่องนี้): ฝั่งเซิร์ฟเวอร์ลบเองผ่าน cascade (§4) · ฝั่ง client เรียก `unsubscribe()` แบบ best-effort ก่อน `window.location.replace('/login')` (P3 ของรอบ PERF_UX)

### 3. API (ลงทะเบียนใน `src/app/api/_lib/manifest.ts` · `auth: 'actor'` · actor จาก session เท่านั้น · กฎ 6 · ชื่อ action RBAC platform กำหนด)
| Method + path | ทำอะไร | หมายเหตุ |
|---|---|---|
| `GET /api/me/push` | `{ available, vapidPublicKey, preview, devices: [{id, createdAt, lastSuccessAt, isThisSession}] }` · ไม่มี env = `available: false`, `vapidPublicKey: null` | ไม่คืน endpoint/คีย์ · ทางหลักของ public key ยังเป็น prop จาก server component (§2) |
| `PATCH /api/me/push` | ตั้ง `{ preview: 'full' \| 'hidden' }` (D2) → คืน `{ preview }` | **[A]** ผูกผู้ใช้จาก session · ค่าอื่น = 400 · ใช้ได้แม้ไม่มี env (ค่าตั้งของบัญชี) · rate limit ถังเดียวกับ `PUT` |
| `PUT /api/me/push/subscription` | upsert `{endpoint, keys:{p256dh, auth}}` ผูก `user_id` + `session_id` ปัจจุบัน | ตรวจตาม §7 · rate limit · endpoint เดิมของผู้ใช้อื่น = ย้ายมาเป็นของคนนี้ |
| `DELETE /api/me/push/subscription/[id]` | ลบแถวของตัวเอง | แถวของคนอื่น = 404 (ไม่บอกว่ามีอยู่) |
| `POST /api/me/push/test` | ส่ง push ทดสอบไปเครื่องของ session นี้ → `{ sent, failed }` | rate limit เข้ม · ไม่เขียนกระดิ่ง · ไม่มีเครื่องของ session นี้ = 404 |

`PUT` และ `test` เมื่อไม่มี env VAPID → `FEATURE_DISABLED` (`DELETE`/`PATCH` ใช้ได้เสมอ) · route จริงและถัง rate limit: [ARCHITECTURE §5 และ §11.5](../design/ARCHITECTURE.md) (implement 2026-12-08 · `dc27b8c`)

### 4. Schema (โครงร่าง · ค่าละเอียดเป็นของ platform · migration `0008`)
```sql
-- pseudo-SQL
CREATE TABLE push_subscription (
  id               text PRIMARY KEY,
  user_id          text NOT NULL REFERENCES user(id)    ON DELETE CASCADE,
  session_id       text NOT NULL REFERENCES session(id) ON DELETE CASCADE,  -- ออกจากระบบ/ออกทุกเครื่อง/เปลี่ยน PIN/ลบบัญชี/หมดอายุ = หายเอง
  endpoint         text NOT NULL,          -- ห้าม log
  p256dh           text NOT NULL,          -- base64url · 65 ไบต์เมื่อ decode
  auth             text NOT NULL,          -- base64url · 16 ไบต์เมื่อ decode
  vapid_key_fp     text NOT NULL,          -- fingerprint ของ public key ที่ใช้ตอน subscribe (ตรวจตอนหมุนคีย์)
  created_at       integer NOT NULL,
  last_seen_at     integer NOT NULL,
  last_success_at  integer,
  failure_count    integer NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX push_subscription_endpoint_uq ON push_subscription(endpoint);
CREATE INDEX push_subscription_user_idx    ON push_subscription(user_id);
CREATE INDEX push_subscription_session_idx ON push_subscription(session_id);

-- outbox: 1 แถวต่อ (แถวกระดิ่ง × เครื่อง) → retry/ผลรายเครื่อง ไม่ส่งซ้ำเครื่องที่สำเร็จแล้ว
ALTER TABLE notification_outbox ADD COLUMN push_subscription_id text
  REFERENCES push_subscription(id) ON DELETE CASCADE;   -- ต้อง DEFAULT NULL เพราะ foreign_keys เปิดอยู่ (SQLite ALTER TABLE)
CREATE INDEX outbox_push_sub_idx ON notification_outbox(push_subscription_id);

-- D2 = ผู้ใช้เลือกเอง · ค่าปริยาย 'full' (โชว์เหมือนกระดิ่ง)
ALTER TABLE user ADD COLUMN push_preview text NOT NULL DEFAULT 'full' CHECK (push_preview IN ('full','hidden'));
-- D3: ไม่มีคอลัมน์สวิตช์ LINE แยก (ปิด LINE = ยกเลิกการเชื่อมเดิม · §1)
```
- `notification_outbox.channel` ไม่มี CHECK ใน DDL (ตรวจแล้วใน `drizzle/0000_init.sql`) → เพิ่ม `'web_push'` ที่ enum ของ Drizzle ใน `schema.ts` อย่างเดียว ไม่ต้อง rebuild ตาราง
- ไม่แตะคอลัมน์เดิม · รุ่นเก่าที่ยังรันอยู่ระหว่าง deploy เขียนแถวได้ตามปกติ (คอลัมน์ใหม่ทั้งหมด nullable/มี default)
- session ผูกด้วย `session.id` (= SHA-256 ของ token ซึ่งเป็น PK อยู่แล้ว · ADR 0002) — ไม่มีค่าลับเพิ่มในตารางใหม่
- เพดานเครื่องต่อผู้ใช้: เสนอ **10** (เกิน = ลบแถวที่ `last_seen_at` เก่าสุด) · ค่าจริง platform กำหนดใน `src/lib/shared/limits.ts`

### 5. การส่ง
- **เขียนคิว:** `notify()` หลัง `insertNotificationRows` → ถ้ามี env VAPID: หา subscription ของผู้รับ → เขียน outbox `channel='web_push'` แถวละ (notification, subscription) ใน transaction เดียวกัน · `payload = {kind}` + อ้าง `notification_id` (ไม่คัด params ซ้ำ — อ่านแถวกระดิ่งตอนส่ง)
- **ส่งทันที:** route ที่เรียก `notify()` สั่ง `after(() => dispatchWebPush(ids))` [NX2] · ตกหล่น/ล้ม → `/api/cron/reminders` (ทุก 15 นาที) ส่ง `web_push` ที่ค้างต่อจาก LINE ในรอบเดียวกัน · ไม่เพิ่ม schedule · กันรอบซ้อนด้วยการ claim แถวแบบมีเงื่อนไข (`UPDATE … WHERE status='pending' AND id=?`)
- **ตรวจก่อนส่งทุกแถว:** แถวกระดิ่งยังอยู่ (ถ้าถูกแทนที่/ลบไปแล้ว `notification_id` เป็น NULL → `dead: superseded`) · **ถ้าอ่านในแอปแล้ว (`read_at` ไม่ว่าง) → ไม่ส่ง** (`dead: read`) · ชนิดเตือนนัดใช้เงื่อนไข `minLead`/นัดยัง active แบบ ADR 0011 §5
- **ข้อความ:** แปลตาม `user.locale` ตอนส่ง ด้วยคีย์ข้อความชุดใหม่ `push.<kind>.title|body` (ux) · ไม่เกิน 3993 ไบต์ (ตัดชื่อยาว) · URL = หน้าเดียวกับที่กระดิ่งลิงก์ · อ่าน `user.push_preview` ของผู้รับตอนส่ง: `full` (ค่าปริยาย · D2) = ข้อความเดียวกับกระดิ่ง · `hidden` = title/body กลางทุกชนิด ไม่มีชื่อนัด/กลุ่ม/คน (URL ยังเป็น path ภายในเดิม)
- **Header:** `TTL` — เตือน 1 ชม. = จนถึงเวลาเริ่มนัด (ไม่เกิน 3600) · เตือน 1 วัน = จนถึงเวลาเริ่มนัด · ชนิดอื่น 86400 · `Urgency` — เตือนนัด `high` อื่นๆ `normal` · `Topic` — hash ไม่มีความหมาย (≤ 32 ตัว base64url) ของ `(kind, appointmentId)` สำหรับชนิดที่ "แทนที่" กันในกระดิ่ง
- **VAPID JWT:** cache ต่อ `aud` (origin ของ push service) อายุ 12 ชม. ใช้ซ้ำ ≥ 1 ชม. [A1][D2]
- **timeout** ต่อคำขอ (เสนอ 10 วินาที) · เพดานแถวต่อรอบ cron (platform กำหนด ให้จบใน 300 วินาที [V2])

| ผลจาก push service | ทำอะไร |
|---|---|
| 201 / 2xx | `sent` · `last_success_at = now` · `failure_count = 0` |
| 404 / 410 | **ลบ `push_subscription`** (outbox ของเครื่องนั้นหายตาม cascade) |
| 413 | `dead: too_large` (บั๊กฝั่งเรา — log รหัส) |
| 429 | retry ตาม `Retry-After` (ไม่น้อยกว่า backoff ADR 0007) |
| 5xx / timeout / เครือข่าย | retry ≤ 5 ครั้ง backoff ADR 0007 · `failure_count += 1` |
| 400 / 403 / 4xx อื่น | `dead` + `last_error` = รหัส + `reason` ของ Apple (เช่น `BadJwtToken`, `VapidPkHashMismatch`) · log จำนวน |
- `failure_count` ≥ 10 ติดกัน → ลบ subscription (cron รายวัน) · outbox `web_push` ที่ `sent`/`dead` เกิน 90 วันลบใน cron รายวัน (เท่า LINE · ADR 0011 §5)

### 6. ความเป็นส่วนตัว
- ข้อความบนหน้าจอล็อกตาม D2 (ค่าปริยาย `full` · ผู้ใช้เปลี่ยนเป็น `hidden` ได้ · OS ซ่อน preview ได้อีกชั้น [P1][P2]) · *security เคยแนะนำค่าปริยาย "ซ่อน" — boss เลือก `full` (WEB_PUSH_CONTRACT §1 D2)* · ไม่ส่ง สถานที่ รายละเอียดนัด PIN token โค้ด (คง `FORBIDDEN_PARAM_KEY`)
- payload เข้ารหัสถึงเครื่อง push service อ่านไม่ได้ [D3][R1] · `Topic` เป็น hash ไม่มีความหมาย
- เก็บฝั่งเรา: endpoint + คีย์ ต่อเครื่อง · ลบเมื่อปิด/ออกจากระบบ/session หมดอายุ/ลบบัญชี (cascade) · ไม่เก็บ User-Agent เพิ่ม (มีใน `session` แล้ว ใช้แสดงชื่อเครื่องได้)
- `/privacy` TH/EN เพิ่มย่อหน้าตาม research §4

### 7. ความปลอดภัย
- สิทธิ์ตรวจที่เซิร์ฟเวอร์ทุก API (§3) · ไม่รับ `userId` จาก client
- **ตรวจ endpoint (กัน SSRF):** `https:` · ไม่มี userinfo · พอร์ตปริยาย · ความยาว ≤ 1024 · โฮสต์ตรง allowlist (`*.push.apple.com` ยืนยันแล้ว [A1] · ของ Chrome/Firefox/Edge platform ยืนยันจาก endpoint จริงบน preview ก่อนตั้งค่า) · ตอนส่งไม่ตาม redirect
  - allowlist ที่ implement (`PUSH_HOST_ALLOWLIST` ใน `src/lib/integrations/push/endpoint.ts` · `dc27b8c` · ตรงตัว หรือ subdomain ตามขอบ label เฉพาะแถวที่ระบุ): `push.apple.com` (+ subdomain · Apple [A1] ยืนยันแล้ว) · `fcm.googleapis.com` (ตรงตัว · Chrome/Android) · `updates.push.services.mozilla.com` (ตรงตัว · Firefox) · `notify.windows.com` (+ subdomain · Edge/WNS) — สามรายการหลังมีแหล่งอ้างอิงในคอมเมนต์ของไฟล์นั้น (เข้าถึง 2026-12-08) แต่ **ยังไม่ยืนยันกับ endpoint จริง** → ตรวจใน D7 บน preview · เพิ่มโฮสต์ = แก้ไฟล์นั้นที่เดียว + security ตรวจ
- ตรวจ `p256dh` = 65 ไบต์ขึ้นต้น `0x04` · `auth` = 16 ไบต์ [R1]
- ไม่ log endpoint/คีย์/JWT/private key · `last_error` เป็นรหัสล้วน (กฎ 7)
- rate limit ด้วย `takeSlots` ต่อผู้ใช้: `PUT`/`DELETE` (เสนอ 20 ครั้ง/10 นาที) · `test` (เสนอ 3 ครั้ง/10 นาที) — ตัวเลขจริง platform + security กำหนด
- private key อยู่ใน env เท่านั้น · หมุนคีย์เฉพาะเมื่อรั่ว (subscription เดิมใช้ไม่ได้ทั้งหมด แอปลงทะเบียนใหม่เองตาม §2)

### 8. Env (ops · `.env.example` ไม่มีค่าจริง)
| ชื่อ | ค่า | หมายเหตุ |
|---|---|---|
| `VAPID_PUBLIC_KEY` | base64url ของ public key P-256 | ไม่ลับ แต่เก็บใน env เพื่อให้คู่กับ private key · ส่งให้ client ผ่าน server component (ไม่ใช้ `NEXT_PUBLIC_`) |
| `VAPID_PRIVATE_KEY` | base64url ของ private key | **ลับ** |
| `VAPID_SUBJECT` | `mailto:` หรือ `https://` ของเจ้าของแอป | Apple ปฏิเสธถ้าไม่ใช่ URL/`mailto:` [A1] · ห้าม localhost [L2] |
- ครบทั้ง 3 = เปิด · ไม่มีเลย = ปิด · มีบางตัว = env validation ล้มตอนบูต (ไม่เปิดครึ่งๆ)
- สร้างคีย์ด้วย CLI ของไลบรารี (`web-push generate-vapid-keys` [NX1]) บนเครื่อง boss · Preview กับ Production ใช้คู่คีย์แยกกัน

### 9. Service worker scope · header · CSP
- `/sw.js` อยู่ที่ root → scope `/` โดยไม่ต้องใช้ `Service-Worker-Allowed` [M2] · ตรงกับ `scope: "/"` ใน manifest
- `next.config.ts` (ops) เพิ่ม header เฉพาะ `/sw.js`: `Cache-Control: no-cache, no-store, must-revalidate` [NX1] · CSP ทั้งเว็บยังครอบ `/sw.js` อยู่แล้วผ่าน `/:path*`
- **CSP ไม่ต้องเปลี่ยน**: `worker-src 'self'` อนุญาต `/sw.js` อยู่แล้ว [M3] · การรับ/ส่ง push ไม่ผ่าน `connect-src` ของหน้า · **ห้ามผ่อน CSP เพื่อฟีเจอร์นี้** — ถ้าทดสอบบน preview แล้วต้องเปลี่ยนจริง ให้หยุดและเสนอ ADR แก้ (ADR 0014)
- ไม่ใช้ `proxy.ts` (ADR 0001 §1 คงเดิม)

### 10. ส่วนที่เติม/เปลี่ยนจาก ADR 0007 / 0011
| เดิม | ใหม่ | ชนิด |
|---|---|---|
| ADR 0007 §2 `id: 'in_app' \| 'line'` | + `'web_push'` · `isEnabledFor` = มี env + มี subscription | เติม |
| ADR 0007 §2 outbox แถวละผู้รับ | `web_push` แถวละ (ผู้รับ × เครื่อง) ผ่าน `push_subscription_id` | เติม |
| ADR 0011 §8 "outbox มาจาก cron เท่านั้น ไม่ใช้ `after()`" | `web_push` ใช้ `after()` + cron เก็บตก · LINE คงเดิม | เติม |
| ADR 0011 §5 `LINE_KINDS` | ไม่เปลี่ยน (D3) | — |

### 11. คำตัดสินของ boss (D1–D7)
ตัดสิน 2026-12-07/08 ใน [WEB_PUSH_CONTRACT §1](../contracts/WEB_PUSH_CONTRACT.md) — ใช้ตามข้อเสนอ architect ทุกข้อ · ตารางเดิมคงไว้เพื่อบันทึกทางเลือกที่พิจารณา

| # | ผลตัดสิน | ผลต่อแบบ |
|---|---|---|
| D1 | **ทำ** | ทั้ง ADR นี้ |
| D2 | **ง.** ผู้ใช้เลือกเองใน `/me` · ค่าปริยาย = ก. (โชว์เหมือนกระดิ่ง) | คอลัมน์ `user.push_preview` (§4) · สวิตช์ในการ์ด (§2) · `PATCH /api/me/push` (§3) · ข้อความตอนส่ง (§5) |
| D3 | **ข.** เปิด/ปิด push กับ LINE แยกกัน · ไม่ข้าม LINE อัตโนมัติ | §1 · ไม่มีคอลัมน์ใหม่ฝั่ง LINE · UI บอกว่าอาจได้ซ้ำ |
| D4 | **ข.** การ์ดใน `/me` + แถบชวนครั้งเดียวในหน้าหลัก | §2 |
| D5 | **ก.** ทุกชนิดของกระดิ่ง | §1 · เทสต์ข้อ 1 วนทุกชนิดใน `NOTIFICATION_KINDS` |
| D6 | **ไม่ทำ**ตัวเลขบนไอคอนในรอบนี้ | §2 (นอกขอบเขต) |
| D7 | **ข.** boss ลองบน iPhone/Android จริงบน preview ก่อน merge (คีย์ VAPID ของ preview แยกจาก prod) | Test requirements ข้อ 10 · ผลบันทึกใน `docs/reports/` |

ทางเลือกที่พิจารณา (ร่าง 2026-12-06):

| # | คำถาม | ทางเลือก | ข้อเสนอ architect |
|---|---|---|---|
| D1 | ทำ Web Push ไหม | ทำ / ไม่ทำ / รอ | **ทำ** — ไม่มีค่าต่อข้อความ ไม่มีเพดาน 300 ส่งได้ทุกชนิดของกระดิ่ง |
| D2 | หน้าจอล็อกโชว์รายละเอียดไหม | ก. เหมือนกระดิ่ง (ชื่อนัด/กลุ่ม/คน/เวลา) · ข. แบบ LINE (ชื่อนัด เวลา กลุ่ม ไม่มีชื่อคน) · ค. ไม่โชว์ ("มีการแจ้งเตือนใหม่") · ง. ผู้ใช้เลือกเองใน `/me` | **ง.** ค่าปริยาย = ก. และมีสวิตช์ "ซ่อนรายละเอียดบนหน้าจอล็อก" (OS ซ่อน preview ได้อีกชั้น [P1][P2]) · ต้องเพิ่มคอลัมน์ `user.push_preview` |
| D3 | อยู่กับ LINE ยังไง | ก. ส่งทั้งคู่เสมอ · ข. ผู้ใช้เปิด/ปิดแต่ละช่องทางเอง · ค. มี push แล้วข้าม LINE อัตโนมัติ · ง. เลิก LINE | **ข.** — ระบบรู้แค่ว่าส่งให้ push service สำเร็จ ไม่รู้ว่าขึ้นจอจริง (ค. เสี่ยงคนไม่ได้เตือนเลย) · UI บอกว่าเปิดทั้งคู่จะได้ซ้ำ |
| D4 | เปิดอัตโนมัติหรือให้ผู้ใช้เลือก | เปิดอัตโนมัติ **ทำไม่ได้ทางเทคนิค** (ต้องเป็นการแตะของผู้ใช้ [W1][A1][M1]) → เลือกที่วางปุ่ม: ก. การ์ดใน `/me` อย่างเดียว · ข. ก. + แถบชวนครั้งเดียวในหน้าหลัก เมื่อเปิดจากไอคอนหน้าจอโฮมและยังไม่เปิดแจ้งเตือน (ปิดได้ ไม่ถามซ้ำ) | **ข.** — ผู้ใช้ส่วนใหญ่ไม่เข้า `/me` เอง |
| D5 | ส่งชนิดไหน | ก. ทุกชนิดของกระดิ่ง · ข. เฉพาะเรื่องนัด (สร้าง/แก้/ยกเลิก/เตือน/ชวนตอบ) + คำเชิญ | **ก.** ตามที่ boss ถาม ("แจ้งเตือนเดียวกับกระดิ่ง") · ถ้าจริงแล้วถี่ไป ค่อยตัดในรอบถัดไป |
| D6 | ตัวเลขบนไอคอนแอป (Badging API) | ทำ / ไม่ทำในรอบแรก | **ไม่ทำในรอบแรก** — ลดขอบเขต · ทำได้ภายหลังโดยไม่ต้องแก้ schema [W1][A1] |
| D7 | ทดลองก่อนเปิดให้ทุกคน | ก. เปิดทุกคนทันทีหลัง merge · ข. boss ลองบน iPhone/Android จริงบน preview ก่อน merge (ต้องมีคีย์ VAPID ของ preview) | **ข.** — iOS ไม่มีเอกสารรับประกันการส่งถึง (research §8) |

## Alternatives considered
| ทางเลือก | ทำไมไม่เลือก |
|---|---|
| ผูก subscription กับผู้ใช้อย่างเดียว (ไม่ผูก session) | ต้องตามลบเองทุกจุด (logout, logout-all, เปลี่ยน PIN, ระงับ/ลบบัญชี) ลืมจุดเดียว = เครื่องที่ออกจากระบบแล้วยังได้ข้อความ · cascade จาก `session` ครบทุกกรณีในที่เดียว |
| outbox แถวละผู้รับ แล้ววนทุกเครื่องตอนส่ง | retry ทั้งแถว = เครื่องที่สำเร็จแล้วได้ซ้ำ · ติดตามผลรายเครื่องไม่ได้ |
| ส่งแบบ synchronous ใน request | push service ช้า/ล่มแล้วการกระทำหลัก (สร้างนัด ฯลฯ) ช้าตาม · ไม่มี retry (เหตุผลเดียวกับ ADR 0007) |
| ส่งจาก cron อย่างเดียว | ข้อความเหตุการณ์ (นัดใหม่/ยกเลิก) ช้า 15–30 นาทีบน Hobby (ADR 0011 §4) |
| บริการ push ภายนอก (OneSignal, Firebase SDK ฯลฯ) | เพิ่มบริการ/สคริปต์บุคคลที่สาม → ต้องผ่อน CSP และข้อมูลผู้ใช้ออกไปอีกที่ · VAPID มาตรฐานพอ — ไม่ได้ค้นราคา/เงื่อนไขของบริการเหล่านี้ในรอบนี้ |
| เขียนการเข้ารหัส RFC 8291/8292 เอง | เสี่ยงผิดพลาดด้านคริปโต · web.dev แนะนำใช้ไลบรารี [D2] |
| ใช้ `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | ฝังตอน build · ส่งผ่าน server component ได้ผลเท่ากันและเก็บ env ไว้ที่เดียว |
| Service worker ทำ offline cache ด้วย | นอกคำถาม · เสี่ยงข้อมูลส่วนตัวค้างหลังออกจากระบบ (#63) |

## Consequences
- + ส่งได้ทุกชนิดของกระดิ่ง ไม่มีเพดานรายเดือนที่ค้นพบ · ไม่ต้องผูกบัญชีด้วยโค้ด
- + ออกจากระบบ/ลบบัญชีแล้ว push หยุดเองด้วย cascade · ไม่ต้องแก้ CSP
- + ช่องทาง LINE เดิมไม่เปลี่ยน (D3)
- − ผู้ที่เปิดทั้ง push และ LINE ได้ข้อความเตือนนัดซ้ำสองช่องทาง (D3 · UI บอกไว้)
- − iPhone ต้องติดตั้งลงหน้าจอโฮมก่อน — ผู้ใช้บางส่วนจะไม่ทำ · ต้องมีคำแนะนำที่ชัด
- − ความน่าเชื่อถือบน iOS ไม่มีเอกสารรับประกัน · ระบบรู้แค่ "push service รับแล้ว"
- − migration ใหม่ + env ใหม่ 3 ค่า + dependency ใหม่ (`web-push`, MPL-2.0) + ไฟล์ static `public/sw.js` ที่ต้องดูแล
- − ข้อความบนหน้าจอล็อกอาจเปิดเผยชื่อนัด/กลุ่มให้คนข้างๆ เห็น (บรรเทาด้วย D2)
- − ฟีเจอร์ที่ทดสอบอัตโนมัติจนสุดทางไม่ได้ — การรับจริงต้องทดสอบด้วยมือบนเครื่องจริงทุกครั้งที่แก้ส่วนนี้

## Test requirements
1. **Payload** (`tests/...` unit): ทุกชนิดใน `NOTIFICATION_KINDS` มีคีย์ `push.<kind>.*` ทั้ง TH/EN (เทสต์วนจาก union) · ขนาดหลังแปลง ≤ 3993 ไบต์แม้ชื่อยาวสุด · โหมด `hidden` ไม่มีชื่อนัด/กลุ่ม/คนใน payload · ไม่มีคีย์ต้องห้าม · URL เป็น path ภายในเท่านั้น
2. **Outbox**: `notify()` เขียนแถว `web_push` เท่าจำนวน (ผู้รับ × เครื่อง) ใน transaction เดียว · ไม่มี env = ไม่เขียน · ผู้รับที่ถูกเพดาน unread ตัดออก = ไม่มี push · inject error → rollback ทั้งกระดิ่งและ outbox
3. **Dispatcher** (push service จำลอง): ตาราง §5 ทุกแถว · 404/410 ลบ subscription และแถวค้างของเครื่องนั้น · 429 เคารพ `Retry-After` · อ่านแล้ว/ถูกแทนที่ = ไม่ส่ง · รัน `after()` กับ cron พร้อมกันไม่ส่งซ้ำ · เครื่องหนึ่งล้ม เครื่องอื่นยังได้ · JWT ถูกใช้ซ้ำภายใน 1 ชม. ต่อ `aud`
4. **วงจรชีวิต**: logout ลบ subscription ของ session นั้นเท่านั้น · logout-all/เปลี่ยน PIN/ระงับ/ลบบัญชี/session หมดอายุ (cron) ลบตามกติกา ADR 0002 · endpoint เดิมสลับบัญชี → เป็นของบัญชีใหม่คนเดียว · เกินเพดานเครื่อง → ลบตัวเก่าสุด
5. **สิทธิ์ (กฎ 6)**: ผู้ใช้ A ดู/ลบ subscription ของ B ไม่ได้ (404) · ไม่ล็อกอิน = 401 · `PATCH /api/me/push` เปลี่ยนได้แค่ `push_preview` ของตัวเอง (ค่านอก `full|hidden` = 400) · ทุก endpoint อยู่ใน manifest ของ API
6. **ตรวจ input/SSRF**: `http:`, IP ตรง, localhost, userinfo, พอร์ตแปลก, โฮสต์นอก allowlist, ยาวเกิน, คีย์ผิดขนาด → 400 · rate limit ทำงาน
7. **ไม่มีความลับใน log/`last_error`**: ค้น endpoint/p256dh/auth/JWT ใน log จำลองและฐานหลัง flow → ไม่เจอ
8. **Header/CSP** (`tests/ops/headers.test.ts`): `/sw.js` มี `Cache-Control` ตาม §9 · CSP ทุก path **ไม่เปลี่ยน** จากก่อนรอบ
9. **Service worker** (static + e2e Chromium): ไม่มี `fetch` listener · `notificationclick` ปฏิเสธ URL ภายนอก · e2e: ให้สิทธิ์ notifications ใน context แล้วลงทะเบียน/ยกเลิกจาก `/me` ได้ · ไม่รองรับ (ไม่มี `PushManager`) แสดงคำแนะนำ · แถบชวน D4 แสดงเฉพาะ standalone + ยังไม่ลงทะเบียน และปิดแล้วไม่กลับมา · สวิตช์ซ่อนรายละเอียด (D2) · TH/EN × สว่าง/มืด × 375/390/768 (การรับ push จริงบน CI — ยังไม่ยืนยันว่าทำได้ ถ้าไม่ได้ให้เขียนเหตุผล)
10. **ทดสอบมือ (qa + boss · บันทึกใน `docs/reports/`)**: iPhone iOS 16.4–18.3 (ถ้ามีเครื่อง) และ 18.4+ ที่ติดตั้งลงหน้าจอ · Android Chrome ทั้งติดตั้ง/ไม่ติดตั้ง · ล็อกจอแล้วสร้างนัดจากอีกบัญชี → เด้งบนหน้าจอล็อก · กดแล้วเปิดหน้านัดถูกต้อง · ออกจากระบบแล้วไม่ได้รับ · ลบไอคอนแอปแล้วเซิร์ฟเวอร์ลบ subscription ในรอบถัดไป (ยืนยันข้อสันนิษฐาน 410)

## แหล่งอ้างอิง
ใช้ชุดเดียวกับ [research/WEB_PUSH.md § แหล่งอ้างอิง](../research/WEB_PUSH.md#แหล่งอ้างอิง-เข้าถึง-2026-12-06) (เข้าถึง 2026-12-06) — รหัสที่ใช้ในไฟล์นี้: W1, W2, A1, P1, P2, D2, D3, D4, C1, M1, M2, M3, R1, NX1, NX2, V2, L2 · SQLite ALTER TABLE: https://www.sqlite.org/lang_altertable.html

**ยังไม่ยืนยัน (ต้องตรวจในรอบลงมือ)**: รายการใน research §8 ทั้งหมด · โดยเฉพาะ allowlist โฮสต์ของ Chrome/Firefox/Edge, 410 หลังลบแอปบน iPhone, การใช้ Declarative Web Push ร่วมกับ `sw.js` บน iOS 18.4+ จริง และว่า CSP ของ `/sw.js` ไม่ขวาง `showNotification`/`openWindow`
