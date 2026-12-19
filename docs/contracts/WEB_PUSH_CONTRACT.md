# WEB_PUSH_CONTRACT.md — แจ้งเตือนของกระดิ่งเด้งบนมือถือ (Web Push)

> ผู้เขียน: main (Claude Code) · 2026-12-07 · สถานะ: **boss เห็นชอบแล้ว** (2026-12-08 "เห็นชอบ เริ่มเลย" · D2 ค่าปริยาย = โชว์เหมือนกระดิ่ง)
> ที่มา: boss 2026-12-07 "ทำเลยครับ" ต่อข้อเสนอ D1–D7 ใน [ADR 0018](../adr/0018-web-push.md) §11 (ตามตารางใน PR #71)
> branch: `feat/web-push` · **1 PR · มี migration `0008` · มี env ใหม่ 3 ค่า · มี dependency ใหม่ `web-push`**
> ระดับงาน: **ระดับ B** (api + schema + ข้อมูลคน + session) → บังคับ `qa` + `security` · เลขรุ่นที่เสนอ: **v1.4.0** (MINOR — ฟีเจอร์ใหม่)
> แบบละเอียดทั้งหมดอยู่ใน [ADR 0018](../adr/0018-web-push.md) (§1–§10 + Test requirements) — contract นี้กำหนดว่าใครทำอะไรและเกณฑ์ผ่าน

---

## 0. สิ่งที่ boss ได้
- เปิด "แจ้งเตือนบนเครื่องนี้" ครั้งเดียว → แจ้งเตือนทุกอย่างที่เข้ากระดิ่ง เด้งบนมือถือแม้ปิดจอ · แตะแล้วเปิดหน้าที่ถูกต้อง
- iPhone (iOS 16.4+) ต้อง "เพิ่มไปยังหน้าจอโฮม" ก่อน แอปมีคำแนะนำทีละขั้น · Android Chrome ใช้ได้ทันที
- LINE OA เดิมไม่เปลี่ยน · ผู้ใช้เลือกเปิด/ปิดแต่ละช่องทางเอง

## 1. การตัดสิน D1–D7 (ใช้ตามข้อเสนอ)
| # | ตัดสิน |
|---|---|
| D1 | **ทำ** |
| D2 | **ผู้ใช้เลือกเองใน `/me`** · ค่าปริยาย = โชว์เหมือนกระดิ่ง · มีสวิตช์ "ซ่อนรายละเอียดบนหน้าจอล็อก" (คอลัมน์ `user.push_preview`) · *security เคยแนะนำให้ค่าปริยายเป็น "ซ่อน" — boss เปลี่ยนได้ก่อนเห็นชอบ* |
| D3 | **ผู้ใช้เปิด/ปิด push กับ LINE แยกกัน** · ไม่ข้าม LINE อัตโนมัติ · UI บอกว่าเปิดทั้งคู่อาจได้ซ้ำ |
| D4 | **การ์ดใน `/me` + แถบชวนครั้งเดียวในหน้าหลัก** (เฉพาะเปิดจากไอคอนหน้าจอโฮมและยังไม่เปิดแจ้งเตือน · ปิดได้ ไม่ถามซ้ำ) |
| D5 | **ทุกชนิดของกระดิ่ง** |
| D6 | **ยังไม่ทำตัวเลขบนไอคอนแอป** |
| D7 | **boss ลองบน iPhone/Android จริงบน preview ก่อน merge** |

## 2. งานตามบทบาท
- **architect** — ย้าย ADR ร่างเป็น `docs/adr/0018-web-push.md` สถานะ Accepted พร้อมผลตัดสิน D1–D7 · ลบไฟล์ร่างใน `docs/research/` (หรือเหลือ stub ชี้ไป) · ให้ `tests/ops/docs-sync.test.ts` ผ่าน
- **platform** — migration `0008` (`push_subscription`, `notification_outbox.push_subscription_id`, `user.push_preview`) ตาม ADR §4 · repos · ช่องทาง `web_push` ใน `NotificationChannel` · เขียน outbox ใน `notify()` · `dispatchWebPush` (`after()` + cron `/api/cron/reminders` เก็บตก) ตามตาราง §5 · API 4 ตัว §3 (ลง manifest) + API ตั้งค่า D2/D3 · ตรวจ endpoint/คีย์กัน SSRF §7 · rate limit · cron ลบ subscription ตาย/outbox เก่า · dependency `web-push` ใน `package.json`/lock (platform เป็นผู้แก้ในรอบนี้) · เทสต์ ADR ข้อ 1–7
- **frontend** — `public/sw.js` (frontend เป็นเจ้าของไฟล์นี้ · `push` แสดงเสมอ · `notificationclick` รับเฉพาะ path ภายใน · ไม่มี `fetch`/cache) · ตัวลงทะเบียน + upsert ทุกครั้งที่เปิดแอป · การ์ดใน `/me` (เปิด/ปิด/ส่งทดสอบ/รายการเครื่อง/สวิตช์ซ่อนรายละเอียด/สวิตช์ LINE) · แถบชวน D4 · unsubscribe ก่อน logout · เทสต์ e2e ADR ข้อ 9
- **ux** — ถ้อยคำ TH/EN ใน `messages/*.json`: การ์ด, คำแนะนำติดตั้ง iPhone, แถบชวน, ข้อความแจ้งเตือน `push.<kind>.title|body` ทุกชนิด + แบบซ่อน · `/privacy` เพิ่มย่อหน้าตาม research §4 · ดีไซน์การ์ด/แถบชวน (tokens เท่านั้น)
- **ops** — header `Cache-Control` ของ `/sw.js` ใน `next.config.ts` · **CSP ห้ามเปลี่ยน** · env validation (ครบ 3 = เปิด · ไม่มีเลย = ปิด · ไม่ครบ = บูตล้ม) · `.env.example` (ไม่มีค่าจริง) · `docs/OPERATIONS.md` วิธีสร้าง/หมุนคีย์ · CHANGELOG [Unreleased] · เทสต์ ADR ข้อ 8
- **test** — เติมเมทริกซ์สิทธิ์ (ADR ข้อ 5) และ e2e ข้ามบทบาทที่ผู้ทำไม่ได้ครอบ
- **secretary** — PROGRESS/HANDOFF/README ตาม DOCS_SYNC
- **qa** + **security** — ตรวจอิสระทั้ง branch · qa รัน **ทุกขั้นของ CI** รวม `check-style-literals.sh` · security รายงานที่ `docs/reports/security-web-push.md`

## 3. สิ่งที่ boss ต้องทำ (agent ทำแทนไม่ได้ เพราะเป็นความลับ)
1. สร้างคีย์ VAPID 2 คู่ (Preview กับ Production แยกกัน) ด้วย `npx web-push generate-vapid-keys` (main ส่งคำสั่งให้ตอนถึงขั้นนี้)
2. ใส่ใน Vercel → Settings → Environment Variables: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (เสนอ `https://maewmeet.vercel.app` — ไม่ใช้อีเมลส่วนตัว)
3. รัน migration `0008` กับ main บน preview แล้ว prod **ก่อน merge** (คอลัมน์ใหม่ nullable/มี default → รุ่นเก่ายังรันได้)
4. ลองบนมือถือจริงบน preview (D7): ติดตั้ง → เปิดแจ้งเตือน → ล็อกจอ → สร้างนัดจากอีกบัญชี → ต้องเด้ง → แตะแล้วเปิดหน้านัด → logout แล้วต้องไม่เด้ง

## 4. นอกขอบเขต
- ตัวเลขบนไอคอน (D6) · offline cache · บริการ push ภายนอก · เปลี่ยน LINE_KINDS · แก้ CSP
- งานความเร็วเพิ่มเติม (boss 2026-12-07: "ยังไม่ไวขึ้นขนาดนั้น แต่โดยรวมโอเค") — ไม่ทำในรอบนี้

## 5. เกณฑ์ผ่านทั้งรอบ
- เทสต์ ADR 0018 ข้อ 1–9 ครบ · CI ทุก job เขียว (รันในเครื่องก่อน push)
- ไม่มีความลับใน log/DB นอกตารางที่กำหนด · สิทธิ์ตรวจที่เซิร์ฟเวอร์ · ไม่รับ `userId` จาก client
- ไม่มี env = แอปทำงานเหมือน v1.3.0 ทุกอย่าง (การ์ดไม่แสดง ไม่เขียน outbox)
- TH/EN × สว่าง/มืด × 375/390/768 · a11y
- qa + security ผ่าน · ผลทดสอบมือบนเครื่องจริงของ boss (D7) บันทึกใน `docs/reports/`

## 6. ลำดับ
architect (ADR) ∥ ux (ถ้อยคำ) → platform (schema/API/ส่ง) → frontend (sw.js/UI) ∥ ops → test → secretary → qa + security → boss ใส่คีย์ preview + รัน migration preview → boss ลองมือถือ → PR → boss รัน migration prod → boss merge
