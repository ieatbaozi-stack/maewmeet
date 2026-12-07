# WEB_PUSH_UI — การ์ด "แจ้งเตือนบนเครื่องนี้" และแถบชวน

> ผู้เขียน: ux · 2026-12-08 · ตาม [WEB_PUSH_CONTRACT](../contracts/WEB_PUSH_CONTRACT.md) §2 · สำหรับ frontend
> กติกา: ใช้ **tokens ใน `src/styles/tokens.css` เท่านั้น** (ห้ามสี/px ใหม่) · ข้อความทุกตัวมาจาก `messages/*.json` ตามคีย์ท้ายเอกสาร · ใช้คลาสเดิม (`settings`, `btn btn-primary|secondary|danger-outline btn-block`, `switch-row` + `switch`, `form-error`, `toast`) ก่อนสร้างคลาสใหม่

## 1. การ์ดใน `/me` (`PushSection`)
วางต่อจากการ์ด LINE (`LineSection`) ใช้โครงเดียวกัน: `<section class="settings" aria-labelledby>` หัวข้อ `pushCard.title` + คำอธิบาย `pushCard.lead` (`--text-sm`, `--ink-muted`) · ระยะระหว่างบล็อก `--space-3`/`--space-4` · ปุ่มเต็มความกว้าง สูง `--tap` (44) · คอลัมน์เดียวที่ 375/390/768 (เนื้อหาไม่เกิน `--content-max`)

### สถานะ (`data-state`) — แสดงทีละสถานะ
| state | แสดง | ปุ่ม |
|---|---|---|
| `unavailable` (ไม่มี env VAPID) | **ไม่แสดงการ์ดเลย** | – |
| `ios-install` (iPhone ยังไม่ติดตั้ง) | กล่อง `pushCard.install.*` รายการเลข 1–4 (`<ol>`) | ไม่มีปุ่มเปิด (กดไม่ได้จนกว่าจะเปิดจากไอคอน) |
| `unsupported` | `pushCard.unsupported.*` ข้อความล้วน | ไม่มี |
| `off` (ยังไม่เปิด) | ป้ายสถานะ `status.off` | `btn-primary` `pushCard.enable` |
| `enabling` | ปุ่ม disabled + `enabling` (`aria-busy`) | – |
| `on` | ป้าย `status.on` + รายการเครื่อง + สวิตช์ซ่อน + `overlap` | `btn-secondary` `test` · `btn-secondary` `disable` |
| `blocked` | ป้าย `status.blocked` + กล่อง `blocked.*` (iOS/Android แยกบรรทัด) | ไม่มีปุ่มเปิด |
| `error` | `form-error` (`role="alert"`) `error.generic|subscribe` ใต้ปุ่ม | ปุ่มเดิมกดซ้ำได้ |
| `test sent` | `toast`/`role="status"` `testSent` | – |

- **ป้ายสถานะ:** ข้อความเสมอ (ไม่ใช้สีอย่างเดียว) + จุดไอคอนเดิม · `on` = `--free`/`--free-ink` · `off` = `--surface-2`/`--ink-muted` · `blocked` และ `unsupported` = `--warn`/`--warn-ink` · ทั้งหมดคอนทราสต์ผ่านใน tokens ที่มีอยู่แล้วทั้งสว่างและมืด (`--radius-sm`)
- **กล่องคำแนะนำ (install/blocked/unsupported):** พื้น `--surface-2` ขอบ `--line` `--border` · padding `--space-4` · `--radius-sm` · หัว `--text-lg` `--weight-semibold` · เนื้อหา `--text-md` `--leading` · ขั้นตอนใช้เลขในวงกลม `--avatar-sm` พื้น `--accent-soft` ตัว `--accent-soft-ink` (ไม่พึ่งสีอย่างเดียว เพราะมีตัวเลข) · บรรทัด iOS/Android ใช้ `--text-sm`
- **ปุ่มทดสอบ:** disabled ขณะส่ง (`testing`) · แสดงเฉพาะสถานะ `on`
- **ตัวอักษรไทย:** `--leading` 1.6 ทุกบล็อก · ห้ามตัดคำกลางข้อความ ใช้ `overflow-wrap: anywhere` เฉพาะแถวที่มีชื่อ

### รายการเครื่อง (`devices.*`)
`<ul>` แถวละหนึ่งเครื่อง สูงอย่างน้อย `--tap` · ซ้าย: ชื่อ ("เครื่องนี้" ตัวหนา `--weight-medium` + ป้ายเล็กพื้น `--accent-soft`/`--accent-soft-ink`, "เครื่องอื่น" ธรรมดา) + บรรทัดรอง `devices.added` (`--text-xs`/`--ink-muted`) · ขวา: ปุ่มข้อความ `devices.remove` (`btn-secondary` ขนาดเล็ก เป้าแตะ `--tap`) มี `aria-label` = `devices.removeAria` · ลบแล้วโชว์ `devices.removed` · ไม่ต้องยืนยันซ้ำ (ลบแล้วเปิดใหม่ได้ ไม่ใช่การลบถาวรของข้อมูล) · เครื่องเดียว = ไม่ต้องมีหัวข้อ `devices.title` ใช้หัวข้อเมื่อมี ≥ 2 เครื่อง · ไม่มีเครื่อง (`empty`) ใช้เมื่อสถานะ off ที่บัญชีมีเครื่องอื่นเท่านั้น

### สวิตช์ "ซ่อนรายละเอียดบนหน้าจอล็อก"
ใช้ `switch-row` + `switch` (`role="switch"`, `aria-checked`) ตัวหนา `preview.title` + บรรทัดรอง `preview.hint` · แสดงเมื่อสถานะ `on` เท่านั้น · บันทึกทันทีเมื่อสลับ (optimistic แล้วย้อนกลับพร้อม `error.generic` ถ้าล้ม) · ค่าปริยาย = ปิด (โชว์รายละเอียดเหมือนกระดิ่ง · D2)

### ข้อความ "ซ้ำ" (D3)
`overlap` เป็นบรรทัด `--text-sm` `--ink-muted` ใต้สวิตช์ ในสถานะ `on` เท่านั้น · `signOutNote` บรรทัดเล็กท้ายการ์ด

## 2. แถบชวน (`PushPrompt`) — D4
- **เงื่อนไขแสดง:** หน้าหลักเท่านั้น · เปิดจากไอคอนหน้าจอโฮม (display-mode standalone) · รองรับ push แล้ว · ยังไม่เปิด · ผู้ใช้ยังไม่เคยกดปิด · ไม่แสดงเมื่อสถานะ blocked/unsupported/ไม่มี env
- **โครง:** `role="region"` `aria-label=pushPrompt.aria` · วางใต้หัวหน้า เหนือเนื้อหา ไม่ลอย ไม่บังแถบนำทางล่าง (ไม่ใช้ `--z-fab`/`--z-nav`) · พื้น `--accent-soft` ตัวอักษร `--accent-soft-ink` · `--radius-lg` · padding `--space-4` · margin ข้าง `--gutter`
- **เนื้อหา:** ข้อความ `pushPrompt.text` (`--text-md`) · ปุ่มหลัก `btn-primary` `pushPrompt.enable` (สูง `--tap`) · ปุ่มรอง `btn-secondary` `pushPrompt.dismiss` (`aria-label` = `dismissAria`) · 375/390: ปุ่มซ้อนเต็มกว้าง (หลักบน รองล่าง ห่าง `--space-2`) · 768: ข้อความซ้าย ปุ่มเรียงแถวขวา
- **พฤติกรรม:** กด "เปิดแจ้งเตือน" = ขอสิทธิ์ใน handler เดียวกับปุ่มในการ์ด · กด "ไม่ต้อง" = บันทึกถาวรบนเครื่อง ไม่ถามอีก · การเปิดทีหลังทำได้จากการ์ดใน `/me` เสมอ · ไม่มีอนิเมชันเข้า (โหมด reduced motion อยู่แล้ว)

## 3. ธีมและเครื่องมือช่วย
- สว่าง/มืดใช้ tokens คู่เดิม ไม่ต้องมีค่ามืดแยก · ห้ามสี/px/เงาใหม่ (`check-style-literals.sh` ต้องผ่าน)
- วงโฟกัส `--focus` `--focus-ring` ทุกปุ่ม/สวิตช์ · ลำดับ Tab = ปุ่มเปิด/ปิด → ทดสอบ → รายการเครื่อง → สวิตช์
- ผลลัพธ์ที่เปลี่ยน (เปิดสำเร็จ, ส่งทดสอบ, ลบเครื่อง) ประกาศด้วย `role="status"`; ข้อผิดพลาดด้วย `role="alert"`
- ไอคอนใช้ชุดเดิม (`Icon`) ขนาด `--icon`; ถ้าต้องการรูปแมวในสถานะว่าง ใช้ชุดแมวที่มี ขนาดไม่เกิน `--cat-md`

## 4. ข้อความแจ้งเตือนบนเครื่อง
ไม่มี UI ของเรา (ระบบปฏิบัติการวาดเอง) · ชื่อ=`push.<kind>.title` (สั้น ≤ ~30 ตัวอักษร) เนื้อ=`push.<kind>.body` · แบบซ่อน=`push.hidden.*` · payload เสีย=`push.fallback.*` · ปุ่มทดสอบ=`push.test.*` · ชื่อแอปในชื่อแจ้งเตือนของโหมดซ่อน/กลาง: TH "แมวเจอกัน", EN "maewmeet"

## 5. คีย์ที่ frontend ใช้
`pushCard.*` · `pushPrompt.*` · `privacy.push.*` (ต้องเพิ่มส่วน `{ key: "push", items: ["collect","service","lock","removal"] }` ใน `SECTIONS` ของ `src/app/privacy/page.tsx` — ไฟล์ของ frontend)
