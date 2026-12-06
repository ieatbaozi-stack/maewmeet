# NEXT_PERF_BACKLOG — งานถัดไป: ลื่นขึ้น เร็วขึ้น (หน้าชี้ทาง)

> รายละเอียดทั้งหมด **ย้ายไปเป็น GitHub Issue แล้ว (2026-12-06)** · ใบหลักและรายการย่อยดูที่ issue ด้านล่าง · ถ้า issue ขัดกับไฟล์นี้ **ยึด issue**

| Issue | หัวข้อ | หมายเหตุ |
|---|---|---|
| [#67](https://github.com/ieatbaozi-stack/maewmeet/issues/67) | รอบ Perf/UX: ลื่นขึ้น เร็วขึ้น (ใบหลัก) | ภาพรวมรอบงาน |
| [#61](https://github.com/ieatbaozi-stack/maewmeet/issues/61) | UI ลื่นขึ้น: fade สลับหน้า · กดรัวไม่กระตุก · sheet/dialog (F-1..F-3) | ระดับ A |
| [#62](https://github.com/ieatbaozi-stack/maewmeet/issues/62) | หลังบ้านเร็วขึ้น: `db.batch` + Promise.all/Suspense (B-1, B-2) | ระดับ B ต้องผ่าน security |
| [#63](https://github.com/ieatbaozi-stack/maewmeet/issues/63) | ออกจากระบบล้าง client cache ทั้งหมด (B-3) | |
| [#64](https://github.com/ieatbaozi-stack/maewmeet/issues/64) | เทสต์ไม่นิ่ง: `tests/e2e/r6e-loading.spec.ts:155` | |
| [#65](https://github.com/ieatbaozi-stack/maewmeet/issues/65) | ลดนาที CI: ไม่รัน e2e ซ้ำตอน push main | |
| [#66](https://github.com/ieatbaozi-stack/maewmeet/issues/66) | รอ boss ตัดสิน: D-1 / D-2 / D-3 | ค่าเริ่มต้นคือ **ไม่ทำ** |

## กติกาสำคัญ (ย่อ)
- **repo เป็น Public แล้ว** (2026-12-06) · **Dependabot:** security updates อัตโนมัติ + auto-merge patch/minor ตามที่ boss ตัดสิน 2026-12-06 (alert ยังเปิด · `automated-security-fixes` เปิดคืนหลัง boss merge PR ของ branch `fix/deps-ws-minimatch`) · alert ที่ค้างให้แก้ตอนต้นรอบ (Issue #67)
- **ต้องมี contract** ใน `docs/contracts/` ก่อนเขียนโค้ด (กฎเหล็กข้อ 1)
- **วัด baseline ก่อน-หลัง** ทุกครั้งที่อ้างว่าเร็วขึ้น · ห้ามแต่งตัวเลข
