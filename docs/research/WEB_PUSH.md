# Research: Web Push (แจ้งเตือนเด้งเข้ามือถือ) สำหรับแมวเจอกัน

> ผู้เขียน: architect · 2026-12-06 · ที่มา: [PERF_UX_CONTRACT §4 W1](../contracts/PERF_UX_CONTRACT.md) · การออกแบบอยู่ใน [ADR 0018](../adr/0018-web-push.md) (Accepted 2026-12-08 · boss ตัดสิน D1–D7 ใน [WEB_PUSH_CONTRACT §1](../contracts/WEB_PUSH_CONTRACT.md) · ร่างเดิม `ADR_0018_WEB_PUSH_PROPOSED.md` ในโฟลเดอร์นี้ย้ายไปแล้ว)
> แหล่งอ้างอิงทุกข้อเข้าถึงวันที่ **2026-12-06** · ป้าย **[ยืนยัน]** = เอกสารทางการเขียนไว้ตรงๆ · **[อนุมาน]** = สรุปจากเอกสารหลายชิ้น แต่ไม่มีประโยคยืนยันตรง · **[ยังไม่ยืนยัน]** = ไม่พบเอกสาร ต้องทดสอบบนเครื่องจริง/preview
> เอกสารนี้เป็น research เท่านั้น ยังไม่มีโค้ด ยังไม่มี migration ยังไม่มี env ใหม่

## 0. คำตอบสั้นสำหรับ boss

**ทำได้** — ส่งแจ้งเตือนชุดเดียวกับกระดิ่งในแอปไปเด้งที่มือถือ เห็นบนหน้าจอล็อกได้เหมือนแอปทั่วไป แม้ปิดแอปอยู่ [W1][A1]
- **ใช้ได้กับ:** iPhone/iPad **iOS/iPadOS 16.4 ขึ้นไป เฉพาะเมื่อเพิ่มแอปลงหน้าจอโฮมแล้ว** (เปิดในแท็บ Safari เฉยๆ ไม่ได้) [W1] · Android Chrome **ใช้ได้ทั้งแบบติดตั้งและไม่ติดตั้ง** (ติดตั้งแล้วกดแจ้งเตือนจะเปิดเป็นแอปเต็มจอได้ดีกว่า) [D1][D3] · คอมพิวเตอร์ Chrome/Edge/Firefox และ Safari บน macOS 13+ (ต้องเปิดเบราว์เซอร์ค้างไว้เบื้องหลัง) [A1][D1]
- **ผู้ใช้ต้องทำ:** (iPhone) เปิดเว็บใน **Safari** → Share → Add to Home Screen → เปิดแอปจากไอคอน → กดปุ่ม "เปิดแจ้งเตือน" ในแอป → กด Allow · (Android) กดปุ่ม "เปิดแจ้งเตือน" → Allow (ติดตั้งผ่าน Chrome → Install app ด้วยจะดีกว่า แต่ไม่บังคับ) · ระบบเปิดให้อัตโนมัติไม่ได้ ต้องเป็นการกดของผู้ใช้เท่านั้น [W1][A1][M1]
- **ข้อจำกัด iOS:** ต้องติดตั้งลงหน้าจอโฮมก่อน · ต้องขอสิทธิ์จากการแตะปุ่มเท่านั้น · ทุกข้อความที่ส่งต้องแสดงขึ้นจอทันที ไม่เช่นนั้น Safari ถอนสิทธิ์ [A1] · ใช้บน Shared iPad ไม่ได้ [W1] · ไม่มีเอกสารรับประกันว่าส่งถึง 100% หรือถึงภายในกี่วินาที [ยังไม่ยืนยัน]
- **ต้องสร้าง:** service worker (`/sw.js`) · ปุ่มเปิด/ปิดใน `/me` + คำแนะนำติดตั้งสำหรับ iPhone · คีย์ VAPID 3 ค่าใน env · ตาราง `push_subscription` (migration ใหม่) · ตัวส่งฝั่งเซิร์ฟเวอร์ (ไลบรารี `web-push`) ต่อเข้า `notify()` + outbox + cron 15 นาทีที่มีอยู่ · ลบ subscription ที่ตายเมื่อได้ 404/410 · **manifest มีอยู่แล้วและผ่านเงื่อนไข iOS แล้ว (`display: standalone`)** · **CSP ไม่ต้องผ่อน** (คาดว่า — ยืนยันบน preview)
- **ต้นทุน:** ไม่ต้องสมัครบัญชีนักพัฒนา Apple [W1][A1] · ไม่พบหน้าราคาหรือเพดานรายเดือนของ push service ของ Apple/Google สำหรับ web push → **ไม่มีค่าต่อข้อความเท่าที่ค้นได้** [อนุมาน] · ค่าใช้จ่ายฝั่งเราคือเวลา function บน Vercel Hobby ซึ่งอยู่ในโควตาฟรี [V1][V2]
- **เทียบ LINE OA:** push **ไม่มีเพดาน 300 ข้อความ/เดือน** และส่งได้ทุกชนิดของกระดิ่ง ไม่ต้องผูกบัญชีด้วยโค้ด · แต่ iPhone ต้องติดตั้งลงหน้าจอก่อน (ขั้นตอนยากกว่า "เพิ่มเพื่อน LINE") และความเสถียรบน iOS ยังต้องลองจริง · ข้อแนะนำ: **ใช้คู่กัน ให้ผู้ใช้เลือกเปิด/ปิดแต่ละช่องทางเอง** (รายละเอียด §5 และ ADR 0018)

---

## 1. รองรับที่ไหน

| แพลตฟอร์ม | รองรับ | เงื่อนไข | แหล่ง |
|---|---|---|---|
| iPhone / iPad (Safari) | iOS/iPadOS **16.4+** | ต้อง Add to Home Screen และ manifest มี `display` เป็น `standalone` หรือ `fullscreen` · ขอสิทธิ์ได้เฉพาะ "เพื่อตอบการกระทำของผู้ใช้โดยตรง" เช่นกดปุ่ม · เรียก subscribe **ทันที** ใน event handler ของการแตะ | [ยืนยัน] [W1][A1] |
| iPhone / iPad — Declarative Web Push | iOS/iPadOS **18.4+** · macOS Safari 18.5 | รูปแบบ payload ใหม่ (JSON `"web_push": 8030`) ที่ระบบแสดงเองโดยไม่ต้องพึ่ง service worker · ส่งแบบเดียวกันแล้วเบราว์เซอร์เก่ายังใช้ service worker ได้ (backward compatible) | [ยืนยัน] [W2][W3] |
| iPhone — เบราว์เซอร์อื่น (Chrome iOS ฯลฯ) | มีเงื่อนไข | Add to Home Screen จากเบราว์เซอร์อื่นได้เฉพาะเบราว์เซอร์ที่มี entitlement `com.apple.developer.web-browser` · Chrome iOS เวอร์ชันปัจจุบันทำได้หรือไม่ — **ไม่ได้ทดสอบ** → แนะนำผู้ใช้ให้ใช้ Safari | [ยืนยัน] เงื่อนไข [W1] · [ยังไม่ยืนยัน] Chrome iOS |
| iPhone — เปิดจากในแอป LINE (in-app browser) | ไม่น่าได้ | in-app browser ไม่ใช่ Safari จึงทำ Add to Home Screen ไม่ได้ตามเงื่อนไขข้างบน · ลิงก์จาก LINE ของเรามี `?openExternalBrowser=1` อยู่แล้ว (ADR 0011 §6) | [อนุมาน] |
| Android Chrome | รองรับ | **ไม่ต้องติดตั้ง** ก็รับ push ได้ · Android ปลุกเบราว์เซอร์และ service worker ให้แม้ปิดแอปอยู่ · กดแจ้งเตือนจะเปิดแบบเต็มจอ (standalone) ถ้าเปิดจากหน้าจอโฮมภายใน 10 วันล่าสุด ไม่งั้นเปิดในแท็บ Chrome | [ยืนยัน] [D1] · ไม่ต้องติดตั้ง: [อนุมาน] จาก [D1] ที่ไม่ระบุว่าต้องติดตั้ง |
| Android Chrome 155+ | รองรับ | กล่องขอสิทธิ์แบบใหม่ที่ไม่บังจอ อาจ **หมดเวลาเอง** แล้ว `requestPermission()` คืน `'default'` · ผู้ใช้เปิดทีหลังได้จาก Site Controls → ต้องฟัง `permissions.query({name:'notifications'}).onchange` | [ยืนยัน] [C1] |
| Chrome (Android/เดสก์ท็อป) ถอนสิทธิ์อัตโนมัติ | — | Chrome ถอนสิทธิ์แจ้งเตือนของเว็บที่ผู้ใช้ไม่ค่อยเข้าแต่ส่งเยอะ · **ไม่ใช้กับเว็บแอปที่ติดตั้งแล้ว** | [ยืนยัน] [C2] |
| เดสก์ท็อป Chrome / Edge / Firefox | รองรับ | ได้รับเมื่อเบราว์เซอร์ยังรันอยู่ (แม้ไม่มีหน้าต่างเปิด) · ปิดเบราว์เซอร์สนิท = ไม่ได้รับ | [ยืนยัน] [D1] |
| macOS Safari | Safari 16 บน macOS 13+ | หน้าเว็บปกติ (ไม่ต้องติดตั้ง) | [ยืนยัน] [A1] |

**ข้อสังเกตเรื่องตัวเลขรุ่น:** caniuse (ข้อมูล ณ วันที่เข้าถึง) แสดง iOS Safari 16.4 ขึ้นไปเป็น "partial support" [N2] — สอดคล้องกับเงื่อนไขต้องติดตั้งลงหน้าจอโฮมของ [W1] แต่หน้า caniuse ไม่ได้เขียนเหตุผลไว้ [อนุมาน]

## 2. ของที่ต้องมี

| ชิ้น | มีแล้ว? | รายละเอียด | แหล่ง |
|---|---|---|---|
| Web app manifest | **มีแล้ว** — `src/app/manifest.ts`: `display: "standalone"`, `id: "/"`, `scope: "/"`, ไอคอน 192/512/maskable | ผ่านเงื่อนไข iOS ข้อ `display` แล้ว · `id` ใช้ระบุแอปและ sync การตั้งค่า Focus ข้ามเครื่อง — **ห้ามเปลี่ยน `id` หลังเปิดใช้** | [ยืนยัน] [W1] · ไฟล์ใน repo |
| Service worker | **ยังไม่มี** (ไม่พบ `serviceWorker`/`sw.js` ใน `src`/`public`) | ไฟล์ `public/sw.js` → scope `/` (scope ปริยาย = โฟลเดอร์ของไฟล์ ถ้าอยู่ที่ root ไม่ต้องใช้ `Service-Worker-Allowed`) · ลงทะเบียนด้วย `updateViaCache: 'none'` · ต้องมี `push` (แสดงแจ้งเตือน **ทุกครั้ง**) และ `notificationclick` (เปิดหน้าใน app) · **ไม่มี `fetch` handler / ไม่ cache อะไร** (ดู §6) | [ยืนยัน] [M2][NX1][A1] |
| คีย์ VAPID | ยังไม่มี | คู่คีย์ ECDSA P-256 · public key ใส่ตอน `subscribe({ userVisibleOnly: true, applicationServerKey })` · private key เซ็น JWT · JWT `aud` = origin ของ push service · `exp` ไม่เกิน 24 ชม. · `sub` เป็น URL หรือ `mailto:` · Apple: public key ต้องตรงกับที่ใช้ subscribe และ **อย่าสร้าง JWT ใหม่ถี่กว่าชั่วโมงละครั้ง** · ไลบรารี `web-push` 4.0 เตือนห้ามใช้ subject ที่เป็น localhost | [ยืนยัน] [M1][D2][A1][L2] |
| ตารางเก็บ subscription | ยังไม่มี → **migration ใหม่** | เก็บ `endpoint` + `keys.p256dh` (จุด P-256 แบบ uncompressed 65 ไบต์) + `keys.auth` (16 ไบต์) ผูกกับผู้ใช้ · โครงร่างใน ADR 0018 §4 | [ยืนยัน] ขนาดคีย์ [R1] · [ยืนยัน] ต้องเก็บคู่กับบัญชี [A1] |
| การเข้ารหัส payload | ยังไม่มี | aes128gcm (RFC 8291) · push service ต้องรับ payload อย่างน้อย 4096 ไบต์ ≈ ข้อความจริงได้สูงสุด 3993 ไบต์ · Apple: เกิน 4 KB ได้ 413 `PayloadTooLarge` | [ยืนยัน] [R1][D4][A1] |
| ตัวส่งจากเซิร์ฟเวอร์ | ใช้ของเดิมได้ | `notify()` เขียน outbox ใน transaction เดียวกับกระดิ่ง (แบบ LINE) → ส่งทันทีหลังตอบผู้ใช้ด้วย `after()` ของ Next (best-effort ไม่ retry) → `/api/cron/reminders` (Vercel Schedules ทุก 15 นาที) เก็บตก/retry · ไม่ต้องเพิ่ม schedule ใหม่ | [ยืนยัน] `after` [NX2] · ADR 0007 §2, ADR 0011 §4 |
| ไลบรารี | ยังไม่มี | `web-push` (web-push-libs) — §7 | [L1][L2] |
| ลบ subscription ที่หมดอายุ | ยังไม่มี | push service ตอบ **404 หรือ 410 = ลบ subscription ออกจากฐาน** (Apple: 410 "device token has expired") · 413 = payload ใหญ่ไป · 429 = รอตาม `Retry-After` · 400/403 = header/VAPID ผิด (Apple ส่ง `reason` เช่น `BadJwtToken`, `VapidPkHashMismatch`) | [ยืนยัน] [D4][A1] |
| Header ของ `/sw.js` | ยังไม่มี | Next แนะนำ `Cache-Control: no-cache, no-store, must-revalidate` + CSP เข้มสำหรับไฟล์นี้ · CSP ทั้งเว็บของเราใช้กับ `/sw.js` อยู่แล้วผ่าน `source: "/:path*"` | [ยืนยัน] [NX1] · ไฟล์ `next.config.ts` |

**ขั้นตอนฝั่งผู้ใช้ (ลำดับที่เอกสารกำหนด):** ผู้ใช้กดปุ่ม → `Notification.requestPermission()` / `pushManager.subscribe()` ทันทีใน handler → ได้ `PushSubscription` → ส่งไปเก็บที่เซิร์ฟเวอร์พร้อมบัญชีผู้ใช้ → เซิร์ฟเวอร์ส่งไป push service → เบราว์เซอร์ปลุก service worker ให้แสดงแจ้งเตือน [A1][D3][M1]

**push service เลือกโดยเบราว์เซอร์ เราเลือกไม่ได้** — เซิร์ฟเวอร์ส่งไปที่ `endpoint` ที่เบราว์เซอร์ให้มา [D3] · Apple ใช้ `https://*.push.apple.com` [ยืนยัน][A1][W1] · Chrome ใช้โฮสต์ของ FCM และ Firefox ใช้ `updates.push.services.mozilla.com` [ยังไม่ยืนยันจากเอกสารทางการ — มาจากบทความผู้ให้บริการ push และเอกสาร autopush][X1][X2] · Edge (เดสก์ท็อป) — ไม่ได้ค้น [ยังไม่ยืนยัน]

## 3. ส่งอะไร

- **ชุดเดียวกับกระดิ่ง** — ทุกชนิดใน `NOTIFICATION_KINDS` (`src/lib/data/notifications/notify.ts` · 20 ชนิด ณ วันนี้) ต่างจาก LINE ที่ส่งเฉพาะ `LINE_KINDS` 4 ชนิด (เตือน 1 วัน/1 ชม. + ยกเลิกนัด) เพราะ LINE มีเพดานโควตา · push ไม่มีเพดานรายเดือนที่ค้นพบ จึงส่งได้ครบ
- ผู้รับ = คนที่ได้แถวกระดิ่งจริง (หลังผ่านเพดาน unread ต่อกลุ่มและการแทนที่รายการค้างอ่านเดิมของ `notify()`) — ไม่มีผู้รับเพิ่มจากกระดิ่ง
- ข้อความแปลตาม `user.locale` ตอนส่ง (เหมือน LINE · ADR 0007 §2) · กดแล้วเปิดหน้าเดียวกับที่กระดิ่งลิงก์ไป (หน้านั้นตรวจ session + สิทธิ์ที่เซิร์ฟเวอร์ตามเดิม · กฎ 6)
- รายการที่ "แทนที่" กันในกระดิ่ง (`appointment.updated`, `rsvp_changed`) → ใช้ `tag` ของ notification บนเครื่อง และ header `Topic` (≤ 32 ตัว base64url) ให้ push service แทนที่ข้อความที่ยังค้างส่ง ไม่เด้งซ้ำหลายครั้ง [ยืนยัน กลไก Topic][A1][D2] · พฤติกรรม `tag` บน iOS กับ Declarative Web Push มีรายงานบั๊กจากผู้ใช้ (2026-07) [ยังไม่ยืนยัน][W4]
- `TTL`: Apple เก็บข้อความไว้ได้ไม่เกิน 30 วันตามค่าที่ส่ง และจำนวนที่เก็บระหว่างเครื่องออฟไลน์มีจำกัด [ยืนยัน][A1] → เสนอ TTL ตามชนิด (เตือน 1 ชม. ไม่ควรมาถึงหลังนัดเริ่ม) ดู ADR 0018 §5
- `Urgency: high` สำหรับเตือนก่อนนัด · `normal` สำหรับชนิดอื่น [ยืนยัน ความหมายของค่า][A1][D2]
- ไอคอนตัวเลขบนแอป (Badging API: `setAppBadge`) ใช้ได้บน iOS 16.4+ ที่ติดตั้งแล้ว ตั้งได้ตอนจัดการ push เบื้องหลัง [ยืนยัน][W1][A1] — เป็นของแถมที่ boss เลือกได้ (ADR 0018 D6)

### อยู่ร่วมกับ LINE OA
| แบบ | ผล | หมายเหตุ |
|---|---|---|
| ก. ส่งทั้งคู่เสมอ | คนที่เปิดทั้งสองได้เตือนนัดซ้ำ 2 ที่ | ง่ายสุด แต่รำคาญ และกินโควตา LINE เท่าเดิม |
| ข. ผู้ใช้เลือกเปิด/ปิดเองทีละช่องทาง (**แนะนำ**) | ผู้ใช้คุมเอง · ถ้าเปิดทั้งคู่ UI บอกว่าจะได้ซ้ำ | ไม่ต้องเดาว่า push ส่งถึงจริงไหม · คนที่ปิด LINE ช่วยลดโควตา |
| ค. มี push แล้วข้าม LINE อัตโนมัติ | ไม่ซ้ำ ประหยัดโควตา | เสี่ยง: push บน iOS อาจเงียบหาย (§8) แล้วผู้ใช้ไม่ได้เตือนเลย · ระบบรู้แค่ว่า "ส่งให้ push service สำเร็จ" ไม่รู้ว่าขึ้นจอจริง [อนุมาน จาก 201 ของ Apple = "Success" ของการรับคำขอ][A1] |
| ง. ยกเลิก LINE ใช้ push อย่างเดียว | ประหยัดสุด | คน iPhone ที่ไม่ติดตั้งแอปจะไม่มีช่องทางนอกแอปเลย |

## 4. ความเป็นส่วนตัว

- **ข้อมูลผ่าน Apple/Google:** payload ถูกเข้ารหัสด้วยคีย์ของเครื่องผู้รับ push service **อ่านเนื้อหาไม่ได้** [ยืนยัน][D3][D2][R1] · สิ่งที่ push service เห็นได้คือ endpoint, เวลาที่ส่ง, ขนาด, header (`TTL`/`Topic`/`Urgency`) และ origin ของเซิร์ฟเวอร์เรา (ผ่าน VAPID) [อนุมาน จากโครงสร้างโปรโตคอล][D2] → **ห้ามใส่ข้อมูลใน `Topic`** ใช้ค่า hash ที่ไม่มีความหมาย
- เทียบ LINE: ข้อความ LINE ถูกเก็บในแชทและ LINE อ่านได้ ลบ/แก้ไม่ได้ (ADR 0011 §6) · push เนื้อหาไม่ถูกเก็บที่ผู้ให้บริการในรูปที่อ่านได้ แต่ **ขึ้นบนหน้าจอล็อก** ซึ่งคนข้างๆ เห็นได้
- **หน้าจอล็อก:** การแสดงเนื้อหาขึ้นกับตั้งค่า OS ด้วย — iPhone "Show Previews" มี Always / When Unlocked / Never ตั้งรายแอปได้ [ยืนยัน][P1] · Android ซ่อนเนื้อหาที่อ่อนไหวบนหน้าจอล็อกได้ ทั้งทั้งเครื่องและรายแอป [ยืนยัน][P2] · ค่าปริยายของแต่ละเครื่อง [ยังไม่ยืนยัน]
- ชื่อนัด/ชื่อกลุ่มเป็นข้อความอิสระ อาจมีข้อมูลส่วนตัว → ทางเลือกให้ boss (ADR 0018 D2):
  - **ละเอียด** — ใช้ข้อความเดียวกับกระดิ่ง (ชื่อนัด ชื่อกลุ่ม เวลา ชื่อคนกระทำ)
  - **แบบ LINE** — ชื่อนัด วันเวลา ชื่อกลุ่ม ไม่มีชื่อคน/สถานที่ (ตรงกับที่ boss ยอมรับไว้แล้วใน ADR 0011 §6)
  - **ไม่โชว์รายละเอียด** — "แมวเจอกัน · มีการแจ้งเตือนใหม่" ต้องเปิดแอปดู · payload ไม่มีข้อมูลส่วนตัวเลย
  - **ให้ผู้ใช้เลือก** ใน `/me` (ต้องเพิ่มคอลัมน์)
- ไม่ส่ง: PIN, token, โค้ดเชิญ, สถานที่, รายละเอียดนัด (คงกติกา `FORBIDDEN_PARAM_KEY` + กฎ 7)
- `/privacy` (TH/EN) ต้องเพิ่มย่อหน้า: เก็บ endpoint ของเครื่อง · ส่งผ่าน push service ของ Apple/Google/Mozilla แบบเข้ารหัส · ข้อความขึ้นหน้าจอล็อก · ลบเมื่อปิด/ออกจากระบบ/ลบบัญชี

## 5. ความปลอดภัย

- **ผูก subscription กับ session ไม่ใช่แค่ผู้ใช้** (ข้อเสนอ ADR 0018 §4): FK `session_id → session.id ON DELETE CASCADE` → ออกจากระบบเครื่องนี้ / ออกทุกเครื่อง / เปลี่ยน PIN (ลบ session อื่น) / ระงับ-ลบบัญชี (ลบทุก session · ADR 0002) = subscription หายเองในคำสั่งเดียวกัน ไม่ต้องจำไปลบทีละที่ · เครื่องที่ออกจากระบบแล้วไม่ได้รับข้อความของบัญชีเดิม · session หมดอายุ (60 วัน sliding) แล้ว cron รายวันลบ → subscription หายด้วย → เข้าใหม่แล้วแอปลงทะเบียนให้อีกครั้ง
- `endpoint` unique → เครื่องเดียวกันเปลี่ยนบัญชี = ย้ายแถวไปบัญชีใหม่ (upsert) ไม่ใช่ส่งให้ทั้งสองบัญชี
- **สิทธิ์ที่เซิร์ฟเวอร์ (กฎ 6):** ทุก API ใช้ actor จาก session · ผู้ใช้ลบ/ดูได้เฉพาะแถวของตัวเอง · ไม่รับ `userId` จาก client
- **SSRF:** เซิร์ฟเวอร์จะ POST ไปที่ URL ที่ client ส่งมา → ต้องตรวจ: `https:` เท่านั้น · โฮสต์อยู่ใน allowlist ของ push service (Apple `*.push.apple.com` ยืนยันแล้ว [A1] · FCM/Mozilla/WNS ต้องยืนยันด้วยการลงทะเบียนจริงบน preview [ยังไม่ยืนยัน]) · ไม่มี userinfo/พอร์ตแปลก · ไม่ตาม redirect · จำกัดความยาว · Firebase แนะนำกรองด้วยชื่อโฮสต์ ไม่ใช่ IP [จากผลค้นหา ยังไม่เปิดอ่าน][X3] · endpoint ควรถือเป็นค่าทึบ ห้ามพึ่งรูปแบบ path [จากผลค้นหา ยังไม่เปิดอ่าน][X2]
- ตรวจคีย์: `p256dh` decode ได้ 65 ไบต์ขึ้นต้น `0x04` · `auth` 16 ไบต์ [ยืนยัน][R1]
- **ไม่ log** endpoint, p256dh, auth, JWT, private key (กฎ 7) · `last_error` เก็บแค่รหัสสถานะ/`reason` ของ Apple
- **Rate limit:** ใช้ชั้น `takeSlots` เดิม ต่อผู้ใช้สำหรับลงทะเบียน/ยกเลิก/ส่งทดสอบ · เพดานจำนวนเครื่องต่อผู้ใช้ (เสนอ 10 ไล่ตัวเก่าสุดออก)
- **Service worker:** ไฟล์ static same-origin ที่ `/sw.js` · **ไม่มี `fetch` handler และไม่ cache** — ไม่ให้ข้อมูลส่วนตัวค้างในเครื่องหลังออกจากระบบ (สอดคล้อง P3 ของรอบนี้ #63) · `notificationclick` เปิดได้เฉพาะ path ภายใน (ขึ้นต้น `/` แต่ไม่ใช่ `//`) · ต้อง `showNotification` ทุกครั้งที่ได้ push แม้ payload เสีย (แสดงข้อความกลาง) ไม่งั้น Safari ถอนสิทธิ์ [ยืนยัน][A1]
- **CSP:** ปัจจุบันมี `worker-src 'self'` อยู่แล้ว → ลงทะเบียน `/sw.js` ได้โดย **ไม่ต้องแก้ CSP** [ยืนยัน กติกา worker-src][M3] · การรับ push ไม่ผ่าน `connect-src` ของหน้าเว็บ (เบราว์เซอร์รับเอง) และการส่งไป push service เกิดฝั่งเซิร์ฟเวอร์ ไม่อยู่ใต้ CSP [อนุมาน][D3] · สคริปต์ service worker มี CSP ของตัวเองจาก response header ของไฟล์ (ของเราได้ CSP ทั้งเว็บผ่าน `/:path*`) [ยังไม่ยืนยันจาก MDN หน้านี้ — ต้องลองบน preview][M3] · ที่ต้องเพิ่มคือ header `Cache-Control` สำหรับ `/sw.js` (ops) [NX1]
- `Permissions-Policy` ปัจจุบันไม่มีรายการ notifications/push จึงไม่บล็อก [อนุมาน จากไฟล์ `next.config.ts`] — ยืนยันด้วย e2e
- **คีย์ VAPID รั่ว** = คนอื่นส่ง push ปลอมเข้าเครื่องผู้ใช้ได้ (ถ้ามี endpoint ด้วย) → private key อยู่ใน env เท่านั้น · หมุนคีย์ = subscription เดิมใช้ไม่ได้ทั้งหมด (Apple: `VapidPkHashMismatch`) [ยืนยัน][A1] → แอปต้องตรวจว่าคีย์ตรงแล้วลงทะเบียนใหม่เอง

## 6. ต้นทุนและข้อจำกัด

| หัวข้อ | ข้อมูล | ป้าย |
|---|---|---|
| ค่าบริการ push ของ Apple | ไม่ต้องเป็นสมาชิก Apple Developer Program · ไม่พบหน้าราคา | ไม่ต้องสมัคร [ยืนยัน][W1][A1] · ฟรี [อนุมาน] |
| ค่าบริการ push ของ Chrome/Firefox | push service เลือกโดยเบราว์เซอร์ · เอกสารไม่พูดถึงราคา/บัญชี | [ยังไม่ยืนยัน ตัวเลขราคา] · ไม่ต้องมีบัญชี FCM เมื่อใช้ VAPID [อนุมาน][D3][M1] |
| เพดานต่อเดือน | ไม่พบเพดานรายเดือน · มี rate limit ต่อปลายทาง (429 / Apple `TooManyRequests` เมื่อส่งติดๆ กันไปเครื่องเดียว) · Apple: ไม่เกิน 100 คำขอค้างต่อ connection HTTP/1.1 | [ยืนยัน กลไก][A1][D4] · ตัวเลขเพดาน [ยังไม่ยืนยัน] |
| ขนาดข้อความ | ≤ 4096 ไบต์หลังเข้ารหัส (≈ 3993 ไบต์ข้อความจริง) | [ยืนยัน][R1][A1] |
| เก็บไว้ตอนเครื่องออฟไลน์ | Apple ≤ 30 วันตาม `TTL` · จำนวนที่เก็บมีจำกัด | [ยืนยัน][A1] |
| Vercel | Hobby ฟรี: Function Invocations 1,000,000/เดือน · Active CPU 4 ชม. · เวลา function สูงสุด 300 วินาที · เวลารอ I/O ไม่นับ Active CPU · ใช้ schedule 15 นาทีเดิม ไม่เพิ่มรอบ | [ยืนยัน][V1][V2] |
| `after()` | ส่งหลังตอบผู้ใช้ แบบ best-effort ไม่ retry → ตกแล้ว cron 15 นาทีเก็บ (บน Hobby มี jitter ~15 นาที · ADR 0011 §4) | [ยืนยัน][NX2] |
| ความน่าเชื่อถือบน iOS | ไม่มีเอกสารรับประกันอัตราส่งถึง/ความเร็ว · ผู้ใช้ปิดได้ด้วย Focus/ตั้งค่า · ลบไอคอนแอป = subscription ใช้ไม่ได้ (คาดว่าได้ 410) · มีกลไก ITP ลบ service worker ได้ (Declarative Web Push ยังแสดงข้อความได้แม้ service worker ถูกลบ) | Focus [ยืนยัน][W1] · ITP [ยืนยัน กล่าวถึง][W2] · ลบแอป→410 [ยังไม่ยืนยัน] · อัตราส่งถึง [ยังไม่ยืนยัน] |
| Silent push | ไม่อนุญาต — ทุก push ต้องแสดงผล | [ยืนยัน][A1][D3][M1] |

## 7. ไลบรารีฝั่งเซิร์ฟเวอร์

| ทางเลือก | ข้อมูล (จาก npm registry · 2026-12-06) | ความเห็น |
|---|---|---|
| `web-push` **3.6.7** | ออก 2024-01-16 · CommonJS · มี `@types/web-push` 3.6.4 | เสถียร ใช้กันมาก (ทั้งแพ็กเกจ ~15.7 ล้านดาวน์โหลด/สัปดาห์ ช่วง 2026-11-29 ถึง 12-05) · Next ใช้ในตัวอย่าง PWA [NX1] |
| `web-push` **4.0.0** | ออก 2026-11-06 · ESM (`"type": "module"`) · ไม่มี types ในแพ็กเกจ (`types` ว่าง) และ `@types/web-push` ยังเป็น 3.6.x · deps: `jws`, `asn1.js`, `http_ece` 1.2.1, `https-proxy-agent` · Node ≥ 16 · ใบอนุญาต **MPL-2.0** | ใหม่มาก (1 เดือน) · release notes ไม่ระบุ breaking change ชัด [L2] · ต้องเขียน type เองหรือรอ |
| เขียนเองด้วย WebCrypto (RFC 8291 + 8292) | ไม่มี dependency | เสี่ยงเรื่องความถูกต้องของการเข้ารหัส · web.dev แนะนำใช้ไลบรารี [D2] |

ข้อเสนอ: `web-push` (platform เลือกรุ่นตอนลงมือหลังลองทั้งสอง) · cache JWT ต่อ `aud` อย่างน้อย 1 ชม. (เงื่อนไข Apple) [A1] · MPL-2.0 เป็น copyleft ระดับไฟล์ — ใช้เป็น dependency โดยไม่แก้ไฟล์ของมันได้ [อนุมาน — ไม่ใช่คำแนะนำทางกฎหมาย]

## 8. สิ่งที่ยังไม่ยืนยัน (ต้องลองบน preview + มือถือจริงในรอบลงมือ)
1. อัตราส่งถึงและความเร็วจริงบน iPhone (ล็อกจอ, Low Power, Focus) — ไม่มีเอกสาร
2. iPhone ลบไอคอนแอปแล้ว push service ตอบ 410 จริงหรือไม่ และเร็วแค่ไหน
3. Chrome บน iOS (เวอร์ชันปัจจุบัน) Add to Home Screen + push ได้หรือไม่
4. โฮสต์ push service ของ Chrome/Firefox/Edge ที่ใช้ทำ allowlist (ยืนยันจาก endpoint จริง)
5. CSP ที่ใช้กับสคริปต์ `/sw.js` ไม่ทำให้ `showNotification`/`clients.openWindow` ติด
6. `pushsubscriptionchange` บน Safari — ไม่ได้ค้น · แผนสำรองคือแอปตรวจ subscription ทุกครั้งที่เปิด
7. `tag` แทนที่ข้อความเดิมบน iOS 18.4+ (มีรายงานบั๊ก [W4])
8. ค่าปริยายของ "Show Previews" บน iPhone และหน้าจอล็อก Android รุ่นที่ผู้ใช้ใช้
9. Playwright/Chromium บน CI จำลองการรับ push ได้แค่ไหน (คาดว่าทดสอบได้ถึงขั้นลงทะเบียน · การรับจริงต้องทำด้วยมือ)

## แหล่งอ้างอิง (เข้าถึง 2026-12-06)
**Apple / WebKit**
- [W1] WebKit — Web Push for Web Apps on iOS and iPadOS: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- [W2] WebKit — Meet Declarative Web Push: https://webkit.org/blog/16535/meet-declarative-web-push/
- [W3] WebKit — WebKit Features in Safari 18.4: https://webkit.org/?p=16574 · Safari 18.5 (เพิ่มบน macOS): https://webkit.org/?p=16923 — อ้างจากผลค้นหา ไม่ได้เปิดอ่านเต็มหน้า
- [W4] WebKit Bugzilla 319860 (รายงานผู้ใช้ เรื่อง tag กับ Declarative Web Push): https://bugs.webkit.org/show_bug.cgi?id=319860 — ยังไม่ยืนยัน
- [A1] Apple Developer — Sending web push notifications in web apps and browsers: https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers (อ่านผ่าน JSON ของหน้าเดียวกัน)
- [P1] Apple Support — Change notification settings on iPhone (Show Previews): https://support.apple.com/guide/iphone/change-notification-settings-iph7c3d96bab/ios

**Chrome / Android / web.dev**
- [D1] web.dev — Push notifications FAQ: https://web.dev/articles/push-notifications-faq
- [D2] web.dev — The Web Push Protocol: https://web.dev/articles/push-notifications-web-push-protocol
- [D3] web.dev — Push notifications overview: https://web.dev/articles/push-notifications-overview · How push works: https://web.dev/articles/push-notifications-how-push-works
- [D4] web.dev — Common issues and reporting bugs (รหัสสถานะ): https://web.dev/articles/push-notifications-common-issues-and-reporting-bugs
- [C1] Chrome for Developers — Lighter notification prompts on Android (2026-07-22): https://developer.chrome.com/blog/notification-prompts-android
- [C2] Google — Chrome automatic notification permission (2025-10-10): https://blog.google/chromium/automatic-notification-permission/
- [P2] Android Help — Control notifications on lock screen: https://support.google.com/android/answer/9079661

**MDN / มาตรฐาน**
- [M1] MDN — PushManager.subscribe(): https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe
- [M2] MDN — ServiceWorkerContainer.register(): https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register
- [M3] MDN — CSP worker-src: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/worker-src
- [N2] caniuse — Push API: https://caniuse.com/push-api
- [R1] RFC 8291 Message Encryption for Web Push: https://www.rfc-editor.org/rfc/rfc8291.html

**Next.js / Vercel**
- [NX1] Next.js — Progressive Web Apps guide (lastUpdated 2026-11-23): https://nextjs.org/docs/app/guides/progressive-web-apps
- [NX2] Next.js — `after` (lastUpdated 2026-12-01): https://nextjs.org/docs/app/api-reference/functions/after
- [V1] Vercel — Hobby plan (last_updated 2026-11-12): https://vercel.com/docs/plans/hobby
- [V2] Vercel — Functions limits (last_updated 2026-08-24): https://vercel.com/docs/functions/limitations

**ไลบรารี**
- [L1] npm registry — web-push: https://registry.npmjs.org/web-push · @types/web-push: https://registry.npmjs.org/@types/web-push · ดาวน์โหลด: https://api.npmjs.org/downloads/point/last-week/web-push
- [L2] GitHub — web-push-libs/web-push releases: https://github.com/web-push-libs/web-push/releases

**อื่นๆ (ใช้ประกอบเท่านั้น · X1–X3 อ้างจากผลค้นหา ไม่ได้เปิดอ่านเต็มหน้า)**
- [X1] Pushpad — Web Push: what is an endpoint: https://pushpad.xyz/blog/web-push-what-is-an-endpoint/
- [X2] Mozilla autopush HTTP docs (endpoint เป็นค่าทึบ): https://autopush.readthedocs.io/en/latest/http.html
- [X3] Firebase — Configure your network for FCM (กรองด้วยชื่อโฮสต์): https://firebase.google.com/docs/cloud-messaging/network-configuration
- SQLite ALTER TABLE (ADD COLUMN + REFERENCES ต้อง default NULL — ใช้ใน ADR 0018): https://www.sqlite.org/lang_altertable.html
