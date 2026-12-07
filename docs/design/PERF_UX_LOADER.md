# PERF_UX_LOADER — แมวโหลด (Perf/UX L1)

> เจ้าของ: ux · 2026-12-06 · contract: [PERF_UX_CONTRACT.md](../contracts/PERF_UX_CONTRACT.md) §1 · ผู้ใช้สเปกนี้: frontend (L2–L4)
> ตัวอย่างดูได้: `docs/design/samples/loader.html` (`?theme=dark` · `?lang=en` · `?delay=0`) · ภาพ `docs/design/screenshots/perf-loader-{375,390,768}-{light,dark}.png`

## 1. นโยบาย (แทนของเดิมทั้งหมด)
- **ไม่มี** skeleton/กล่องสี่เหลี่ยม · **ไม่มี** ข้อความ "กำลังโหลด…" ที่มองเห็น · **ไม่มี** เส้น progress ด้านบน
- สถานะโหลด = **แมวขยับดุ๊กดิ๊กกลางพื้นที่ที่รอ** · ข้อความมีเฉพาะสำหรับ screen reader
- **ไม่เปลี่ยน:** วงหมุนในปุ่ม (`BusyButton`/`Spinner`) — เป็น feedback ของปุ่ม ไม่ใช่หน้าโหลด
- ทำด้วย SVG + CSS keyframes เท่านั้น (ไม่มี GIF/วิดีโอ/ไลบรารี · ผ่าน CSP เดิม · ไม่เพิ่มไฟล์รูป) · animate เฉพาะ `transform`/`opacity` (ไม่ทำ layout/ไม่ทำให้เกิด layout shift)

## 2. ท่าและจังหวะ
ใช้แมวท่า `sit` ของแบรนด์ (`<Cat pose="sit" />` ไม่ส่ง `title` เพื่อให้เป็น `aria-hidden`) ไม่วาดแมวใหม่ — เลือก "ดุ๊กดิ๊ก" แบบเบาตา 3 ส่วนที่ขยับพร้อมกัน แอมพลิจูดน้อย:

| ส่วน | selector (ภายใน `.mm-loader .mm-cat`) | การเคลื่อนไหว (loop 1000 ms · ease-in-out) |
|---|---|---|
| หัว | `> g` | ยกขึ้น 2.5 หน่วย **2 ครั้งต่อรอบ** (25%/75%) พร้อมเอียง −4° → 0° → +4° → 0° → −4° หมุนรอบคาง (60,64) |
| ตัว | `> path:nth-of-type(2)` | ยกครึ่งหนึ่งของหัว (1.25) ที่จังหวะเดียวกัน — คอไม่ขาด |
| หาง | `> path:nth-of-type(1)` | แกว่ง ±10° รอบโคนหาง (82,100) ช้ากว่าหัว 1/4 รอบ (`animation-delay: -250ms`) |
| ขา | path ที่ 3–4 | นิ่ง |

เหตุผล: ยกหัวสองครั้งต่อรอบให้ความรู้สึก "ดุ๊กดิ๊ก" · แอมพลิจูดเล็กไม่รบกวนตา · ไม่หมุนเต็มตัว/ไม่เด้งแรง (UI_DIRECTION §2 ห้ามเด้ง/สั่น) · selector ผูกกับโครงท่า `sit` (ถ้าเปลี่ยนไฟล์แมวต้องเช็กโครงนี้ — ดูข้อ 7)

## 3. ขนาด
| ชื่อ | ใช้เมื่อ | ขนาดแมว | กรอบ |
|---|---|---|---|
| `page` | ทั้งหน้า (`loading.tsx` ×2) | `size="md"` = 96 (`--cat-md`) | `min-height: 60dvh` จัดกลาง |
| `field` | แทนช่องกรอก/ลิงก์ 1 ช่อง (ShareSheet "creating") | `size="sm"` = 48 | `min-height: --tap-lg` (56) · ไม่มี padding → สูงเท่าช่อง `.input` จึงไม่ขยับตอนลิงก์มา |
| `inline` | โหลดเฉพาะส่วน (L4: cal/home/notif/free/routine/ics ฯลฯ) | `size="sm"` = 48 (`--cat-sm`) | `padding-block: --space-6` จัดกลางพื้นที่ |

`page` + `fill` (เฉพาะ `loading.tsx` ที่ไม่มี TopBar): `min-height` = จอ − แถบแท็บล่าง − safe-area − `--space-6` → แมวอยู่กลางจริง ไม่ทำให้เกิดแถบเลื่อน · กฎอยู่ที่ `brand.css` แล้ว (`.mm-loader.mm-loader-fill[data-size="page"]`) — frontend ลบ override `.mm-loader-fill` ท้าย `globals.css` ได้

ไม่ใช้ `lg` (144 ใหญ่เกินสำหรับสถานะชั่วคราว) · เล็กกว่า 48 ไม่ใช้ (ตามกติกาแมวเต็มตัว)

## 4. สี (tokens ทั้งสองธีม)
ไม่มีสีใหม่ — ใช้ชุด `--cat-line` (= `--ink`) / `--cat-coat` (= `--surface`) / `--cat-fill*` เดิม จึงตามธีมสว่าง/มืดเอง · เส้นแมว `--ink` บน `--bg`/`--surface` คอนทราสต์ 12:1 ขึ้นไป (ตัวแมวเป็นกราฟิก ต้อง ≥ 3:1) — `node docs/design/tools/contrast.mjs` ไม่ผ่าน 0 จาก 338 คู่ (รันหลังเพิ่ม token แล้ว)

## 5. Timing (เสนอค่า + เหตุผล)
| token | ค่า | เหตุผล |
|---|---|---|
| `--loader-loop` | 1000 ms | กลางกรอบ 0.8–1.2 s · จังหวะคนเดิน/หายใจ นุ่มตา |
| `--loader-delay` | **200 ms** | หน้าที่เสร็จเร็วกว่า ~200 ms คนรู้สึกว่า "ทันที" · ไม่โผล่เลย = ไม่กะพริบ · ค่า 150 ms เดิม (`--loading-delay`) ยังเห็นแวบบนเน็ตเร็ว |
| `--loader-hold` | **200 ms** | โผล่แล้วค้างอย่างน้อยเท่านี้ กันแมวแวบ · delay 200 + hold 200 = **ขั้นต่ำ 400 ms จากเริ่มโหลด** เท่าเดิม (เดิม 300 ms ทำให้หน้าที่โหลด ~300 ms เห็นเนื้อหาช้ากว่าเดิม ~100 ms ตามที่ test วัดได้) |

ตัวเลขสุดท้ายให้ frontend+ux ตัดสินจากการลองจริง (contract L3) แล้วจดเหตุผลในคอมเมนต์ · ปรับที่ `src/styles/tokens.css` ที่เดียว

**ใครทำส่วนไหน (สำคัญ):**
- **delay 200 ms = CSS ล้วน** (`.mm-loader` เริ่ม `opacity:0` แล้วเฟดเข้า `--dur` หลังหน่วง) → ใช้ได้ใน `loading.tsx` (Server Component) โดยไม่ต้องมี JS · ทดลองแล้ว: opacity = 0 ที่ 60 ms, = 1 ที่ ~510 ms
- **hold 200 ms ต้องใช้ JS** (CSS รู้ไม่ได้ว่าเนื้อหามาเมื่อไร) → ทำได้เฉพาะจุดที่ client ควบคุมการ unmount เอง (L4 เช่นหน่วงการเอาแมวออกด้วย timer เท่า `--loader-hold` หลังโผล่) · **`loading.tsx` ของ Next เอาแมวออกทันทีที่หน้าพร้อม ค้างเองไม่ได้** — ถ้าเนื้อหามาระหว่างแมวกำลังเฟดเข้า (200–380 ms) แมวจะหายตอนยังโปร่งบางส่วน ซึ่งเป็นเฟดเบาๆ ไม่ใช่แวบเต็ม · ถ้า qa เห็นว่ายังแวบ ให้ขยับ `--loader-delay` ขึ้น (เช่น 250) ก่อนคิดทำ hold ฝั่ง client สำหรับ route

## 6. Markup ที่ frontend ใช้ได้ทันที
```tsx
// ตัวห่อ (client หรือ server ก็ได้) — ข้อความ SR จาก messages `states.loaderLabel` (หรือข้อความเฉพาะจุดเดิม เช่น `calendar.loading`)
<div className="mm-loader" data-size="page" /* หรือ "inline" */ role="status">
  <Cat pose="sit" size="md" /* inline: "sm" */ />
  <span className="sr-only">{t("states.loaderLabel")}</span>
</div>
```
- `Cat` ต้อง **ไม่ส่ง `title`** (ต้อง `aria-hidden` และต้องไม่มี `<title>` เป็นลูก — selector ใช้ `path:nth-of-type`) · `sr-only` มีอยู่แล้วใน `globals.css`
- `role="status"` เป็น live region: ใส่ไว้ตั้งแต่ตอน mount ข้อความ SR จึงถูกอ่านหนึ่งครั้ง · ห้ามมี `aria-busy` ซ้ำซ้อนที่ตัวห่อเดียวกัน
- CSS อยู่ใน `src/components/brand/brand.css` (โหลดพร้อม `Cat` อยู่แล้ว) · tokens `--loader-*` อยู่ใน `src/styles/tokens.css` · ไม่ต้องเขียน CSS เพิ่ม
- คีย์ข้อความใหม่: `states.loaderLabel` — TH "กำลังโหลด รอสักครู่นะ" · EN "Loading, just a moment" (อ่านออกเสียงเป็นธรรมชาติทั้งสองภาษา · ข้อความไม่แสดงบนจอ) · จุดที่มีข้อความเฉพาะอยู่แล้ว (เช่น "กำลังโหลดปฏิทินกลุ่ม…") ใช้ข้อความนั้นเป็น SR ต่อได้ ไม่ต้องลบคีย์

## 7. สถานะ (ครบ 4 สถานะ)
| สถานะ | แสดงอย่างไร |
|---|---|
| โหลดเร็ว (< 200 ms) | ไม่เห็นแมว เนื้อหาขึ้นพร้อม fade ของ F1 |
| โหลดนาน | แมวเฟดเข้าหลัง 200 ms ดุ๊กดิ๊กกลางพื้นที่ |
| reduced-motion | แมวนิ่ง (ท่า sit เดิม) ยังหน่วง 200 ms แล้วโผล่ทันที (`--dur` = 0) · ไม่มีแอนิเมชันใดๆ (ทดลองแล้ว: `animation-name: none` ทั้ง 3 ส่วน) |
| ผิดพลาด/ว่าง | ไม่ใช่หน้าที่ของตัวโหลด — ใช้แมวท่า `lost`/`sit` ตามหน้าว่าง/ผิดพลาดเดิม |

ถ้าเปลี่ยนโครง SVG ท่า `sit` (`public/brand/cats/cat-sit.svg` → `brand-svg.generated.ts`) ต้องเช็ก selector ในข้อ 2 ด้วย · tokens เดิม `--skeleton`, `--progress-fill/-track/-h`, `--loading-delay` **ลบแล้ว** (2026-12-06 หลัง frontend ยืนยันเลิกใช้) · เอกสาร R6E_POLISH.md เป็นประวัติ ไม่ใช่สเปกปัจจุบัน

## 8. ตรวจแล้ว (2026-12-06)
- Chromium (Playwright): ภาพ 375/390/768 × สว่าง/มืด · transform ของหัว/หาง/ตัวเปลี่ยนตามเวลาจริง · reduced-motion = ไม่มีแอนิเมชัน · opacity 0 → 1 ตาม delay
- ยังไม่ได้ตรวจบน Safari/iOS จริง (ต้องให้ qa/boss ลอง): `transform-box: view-box` บน SVG child ของ Safari รองรับ แต่ควรดูว่าหัวหมุนรอบคางถูกจุด

## 9. ข้อสรุปจากการเก็บกวาด (2026-12-06)
1. **แมวกลางจอ (`page`+`fill`)** — แก้ที่ต้นทาง `brand.css` แล้ว (ดู §3) · หน้าที่มี TopBar (HomeView `size="page"` ไม่ fill) ยังใช้ `60dvh` เดิม เพราะพื้นที่เหลือไม่ใช่ทั้งจอ
2. **ShareSheet "creating"** — แมว `inline` สูง 112 px เทียบช่องลิงก์ 56 px (shift ~56 px) **ไม่ผ่าน** → ใช้ `size="field"` (สูง 56 เท่าช่อง · ขนาดแมวเท่าเดิม 48) · frontend เพิ่มค่า `"field"` ใน `LoaderProps.size` (แมว `sm` เหมือน inline) แล้วเปลี่ยน ShareSheet · ข้อความ SR ใช้ `share.sheet.creating` เดิม
3. **ปุ่ม "โหลดเพิ่ม" (AppointmentList)** — คง "กำลังโหลด…" ในปุ่มไว้ ถือเป็น feedback ของปุ่ม (§1 "ไม่เปลี่ยน") ไม่ใช่หน้าโหลด · ไม่ใส่แมว
