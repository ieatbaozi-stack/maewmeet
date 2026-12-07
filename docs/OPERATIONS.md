# OPERATIONS — ตั้งค่า ดูแล และกู้ระบบ maewmeet

> เจ้าของ: OPS (#10) · R0_CONTRACT R0-18 · อ้างอิง ADR 0001 §3/§3.1 (Vercel/Turso/keep-alive), ADR 0002 §7 (pepper), ARCHITECTURE §7 (env) §8 (cron)
> เขียนให้ boss ทำตามบน **Windows** ทีละข้อ · คำสั่งทั้งหมดเป็น **PowerShell** ยกเว้นที่เขียนว่า "ใน WSL"
> ทุกข้อมี ☐ ให้ติ๊ก · ถ้าผลไม่ตรงกับ "ควรเห็น" ให้หยุดแล้วดูส่วน G ก่อนทำต่อ

## ลำดับที่ต้องทำครั้งแรก
| ส่วน | ทำอะไร | เวลาโดยประมาณ |
|---|---|---|
| [A](#a-เตรียมเครื่องและบัญชี) | เตรียมเครื่อง/บัญชี | 15 นาที |
| [B](#b-turso--สร้างฐานข้อมูล--รัน-migration-ครั้งแรก) | สร้างฐาน Turso 2 ตัว + รัน migration | 15 นาที |
| [C](#c-สร้างความลับ-pepper-app_secret-cron_secret) | สร้างความลับ (pepper ฯลฯ) + เก็บสำรอง | 15 นาที |
| [D](#d-vercel--import-repo-ตั้ง-node-24-ใส่-env-deploy) | Vercel: import repo, ใส่ env, deploy | 20 นาที |
| [E](#e-github--secrets-ของ-keepalive--แจ้งเตือนทางอีเมล) | GitHub Secrets + เปิดแจ้งเตือนอีเมล | 5 นาที |
| [F](#f-ตรวจหลัง-deploy-ทำทุกครั้งที่-deploy-production) | ตรวจหลัง deploy | 5 นาที |
| [G](#g-runbook--เมื่อมีอะไรผิดปกติ) | Runbook เมื่อมีปัญหา (อ่านเมื่อต้องใช้) | — |
| [H](#h-super-admin-คนแรก--ซ้อมกู้-pepper-ตั้งแต่-r1) | ตั้ง super admin คนแรก + ซ้อมกู้ pepper (หลัง deploy R1) | 20 นาที |

## กติกาความลับ (อ่านก่อนเริ่ม)
- ความลับมี 4 ชนิด: `TURSO_AUTH_TOKEN`, `PIN_PEPPER_V1`, `APP_SECRET`, `CRON_SECRET` — **ห้าม**ส่งในแชทใด ๆ (LINE, Discord, รวมถึงแชทกับ AI agent ของทีมเรา), อีเมล, issue/PR, ภาพหน้าจอ, ไฟล์ในโฟลเดอร์ repo
- ที่เก็บที่ใช้ได้: **ตัวจัดการรหัสผ่าน** (1Password / Bitwarden ฯลฯ) และใส่ลง Vercel / GitHub Secrets โดยตรงเท่านั้น (pepper ต้องมีสำเนาออฟไลน์เพิ่มตามส่วน C)
- ตอนวางความลับใน PowerShell ใช้ `Read-Host -AsSecureString` ตามตัวอย่างในเอกสารนี้ — ค่าไม่ขึ้นจอและไม่ถูกบันทึกในประวัติคำสั่ง
- Windows: แนะนำปิด **Settings → System → Clipboard → Clipboard history** (หรืออย่างน้อยปิด "Sync across devices") เพราะเราจะคัดลอกความลับผ่านคลิปบอร์ด

---

## A. เตรียมเครื่องและบัญชี
☐ **A1** ติดตั้ง **Node.js 24** (ปุ่ม LTS ที่ <https://nodejs.org> ต้องเป็นเลข 24.x) แล้วเปิด PowerShell ใหม่:
```powershell
node -v
```
ควรเห็น `v24.` ตามด้วยเลขใด ๆ (ต้อง ≥ 24.7 — แอปใช้ `crypto.argon2`)

☐ **A2** ติดตั้ง Git for Windows (<https://git-scm.com>) แล้ว clone repo:
```powershell
cd $HOME
git clone https://github.com/ieatbaozi-stack/maewmeet.git
cd maewmeet
npm ci
```
ควรเห็นบรรทัดท้ายประมาณ `added ... packages` และไม่มี `ERR!`

☐ **A3** บัญชีที่ต้องมี: GitHub (เจ้าของ repo — ตอนนี้ repo เป็น **public** (ดูส่วน E) · ต้องเป็นบัญชีส่วนตัว ไม่ใช่ Organization เพราะ Vercel Hobby ต่อ repo ของ Organization ไม่ได้), Vercel (สมัครด้วย GitHub), Turso (<https://turso.tech> สมัครด้วย GitHub ได้)

☐ **A4** ตัวจัดการรหัสผ่านพร้อมใช้ และเตรียมที่เก็บออฟไลน์ 1 ที่สำหรับ pepper (กระดาษในที่ปลอดภัย หรือ USB ที่ไม่ซิงก์คลาวด์ — ส่วน C)

☐ **A5** (ใช้เฉพาะตอนกู้ Turso ในส่วน G — ทำไว้ก่อนได้) Turso CLI บน Windows **ต้องใช้ WSL**:
```powershell
wsl --install          # ครั้งแรกเท่านั้น แล้วรีสตาร์ตเครื่อง
wsl                    # เข้า Ubuntu
```
ใน WSL:
```bash
curl -sSfL https://get.tur.so/install.sh | bash
exit
```
เปิด `wsl` ใหม่ แล้ว `turso auth login` (ถ้าเปิดเบราว์เซอร์ไม่ได้ ใช้ `turso auth login --headless`) → `turso db list` ควรเห็นรายชื่อฐาน (ทำหลังส่วน B)

---

## B. Turso — สร้างฐานข้อมูล + รัน migration ครั้งแรก
ใช้ **2 ฐานแยกกัน**: `maewmeet-prod` (ของจริง) และ `maewmeet-preview` (ทดสอบบน preview — ข้อมูลทิ้งได้) ตาม ADR 0002 §7.4

☐ **B1** เข้า <https://app.turso.tech> → **Create Database** → ชื่อ `maewmeet-prod` → เลือก location ที่ใกล้ไทยที่สุดในรายการ → Create
☐ **B2** ทำซ้ำสร้าง `maewmeet-preview`
☐ **B3** เปิดฐาน `maewmeet-prod` → คัดลอก **URL** (ขึ้นต้น `libsql://...turso.io`) เก็บในตัวจัดการรหัสผ่านรายการ `maewmeet TURSO prod` (URL ไม่ใช่ความลับ แต่เก็บคู่กันจะหาเจอง่าย)
☐ **B4** ในหน้าฐานเดียวกัน → **Create Token** (สิทธิ์ read & write, วันหมดอายุ: **Never** — ถ้าตั้งวันหมดอายุ แอปจะล่มเมื่อถึงวันนั้น) → คัดลอกลงรายการเดิมในตัวจัดการรหัสผ่าน (หน้าเว็บแสดง token ครั้งเดียว)
☐ **B5** ทำ B3–B4 กับ `maewmeet-preview` (รายการ `maewmeet TURSO preview`)

☐ **B6** รัน migration ครั้งแรกกับฐาน **prod** — PowerShell ในโฟลเดอร์ `maewmeet` (จาก A2):
```powershell
$env:TURSO_DATABASE_URL = "libsql://maewmeet-prod-xxxx.turso.io"     # แทนด้วย URL จริงจาก B3
$env:TURSO_AUTH_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host -AsSecureString 'วาง TURSO_AUTH_TOKEN ของ prod')).Password
npx drizzle-kit migrate
```
ควรเห็นบรรทัดท้าย `[✓] migrations applied successfully!`
- รันซ้ำได้ปลอดภัย (migration ที่ลงแล้วจะข้าม) — CI รันคำสั่งเดียวกันนี้ 2 รอบบนฐานว่างทุก PR
- ถ้าเห็น `Please provide required params for 'turso' dialect` = token ว่าง → รันบรรทัด `$env:TURSO_AUTH_TOKEN = ...` ใหม่

☐ **B7** ทำ B6 ซ้ำกับฐาน **preview** (เปลี่ยน URL + วาง token ของ preview) แล้วล้างค่าออกจาก PowerShell:
```powershell
Remove-Item Env:TURSO_AUTH_TOKEN, Env:TURSO_DATABASE_URL
```

> **รอบต่อ ๆ ไป**: เมื่อ release ใดมี migration ใหม่ (ไฟล์ใหม่ใน `drizzle/`) Lead จะแจ้งในรายงาน → boss รัน B6 (prod) + B7 (preview) **ก่อน** merge/push เข้า main

> **หมายเหตุ R6C (migration `0002`)**: รอบนี้มีไฟล์ใหม่ `drizzle/0002_*.sql` — ใช้ขั้นตอน B6 (prod) + B7 (preview) ข้างบนตามเดิม ก่อน merge
> - migration นี้เพิ่มคอลัมน์ `group_member.color_slot` / `shape_slot` แบบ nullable เท่านั้น ไม่ลบ/แก้ข้อมูลเดิม และโค้ดรุ่นเดิมไม่อ่านคอลัมน์เหล่านี้ → รัน migrate **ก่อน** deploy ปลอดภัย (รุ่นเก่าที่ยังรันอยู่ไม่พัง)
> - `0002` เป็น SQL ที่เขียนมือ เพราะ drizzle-kit 0.31.11 generate SQL แบบสร้างตารางใหม่แล้ว `INSERT ... SELECT` คอลัมน์ที่ตารางเดิมยังไม่มี (ดูคอมเมนต์ในหัวไฟล์ `drizzle/0002_*.sql`) · ผลเท่ากับ schema ใน `schema.ts`

> **หมายเหตุ R6F (migration `0003`)**: รอบนี้มีไฟล์ใหม่ `drizzle/0003_r6f_busy_series.sql` — boss ต้องรัน migration บน Turso ตามลำดับ **preview ก่อน push/เปิด PR** (Vercel preview ของ PR ใช้ฐาน preview — ถ้าไม่รันก่อน หน้า busy บน preview จะพัง) แล้ว **prod ก่อน merge** (merge แล้ว prod deploy ทันที) โดยใช้คำสั่งเดียวกับ `0002` (B6 prod + B7 preview):
> ```powershell
> $env:TURSO_DATABASE_URL = "libsql://maewmeet-prod-xxxx.turso.io"     # URL จริงจาก B3 (รอบ preview ใช้ URL ของ preview)
> $env:TURSO_AUTH_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host -AsSecureString 'วาง TURSO_AUTH_TOKEN')).Password
> npx drizzle-kit migrate
> ```
> ทำทีละฐานตามลำดับข้างบน (preview → เปิด PR → prod → merge) · ควรเห็น `[✓] migrations applied successfully!` · เสร็จแล้วล้างค่า: `Remove-Item Env:TURSO_AUTH_TOKEN, Env:TURSO_DATABASE_URL`
> - migration นี้ทำ 2 อย่างเท่านั้น: `ALTER TABLE busy_block ADD series_id text` (nullable ไม่ backfill) และสร้าง partial index `busy_user_series_idx` — ไม่ลบ/แก้ข้อมูลเดิม แถวเดิมทุกแถวได้ `series_id = NULL` = รายการเดี่ยว · โค้ดรุ่นเดิมไม่อ่านคอลัมน์นี้ → รัน migrate **ก่อน** deploy ปลอดภัย
> - **ตรวจหลังรัน** (ต่อฐานละครั้ง ด้วย `turso db shell maewmeet-prod "..."` / `maewmeet-preview` หรือหน้า SQL บน app.turso.tech):
>   1. `SELECT name FROM pragma_table_info('busy_block') WHERE name = 'series_id';` → ต้องได้ 1 แถว (`series_id`)
>   2. `SELECT name FROM pragma_index_list('busy_block') WHERE name = 'busy_user_series_idx';` → ต้องได้ 1 แถว
>   3. `SELECT count(*) FROM busy_block WHERE series_id IS NOT NULL;` → ต้องเป็น `0` ทันทีหลังรัน (แถวเดิมไม่ถูกจัดเป็นชุด)
>
>   ถ้าข้อ 1 หรือ 2 ไม่ขึ้น = migration ยังไม่ลง → หยุด อย่า merge แล้วแจ้ง main
> - **Rollback** (ADR 0010 §4): (1) ย้อนแอปอย่างเดียว (Vercel Instant Rollback) **พอ** — รุ่นเดิมทำงานกับฐานที่มีคอลัมน์ใหม่ได้ · ชุดที่สร้างไปแล้วยังเป็น busy ปกติ ลบทีละวันได้ (2) ถอดคอลัมน์จริง **ไม่แนะนำ ทำเมื่อ boss สั่งเท่านั้น**: `DROP INDEX IF EXISTS busy_user_series_idx;` แล้ว `ALTER TABLE busy_block DROP COLUMN series_id;` (ลบ index ก่อน ไม่งั้น DROP COLUMN ล้ม · ต้อง SQLite >= 3.35 ซึ่งยังไม่ได้ยืนยันกับฐานจริง) · แถวบันทึก migration ใน `__drizzle_migrations` ยังไม่ได้ตรวจกับฐานจริง — แจ้ง main ก่อนแตะ · ผล: เสียแค่การจัดกลุ่มเป็นชุด busy ทุกแถวยังอยู่

> **หมายเหตุ R14a (migration `0005`)**: รอบนี้มีไฟล์ใหม่ `drizzle/0005_r14_busy_routine.sql` (ADR 0012) — boss รันตามลำดับเดียวกับ `0003`: **preview ก่อนเปิด PR → prod ก่อน merge** ด้วยคำสั่ง B6/B7 (บล็อก `$env:TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` / `npx drizzle-kit migrate` ข้างบน เปลี่ยน URL/token ตามฐาน) · ควรเห็น `[✓] migrations applied successfully!` แล้วล้างค่า `Remove-Item Env:TURSO_AUTH_TOKEN, Env:TURSO_DATABASE_URL`
> - migration เพิ่มอย่างเดียว: ตาราง `busy_routine` + index `busy_routine_user_idx`, ตาราง `busy_routine_skip` (PK `routine_id, local_date`), คอลัมน์ `busy_block.routine_id` (nullable ไม่ backfill ไม่มี FK เหมือน `series_id`) และ partial index `busy_user_routine_idx` — ไม่ลบ/แก้ข้อมูลเดิม · โค้ดรุ่นเดิมไม่อ่านของใหม่ → รัน migrate **ก่อน** deploy ปลอดภัย
> - **ตรวจหลังรัน** (ต่อฐานละครั้ง ด้วย `turso db shell maewmeet-prod "..."` / `maewmeet-preview`):
>   1. `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('busy_routine', 'busy_routine_skip') ORDER BY name;` → ต้องได้ 2 แถว
>   2. `SELECT name FROM pragma_table_info('busy_block') WHERE name = 'routine_id';` → ต้องได้ 1 แถว
>   3. `SELECT name FROM pragma_index_list('busy_block') WHERE name = 'busy_user_routine_idx';` → ต้องได้ 1 แถว
>   4. `SELECT count(*) FROM busy_routine;` และ `SELECT count(*) FROM busy_block WHERE routine_id IS NOT NULL;` → ต้องเป็น `0` ทั้งคู่ทันทีหลังรัน
>
>   ถ้าข้อ 1–3 ไม่ครบ = migration ยังไม่ลง → หยุด อย่า merge แล้วแจ้ง main
> - **Rollback**: (1) ย้อนแอปอย่างเดียว (Vercel Instant Rollback) **พอ** — รุ่นเดิมไม่รู้จักตาราง/คอลัมน์ใหม่ จึงทำงานได้ · ข้อควรรู้: ถ้ามีคนสร้างแบบประจำไปแล้ว แถว `busy_block` ที่ materialize จากแบบประจำ (`routine_id` ไม่ว่าง) จะถูกนับรวมในเพดาน 300 รายการเดี่ยวของรุ่นเก่า และแบบประจำเองจะแก้/ลบจากรุ่นเก่าไม่ได้ (ลบทีละวันได้เหมือน busy ปกติ) (2) ถอดของใหม่จริง **ไม่แนะนำ ทำเมื่อ boss สั่งเท่านั้น** ตามลำดับ: `DROP INDEX IF EXISTS busy_user_routine_idx;` → `ALTER TABLE busy_block DROP COLUMN routine_id;` → `DROP TABLE busy_routine_skip;` → `DROP INDEX IF EXISTS busy_routine_user_idx;` → `DROP TABLE busy_routine;` (ลบ index ก่อน DROP COLUMN ไม่งั้นล้ม · ต้อง SQLite >= 3.35 ยังไม่ได้ยืนยันกับฐานจริง · แถวใน `__drizzle_migrations` ยังไม่ได้ตรวจกับฐานจริง แจ้ง main ก่อนแตะ) · ผล: เสียแบบประจำทั้งหมด แต่ `busy_block` แถวที่สร้างไปแล้วยังอยู่เป็น busy ปกติ
> - **Rate limit**: ถัง `busy:routine` 20 คำขอ / 10 นาที ต่อผู้ใช้ สำหรับ `POST /api/me/busy-routines` และ `PATCH/DELETE /api/me/busy-routines/:id` และ `POST /api/me/busy-routines/:id/skips` (ข้าม/กู้คืนวัน, R15a) · เกินแล้วได้ 429 · ไม่ต้องตั้ง env
> - **Cron รายวัน** (`/api/cron/daily`) ลบแบบประจำที่ `end_date` เก่ากว่าวันนี้ 93 วันด้วย (รายการ skip ลบตามผ่าน cascade)

> **หมายเหตุ R15a (migration `0006`, ADR 0013)**: รอบนี้มีไฟล์ใหม่ `drizzle/0006_r15_group_icon_drop_place_cache.sql` — boss รันตามลำดับเดียวกับ `0003`/`0005`: **preview ก่อนเปิด PR → prod ก่อน merge** ด้วยคำสั่ง B6/B7 (บล็อก `$env:TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` / `npx drizzle-kit migrate` ข้างบน เปลี่ยน URL/token ตามฐาน) · ควรเห็น `[✓] migrations applied successfully!` แล้วล้างค่า `Remove-Item Env:TURSO_AUTH_TOKEN, Env:TURSO_DATABASE_URL`
> - **migration นี้ลบตาราง (ย้อนไม่ได้)**: `DROP TABLE place_search_cache;` (cache ผลค้นหาสถานที่ที่ R13 เลิกใช้ ไม่ผูกผู้ใช้ ไม่มี FK) และ `ALTER TABLE groups ADD icon text` (nullable ไม่ backfill = ไอคอนเริ่มต้น) · ไม่มีการเขียนข้อมูลเดิม · ไม่ต้อง backup ตารางนี้ (สร้างใหม่ไม่ได้แล้วและไม่มีคุณค่าต่อผู้ใช้) · ถ้าอยากดูจำนวนแถวก่อนลบ: `SELECT count(*) FROM place_search_cache;`
> - **ลำดับกับ deploy (สำคัญ)**: คอลัมน์ `icon` รุ่นเดิมไม่อ่าน และโค้ดใหม่ (R15a) ไม่แตะ `place_search_cache` แต่ v0.12.0 ที่ยัง deploy อยู่จะลบจากตารางนี้ใน cron รายวัน (02:00 เวลาไทย) → **รัน migrate กับ prod และกด merge ในรอบเดียวกัน ทำต่อเนื่องกันทันที (migrate แล้ว merge ทันที) และให้เสร็จก่อน 02:00** · ถ้าพลาด (prod migrate แล้วแต่โค้ดใหม่ยังไม่ deploy ก่อน cron รอบถัดไป): batch เก็บกวาดของวันนั้นล้มทั้งชุดและถูก roll back = **ข้ามการล้างไป 1 วัน** (session/rate limit/notification/busy เก่าค้าง) · วันถัดไปปกติหลัง deploy · session หมดอายุยังถูกปฏิเสธตอนอ่านเสมอ จึงไม่มีผลต่อความปลอดภัย · ห้ามรัน migrate **หลัง** deploy รุ่นใหม่ (เลือกไอคอนกลุ่มจะล้มเพราะไม่มีคอลัมน์)
> - **ตรวจหลังรัน** (ต่อฐานละครั้ง ด้วย `turso db shell maewmeet-prod "..."` / `maewmeet-preview`):
>   1. `SELECT name FROM pragma_table_info('groups') WHERE name = 'icon';` → ต้องได้ 1 แถว
>   2. `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'place_search_cache';` → ต้องได้ **0 แถว**
>   3. `SELECT count(*) FROM groups WHERE icon IS NOT NULL;` → ต้องเป็น `0` ทันทีหลังรัน
>
>   ถ้าข้อ 1 ไม่ขึ้น หรือข้อ 2 ยังเจอตาราง = migration ยังไม่ลง → หยุด อย่า merge แล้วแจ้ง main
> - **Rollback**: ย้อนแอปอย่างเดียว (Vercel Instant Rollback) ได้ แต่ **ตารางที่ลบแล้วไม่กลับมา** และ **v0.12.0 ยังมีงานล้าง cache ใน cron รายวัน** — อ่านจาก `git show v0.12.0:src/lib/data/repos/maintenance.ts` และ `services/maintenance.ts`: งาน `stalePlaceSearchCache` (`DELETE FROM place_search_cache WHERE fetched_at < …`) อยู่ใน `db.batch([...])` ชุดเดียวกับงานเก็บกวาดอื่นทั้งหมด (batch ของ libSQL เป็นธุรกรรมเดียว) → บนฐานที่ไม่มีตาราง คำสั่งนี้ error = **batch ทั้งชุดล้มและถูก roll back** ไม่ใช่แค่งานนี้งานเดียว (session/rate limit/notification/busy/routine เก่าค้างไว้ไม่ถูกล้างในวันนั้น) · heartbeat เขียนแยกก่อน batch จึงยังขึ้นปกติ · ข้อสรุปมาจากการอ่านโค้ด **ยังไม่ได้รันจริงกับฐานจริง** · ถ้าต้องอยู่รุ่นเก่านานเกิน 1 วัน ให้สร้างตารางเปล่ากลับ (ไม่ต้องมีข้อมูล ไม่ต้องแก้ `__drizzle_migrations`; นิยามจาก `drizzle/0000_init.sql`):
>   ```sql
>   CREATE TABLE IF NOT EXISTS `place_search_cache` (
>   	`query_normalized` text PRIMARY KEY NOT NULL,
>   	`results` text NOT NULL,
>   	`fetched_at` integer NOT NULL
>   );
>   ```
>   รันด้วย `turso db shell maewmeet-prod "..."` แล้วกลับมารุ่นใหม่ภายหลัง: ตารางนี้จะค้างโดยไม่มีใครใช้ (ลบทิ้งด้วย `DROP TABLE place_search_cache;` ได้เมื่อ boss สั่ง) · คอลัมน์ `groups.icon` ไม่กระทบรุ่นเดิม · cron รายวันรุ่นใหม่ไม่มีชื่องาน `stalePlaceSearchCache` ใน response/log แล้ว (ไม่มีระบบภายนอกอ่านชื่อนี้)
> - **ไม่ต้องตั้ง env/header เพิ่ม** สำหรับ manifest และ apple-touch-icon ของ "เปิดเหมือนแอปบน iPhone": CSP มี `manifest-src 'self'` อยู่แล้ว และ `img-src 'self' data: blob:` ครอบไอคอนที่เสิร์ฟจากโดเมนเดียวกัน (ตรวจใน `next.config.ts`) · ไม่มีตัวแปรใหม่ใน `.env.example`
> - ไม่มีข้อมูล/ขั้นตอนมือเกี่ยวกับ `place_search_cache` เหลือในส่วน SQL มือหรือ retention (ค้นหาแล้ว ไม่พบ — ตรวจด้วย grep)

> **หมายเหตุ R18 §S (migration `0007`, ADR 0016 §9 — เขียนโดย platform ตามที่ main มอบ · ops ตรวจ)**: ไฟล์ใหม่ `drizzle/0007_r18_appointment_share.sql` — **เพิ่มอย่างเดียว**: `CREATE TABLE appointment_guest` + `CREATE TABLE appointment_share_link` + index 6 ตัว · ไม่แตะตาราง/ข้อมูลเดิม · ไม่มี env ใหม่ (token ลิงก์ได้จาก `APP_SECRET` ผ่าน HKDF — **เปลี่ยน `APP_SECRET` = ลิงก์ชวนทั้งหมดใช้ไม่ได้** สมาชิกกดชวนใหม่ได้ลิงก์ใหม่)
> - **ลำดับ**: รันกับ boss บน **preview ก่อนเปิด PR → prod ก่อน merge** ด้วยคำสั่ง B6/B7 เดิม · รุ่นเก่าทำงานกับฐานที่มีตารางใหม่ได้ (ไม่ SELECT/INSERT ตารางนี้) จึงรัน prod ก่อน merge ได้ปลอดภัย · ห้ามรันหลัง deploy รุ่นใหม่ (หน้านัด/ปฏิทินจะล้มเพราะไม่มีตาราง)
> - **ตรวจหลังรัน** (`turso db shell <ฐาน> "..."`): `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('appointment_guest','appointment_share_link');` → ต้องได้ **2 แถว** · `SELECT count(*) FROM appointment_guest;` → `0`
> - **Rollback (1) ย้อนแอปอย่างเดียว (Vercel Instant Rollback) พอ** — v0.15.0 ไม่รู้จักตารางใหม่ · ระหว่างอยู่รุ่นเก่า: แขกเข้าไม่ได้ (ไม่มีหน้า `/i/*`) ข้อมูลอยู่ครบ · ข้อควรรู้ (อ่านจากโค้ด **ยังไม่ได้รันจริง**): (ก) cron รุ่นเก่า purge กลุ่มด้วยการลบ `appointment` → แถวแขก/ลิงก์ของนัดนั้นหายตาม FK CASCADE ถ้า `foreign_keys` เปิด (ยังไม่ได้ยืนยันกับ Turso จริง) · ถ้าปิดจะค้างเป็นแถวกำพร้า (ไม่มีใครเห็น) ลบหลังกลับรุ่นใหม่ด้วย `DELETE FROM appointment_guest WHERE appointment_id NOT IN (SELECT id FROM appointment);` แล้ว `DELETE FROM appointment_share_link WHERE appointment_id NOT IN (SELECT id FROM appointment);` (ข) ลบบัญชีบนรุ่นเก่าไม่ลบแถวแขก/ลิงก์ของคนนั้น → หลังกลับรุ่นใหม่รัน: `UPDATE appointment_guest SET link_id = NULL WHERE link_id IN (SELECT id FROM appointment_share_link WHERE created_by IN (SELECT id FROM user WHERE status = 'deleted'));` → `DELETE FROM appointment_share_link WHERE created_by IN (SELECT id FROM user WHERE status = 'deleted');` → `DELETE FROM appointment_guest WHERE user_id IN (SELECT id FROM user WHERE status = 'deleted');` (ค) สมาชิกที่ออก/ถูกลบบนรุ่นเก่า: ลิงก์ของเขาไม่ถูกตั้ง `revoked_at` แต่ใช้ไม่ได้อยู่แล้ว (ตรวจสด: ผู้สร้างต้องยังเป็นสมาชิกตั้งแต่ก่อนสร้างลิงก์)
> - **Rollback (2) ถอดตารางจริง — ไม่แนะนำ ทำเมื่อ boss สั่งเท่านั้น** ลำดับ: `DROP TABLE IF EXISTS appointment_guest;` → `DROP TABLE IF EXISTS appointment_share_link;` (แขกก่อนเพราะ FK `link_id` · index หายตามตาราง) · ผล: แขกและลิงก์ทั้งหมดหายถาวร (นัด/RSVP สมาชิกไม่กระทบ) · แถว `0007` ใน `__drizzle_migrations` **ยังไม่ได้ตรวจกับฐานจริง** — แจ้ง main ก่อนแตะ (ถ้าไม่ลบแถวนั้น drizzle จะไม่สร้างตารางใหม่เมื่อ deploy รุ่นใหม่ซ้ำ)
> - **cron รายวัน** มีฟิลด์ใหม่ `purgedShareLinks` = ลิงก์ชวนที่สิ้นสุด (ยกเลิก/นัดยกเลิก/นัดจบ) เกิน 30 วันที่ลบถาวรรอบนี้ · ล้ม → log `[cron] share-link.purge failed <CODE>` (ไม่มี token/ข้อมูลคน) ลองใหม่วันถัดไป
> - **access log ของ Vercel บันทึก path `/i/<token>`** (เหมือนลิงก์แชร์ทั่วไป) — ยอมรับได้ตาม ADR 0016 §3 · แอปไม่ log token เอง · หน้า `/i/*` ส่ง `X-Robots-Tag: noindex, nofollow`

> **หมายเหตุ R15b (ไม่มี migration · ไม่มี env ใหม่)**: รอบนี้เพิ่มถังจำกัดอัตราต่อผู้ใช้ (เกิน = 429 `RATE_LIMITED` + `Retry-After`) ไม่ต้องตั้งอะไรเพิ่ม:
> - `busy:update` 60 คำขอ / 10 นาที — `PATCH` ช่วงไม่ว่าง
> - `group:membership` 30 ครั้ง / ชม. — เข้า/ออกกลุ่ม (ถังเดียว ทุกกลุ่มรวมกัน) · ออก: นับทุกคำขอหลังด่านสิทธิ์ · ใช้โค้ด: นับเฉพาะครั้งที่เข้าได้จริง
> - `group:icon` 30 ครั้ง / 10 นาที — `PUT /api/groups/:gid/icon` (นับเฉพาะครั้งที่ค่าเปลี่ยน)
> - `busy:routine` (ของเดิม R14a) นับ `PATCH` แบบประจำที่ได้ 404 ด้วย
> - **เพดาน LINE OA 300 ข้อความ/เดือน**: นับ push ทั้ง OA ตามเดือนปฏิทินเขต `Asia/Bangkok` (ไม่ใช่เดือนบิลของ LINE) เกินแล้วแถวคิวเป็น dead รหัส `LINE_OA_CAP` ไม่ส่ง · กระดิ่งยังทำงาน · log เฉพาะจำนวน · แผนฟรีของ LINE เองก็จำกัด 300/เดือน (ดูส่วน J)

> **หมายเหตุ R16 (ไม่มี migration · ไม่มี env ใหม่)**: ถังจำกัดอัตราใหม่ 3 ตัว ต่อผู้ใช้ (ค่าอยู่ใน `src/lib/shared/limits.ts`):
> - `group:settings` 30 ครั้ง / 10 นาที — `PATCH /api/groups/:gid` (ทุกกลุ่มรวมกัน) · นับก่อนตัดสิน 404/403 ด้วย
> - `prefs:update` 60 ครั้ง / 10 นาที — `POST /api/prefs` ตอนล็อกอินอยู่ (คนที่ยังไม่ล็อกอินไม่นับ) · 429 ไม่ตั้ง cookie ใหม่ แต่ cookie ภาษา/ธีมเดิมยังอยู่
> - `api:read` 600 คำขอ / 10 นาที — GET ทุก route ที่ต้องล็อกอิน รวมกัน (`src/lib/data/read-limit.ts`, ตัดสินใน `src/app/api/_lib/route.ts`)
> - **เกินถัง = HTTP 429 `RATE_LIMITED` + header `Retry-After` (วินาทีถึงปลายหน้าต่าง, อย่างน้อย 1)** · ผู้ใช้ที่เพิ่งถูกปฏิเสธจะได้ 429 ทันทีจากความจำใน process จนหน้าต่างหมด (ไม่แตะ DB) · ถังเก็บใน `rate_limit_bucket` จึงนับรวมข้าม instance · ไม่มีขั้นตอนมือ ปลายหน้าต่างแล้วใช้ได้เอง
> - **`api:read` นับ**: GET + route ที่ต้องล็อกอินเป็นผู้ใช้ + action ที่ไม่สาธารณะ · **ไม่นับ**: cron, `/api/health`, action สาธารณะ (เช่น สถานะ pin-reset), คำขอที่ยังไม่ล็อกอิน, เมธอดอื่น (มีถังของตัวเอง), webhook LINE (POST)
> - **e2e retries**: CI ลอง retry 1 รอบ (เครื่อง 0) · ดูเทสต์ flaky จาก annotation ของ reporter github ในหน้า run ของ Actions และคำว่า "flaky" ในผล reporter list — เทสต์ที่ผ่านเฉพาะรอบสองต้องตามแก้ต้นเหตุ ไม่ใช่เพิ่ม retries
> - **B3 ไม่ทำ CSP nonce (boss ยอมรับความเสี่ยง 2026-11-18)**: nonce บังคับให้ทุกหน้า render ใหม่ทุกคำขอ (ไม่มี static/cache) ทำให้ช้าลง ขัดกับ F2 ความเร็ว · แอปไม่มี HTML จากผู้ใช้ (React escape ทั้งหมด) ความเสี่ยง XSS จึงต่ำ · ถ้าจะทำในอนาคตต้องเป็นรอบแยก
> - **รู้ไว้ (H5)**: หน้า auth ที่ redirect ระหว่าง stream ตอบ status 200 + meta refresh — เกิดจาก root `loading.tsx` (streaming) ครอบทุกหน้า ไม่ใช่เฉพาะ auth · client redirect ทันทีจาก RSC payload และไม่มีข้อมูลหลุด (redirect ถูกโยนก่อน render) · แก้ได้เฉพาะ `proxy.ts` (ขัด ADR 0001) หรือถอด loading boundary (หน้าช้าลง) จึงไม่แก้ · Server-Timing บนหน้า RSC ทำไม่ได้ (header ถูกส่งก่อน query จบ) ใช้ `tests/perf/r7-baseline.test.ts` แทน

> **หมายเหตุนำเข้าไฟล์ `.ics` (v1.1.0 + v1.2.0 · ADR 0017 · ไม่มี migration · ไม่มี env ใหม่)**: รอบนี้เพิ่มถังจำกัดอัตราต่อผู้ใช้ใน `rate_limit_bucket` เดิม (`BUSY_IMPORT_RATE_LIMITS` ใน `src/lib/auth/throttle.ts`) ไม่ต้องตั้งค่าเพิ่ม:
> - `busy:import:preview` 20 คำขอ / 10 นาที — `POST /api/me/busy/import/preview` (ขนาดไฟล์ `.ics` ≤ 512 KB, JSON body ≤ 768 KB, ≤ 20,000 บรรทัด, ≤ 500 VEVENT, แตก `RRULE` `DAILY`/`WEEKLY`/`MONTHLY` + `EXDATE` + `RECURRENCE-ID` ได้ ≤ 200 รายการ/VEVENT และรวม ≤ 500 รายการทั้งไฟล์, บังคับ `END:VCALENDAR` · ตรวจ session/ด่านบัญชีก่อนอ่าน body 768 KB)
> - `busy:import` 10 คำขอ / 10 นาที — `POST /api/me/busy/import` (≤ 100 รายการ/ครั้ง, เพดานรวม 300 แถวแบบอะตอมมิก)
> - เกินถัง → `429 RATE_LIMITED` + `Retry-After` · แอปไม่ log เนื้อหา `.ics`, `SUMMARY` หรือ `UID` · ไม่เก็บไฟล์ต้นฉบับ และไม่รับ URL ภายนอก (ปิดความเสี่ยง SSRF)
> - **Rollback**: ย้อนแอปอย่างเดียว (Vercel Instant Rollback) ได้ทันที — ไม่มี migration และแถวที่นำเข้าแล้วเป็น `busy_block` ปกติทุกประการ

---

## C. สร้างความลับ (pepper, APP_SECRET, CRON_SECRET)
ทุกค่าสร้าง **บนเครื่อง boss** ด้วยตัวสุ่มของระบบ — agent/CI ไม่สร้างแทน (ADR 0002 §7.4)
คำสั่งสร้างค่าสุ่ม 32 ไบต์ (base64) ใช้ได้ทั้ง Windows PowerShell 5.1 และ PowerShell 7:
```powershell
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```
ผลเป็นข้อความยาว 44 ตัวอักษร ลงท้ายด้วย `=` · ถ้าไม่อยากให้ค่าขึ้นจอ เปลี่ยนท้ายคำสั่งเป็น `[Convert]::ToBase64String($b) | Set-Clipboard` (ค่าจะอยู่ในคลิปบอร์ด วางต่อได้เลย)

### C1–C4 pepper ของ production (`PIN_PEPPER_V1`) — สำคัญที่สุด
pepper คือกุญแจที่ผสมตอนแปลง PIN เป็น hash · ถ้าหายทุกที่ ผู้ใช้ทุกคนต้อง reset PIN · ถ้ารั่วพร้อมฐาน คนร้ายเดา PIN ได้ (ADR 0002 §7 สรุปสำหรับ boss)

☐ **C1** รันคำสั่งข้างบน 1 ครั้ง → ได้ค่า pepper
☐ **C2** เก็บในตัวจัดการรหัสผ่าน: รายการชื่อ **`maewmeet PIN_PEPPER_V1 (production)`** · ช่องรหัสผ่าน = ค่า pepper · ช่องโน้ต: วันที่สร้าง + fingerprint 8 ตัวแรก (ได้จากส่วน H2 หลัง deploy R1 — กลับมาเติมทีหลังได้)
☐ **C3** สำเนาออฟไลน์ (ต้องไม่ผูกกับบัญชีเดียวกับ C2) — เลือกอย่างใดอย่างหนึ่ง:
  - เขียนลงกระดาษ **ตัวต่อตัว** (ระวัง `0/O`, `1/l/I`, `+`, `/`) เก็บที่ปลอดภัยในบ้าน หรือ
  - ไฟล์ `.txt` ใน **USB ที่เข้ารหัส** (เช่น BitLocker To Go) ที่ไม่ซิงก์ OneDrive/Google Drive
☐ **C4** ตรวจว่า **ไม่มี** pepper ใน: โฟลเดอร์ repo, ไฟล์ `.env*` ใด ๆ, แชท, อีเมล, OneDrive/Google Drive/Notion/Notes ที่ไม่เข้ารหัส, ภาพหน้าจอ

> pepper ของ **preview** สร้างแยก (คนละค่ากับ production) **ไม่ต้องสำรอง** — หายก็แค่สร้างใหม่ (ข้อมูล preview ทิ้งได้)

### C5–C7 ความลับอื่น (สร้างแยกกันทุกค่า และ production กับ preview ใช้คนละค่า)
☐ **C5** `APP_SECRET` (production) — รันคำสั่งสุ่ม → เก็บในตัวจัดการรหัสผ่าน `maewmeet APP_SECRET (production)`
☐ **C6** `CRON_SECRET` (production) — รันคำสั่งสุ่ม → เก็บ `maewmeet CRON_SECRET (production)` · **ต้องเก็บ** เพราะใช้อีกที่ GitHub (ส่วน E) และตอนสั่ง cron ด้วยมือ (ส่วน F) และ Vercel จะไม่ให้อ่านค่ากลับ
☐ **C7** ชุดของ preview: `PIN_PEPPER_V1`, `APP_SECRET`, `CRON_SECRET` อย่างละ 1 ค่าใหม่ (ใช้ครั้งเดียวตอนใส่ Vercel ไม่ต้องเก็บ)

### C8 ซ้อมกู้ pepper (ADR 0002 §7.4 — ทำ 1 ครั้งตอนจบ R0 และหลังหมุนทุกครั้ง)
**ตอนนี้ (R0)**: ยืนยันว่าสำเนาทั้ง 2 ที่ตรงกันตัวต่อตัว โดยไม่ต้องให้ค่าขึ้นจอ —
คัดลอกค่าจาก**ตัวจัดการรหัสผ่าน** แล้วรัน:
```powershell
$v = (Get-Clipboard | Out-String).Trim(); $h = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($v)); ([BitConverter]::ToString($h) -replace '-','').Substring(0,8); Remove-Variable v; Set-Clipboard -Value ' '
```
จดตัวอักษร 8 ตัวที่ได้ → พิมพ์ค่าจาก**สำเนาออฟไลน์**ลงคลิปบอร์ด (เช่น พิมพ์ใน Notepad แล้ว Ctrl+A, Ctrl+C แล้วปิดโดยไม่บันทึก) → รันคำสั่งเดิม → 8 ตัวต้อง**ตรงกัน**
(ตัวเลข 8 ตัวนี้ใช้เทียบสองสำเนากันเองเท่านั้น — ไม่ใช่ fingerprint ที่หน้า super admin)

**ตั้งแต่ R1**: สคริปต์ `scripts/pepper-fingerprint.ts` คำนวณ fingerprint แบบเดียวกับที่แอปเก็บในฐาน (HMAC-SHA256) ให้เทียบกับ 8 ตัวแรกในหน้า super admin — ขั้นตอนเต็มอยู่ที่ **ส่วน H2**:
```powershell
Get-Clipboard | npx tsx scripts/pepper-fingerprint.ts
```
สคริปต์รับค่าทาง stdin เท่านั้น **ห้าม**พิมพ์ pepper ต่อท้ายคำสั่งเป็น argument · พิมพ์ออกมาแค่ 8 ตัวอักษร ไม่พิมพ์ pepper

### C9 หมุน pepper (เมื่อสงสัยว่ารั่ว — ทำได้ตั้งแต่ R1) — สรุปจาก ADR 0002 §7.3
สร้าง `PIN_PEPPER_V2` (C1–C4 ชื่อ `...V2`) → เพิ่มใน Vercel → เปลี่ยน `PIN_PEPPER_CURRENT_VERSION` เป็น `2` → Redeploy → รอหน้า super admin แสดงผู้ใช้ v1 = 0 → **จึง**ลบ `PIN_PEPPER_V1` ใน Vercel (ห้ามลบก่อน) → ซ้อมกู้ C8 กับ V2

---

## D. Vercel — import repo, ตั้ง Node 24, ใส่ env, deploy
☐ **D1** <https://vercel.com/new> → **Import Git Repository** → เลือก `maewmeet` (ถ้าไม่เห็น กด "Adjust GitHub App Permissions" แล้วอนุญาต repo นี้) · ต้อง import ใต้บัญชี **ส่วนตัว** (Hobby)
☐ **D2** หน้า Configure Project: Project Name `maewmeet` · Framework Preset = **Next.js** (ตรวจเจอเอง) · Build/Install Command ปล่อยค่าเดิม
☐ **D3** เปิด **Environment Variables** ในหน้าเดียวกัน (หรือหลัง import: Project → Settings → Environment Variables) แล้วใส่ตามตารางข้างล่าง
  - **Type**: เลือก **Secret** สำหรับแถวที่ระบุ (บันทึกแล้วอ่านค่ากลับไม่ได้อีก — เป็นเหตุผลที่ต้องเก็บสำเนาในส่วน C) · ที่เหลือเลือก **Config**
  - **Environments**: ติ๊กตามคอลัมน์ · แถวที่ production กับ preview ใช้คนละค่า ให้เพิ่ม **2 ครั้ง** (ครั้งแรกติ๊ก Production อย่างเดียว ครั้งที่สองติ๊ก Preview อย่างเดียว) · ไม่ต้องติ๊ก Development

| ตัวแปร | Type | Production | Preview | ค่า |
|---|---|---|---|---|
| `TURSO_DATABASE_URL` | Config | ✔ | ✔ (คนละค่า) | URL จาก B3 ของแต่ละฐาน |
| `TURSO_AUTH_TOKEN` | **Secret** | ✔ | ✔ (คนละค่า) | token จาก B4 / B5 |
| `PIN_PEPPER_CURRENT_VERSION` | Config | ✔ | ✔ | `1` |
| `PIN_PEPPER_V1` | **Secret** | ✔ (ค่าจาก C1) | ✔ (ค่าจาก C7 — คนละค่า) | ห้ามใช้ค่าเดียวกัน |
| `APP_SECRET` | **Secret** | ✔ (C5) | ✔ (C7) | |
| `CRON_SECRET` | **Secret** | ✔ (C6) | ✔ (C7) | preview ต้องมีด้วย ไม่งั้นแอปบน preview ไม่เริ่ม (ทุก URL ตอบ 500 — G1) |
| `APP_ORIGIN` | Config | ✔ | ✘ (เว้นว่าง — ใช้ URL ของ preview เอง) | `https://maewmeet.vercel.app` (ดู D6) |
| `LOG_LEVEL` | Config | ✔ | ✔ | `info` |
| `TRUST_PROXY_HEADERS` | Config | ✘ (Vercel ไม่ต้องตั้ง) | ✘ | ตั้ง `1` เฉพาะ self-host หลัง proxy ที่เขียนทับ header IP (ดูกล่อง "IP ของผู้เรียก" ด้านล่าง) |
| `SERVER_TIMING_ENABLED` | Config | ✘ (ว่าง = ปิดบน production) | ✘ (ว่าง = เปิด) | `true`/`false` · ดูภาคผนวก Server-Timing |
| `LINE_MESSAGING_ACCESS_TOKEN` | **Secret** | ✔ (ส่วน J) | ✘ (เว้นว่าง) | Channel access token ของ OA (R10) |
| `LINE_MESSAGING_CHANNEL_SECRET` | **Secret** | ✔ (ส่วน J) | ✘ (เว้นว่าง) | Channel secret ของ OA (R10) |

  ถ้าค่าใดใน `.env.example` เปลี่ยนในรอบหน้า Lead จะแจ้งในรายงาน

☐ **D4** กด **Deploy** → รอจน Status = Ready
☐ **D5** Project → **Settings → Build and Deployment → Node.js Version** = **24.x** (ปกติตรงอยู่แล้วเพราะ `package.json` ระบุ `"engines": {"node": "24.x"}` — ถ้าไม่ตรงให้แก้แล้ว Redeploy)
☐ **D6** Project → **Settings → Domains** ดูโดเมน production (ปกติ `https://maewmeet.vercel.app` ถ้าชื่อว่าง) — ถ้า**ไม่ตรง**กับ `APP_ORIGIN` ที่ใส่ใน D3 ให้แก้ `APP_ORIGIN` เป็นค่าจริง (ขึ้นต้น `https://` ไม่มี `/` ท้าย ไม่มี path) แล้ว **Deployments → … → Redeploy**
☐ **D7** Project → **Settings → Cron Jobs** ควรเห็น `/api/cron/daily` ตาราง `0 19 * * *` (= ตี 2 เวลาไทย คลาดได้ถึง 59 นาที) · cron ทำงานเฉพาะ production deployment · ตั้งแต่ R10 มี Schedule `reminders` อีกตัว ดูส่วน J

> **IP ของผู้เรียก (rate limit — ADR 0002 §3):** แอปเชื่อ header `x-vercel-forwarded-for` / `x-real-ip` / `x-forwarded-for` **เฉพาะเมื่อมี env `VERCEL`** (Vercel ใส่ให้เอง — บน Vercel ไม่ต้องทำอะไร) หรือ **`TRUST_PROXY_HEADERS=1`** (ตั้งเองเฉพาะเมื่อ self-host หลัง reverse proxy ที่เขียนทับ header เหล่านี้เอง) · ถ้าไม่เข้าเงื่อนไขใด ๆ (เช่น `next start` ตรง ๆ บนเครื่อง dev) แอป**ไม่เชื่อ header** และทุกคำขอรวมอยู่ใน **ถัง `unknown` ถังเดียว** — เพดานต่อ IP ของถังนี้คูณ **50** (login 1,000 / signup 250 / reset 150 ต่อหน้าต่าง) เพื่อไม่ให้ทุกคนล็อกกันเองเมื่อไม่รู้ IP · ชั้นที่กัน brute-force จริงคือ lockout ต่อ username (ไม่ขึ้นกับ IP) · **อย่าตั้ง `TRUST_PROXY_HEADERS=1` ถ้าแอปเปิดรับคำขอจากอินเทอร์เน็ตโดยตรงโดยไม่มี proxy** (ผู้โจมตีปลอม IP หลบเพดานได้)

> **ทุกครั้งที่แก้ env ใน Vercel ต้อง Redeploy** ค่าใหม่จึงมีผล (Deployments → … → Redeploy)
> **Function region (แนะนำ)**: Settings → Functions → เลือก region ที่ใกล้ location ของฐาน Turso ใน B1 ที่สุด (ระยะทาง app↔ฐานมีผลกับความเร็วทุก request)

---

## E. GitHub — Secrets ของ keepalive + แจ้งเตือนทางอีเมล
workflow `keepalive` ยิงแอปทุก 12 ชม. (นาที 17 ของ 00:xx และ 12:xx UTC = 07:17 และ 19:17 เวลาไทย โดยประมาณ — GitHub อาจหน่วง) เพื่อกัน Turso หลับ และ **ส่งอีเมลเตือน** เมื่อระบบผิดปกติ (ADR 0001 §3.1)

☐ **E1** repo บน GitHub → **Settings → Secrets and variables → Actions → New repository secret**
  - `CRON_SECRET` = ค่าเดียวกับ Vercel **Production** (C6)
  - `APP_ORIGIN` = ค่าเดียวกับ Vercel (D6) เช่น `https://maewmeet.vercel.app`
  (ไม่ต้องใส่ `TURSO_AUTH_TOKEN` ใน GitHub — keepalive ไม่ต่อฐานตรง)
☐ **E2** เปิดแจ้งเตือน: <https://github.com/settings/notifications> → หัวข้อ **System → Actions** → เลือก **Email** และติ๊ก **Send notifications for failed workflows only** (บางหน้าจอใช้คำว่า "Only notify for failed workflows")
☐ **E3** ตรวจว่าอีเมลปลายทาง (Settings → Notifications → Default notifications email) เป็นอีเมลที่ boss อ่านจริง
☐ **E4** repo → **Actions** → ถ้าเห็นปุ่มเปิดใช้ workflow ให้กดเปิด · ต้องเห็น `ci` และ `keepalive` ในรายการ

> **เงื่อนไขของ GitHub ที่ต้องรู้** (ตรวจแล้วจากเอกสาร GitHub):
> - อีเมลของ workflow แบบตั้งเวลาส่งถึง **คนที่สร้าง workflow** (หรือคนล่าสุดที่แก้บรรทัด `cron` / คนที่เปิดใช้ใหม่) → ไฟล์ต้องเข้า `main` ด้วยบัญชีของ boss (ตามกฎ 10: agent push branch ด้วย credential ของ boss บนเครื่อง boss แล้ว boss กด Merge PR เอง) · ถ้าวันหนึ่ง agent/คนอื่นใช้บัญชีอื่น push branch ที่แก้บรรทัด `cron` ของ `keepalive.yml` ผู้รับอีเมลอาจเปลี่ยน → ตรวจ E2–E3 ใหม่ · ถ้าเคยกด Disable แล้วเปิดใหม่ คนที่กดเปิดจะเป็นผู้รับ
> - **repo นี้เป็น public** — GitHub ปิด workflow ตั้งเวลา (`schedule`) อัตโนมัติเมื่อ repo สาธารณะไม่มี activity 60 วัน (commit/PR/issue ฯลฯ) · ถ้าปิดแล้ว keepalive หยุดเงียบ ๆ → ไป Actions → keepalive → กด **Enable workflow** แล้วรัน **Run workflow** 1 ครั้ง · วิธีกัน: อย่าปล่อย repo เงียบเกิน 60 วัน (ทุก PR/commit ที่ merge เข้า `main` นับ) · ช่วงไม่มีงานใหม่ให้เปิดดู Actions เดือนละครั้ง
> - ถ้ากลับไปเป็น private: ไม่มีกฎ 60 วันนี้ แต่โควตา Actions ฟรีของบัญชีนับนาทีรวม
> - ก่อนตั้ง E1 workflow จะ "ข้าม" พร้อมคำเตือนสีเหลือง (ไม่ล้ม ไม่ส่งอีเมล)

---

## F. ตรวจหลัง deploy (ทำทุกครั้งที่ deploy production)
☐ **F1** เปิดในเบราว์เซอร์ `https://<โดเมนจาก D6>/api/health` ควรเห็น (เลขเวอร์ชัน/ชั่วโมงต่างได้):
```json
{"ok":true,"version":"0.2.0","node":"v24.x.x","argon2":true,"db":true,"pepper":{"ok":true,"currentVersion":1,"usersByVersion":{}},"heartbeatAgeHours":{"vercelCron":null,"githubActions":null},"push":false}
```
  - `ok:true` + `db:true` = แอปต่อฐานได้ และ env ครบ
  - `pepper.ok:true` = pepper ใน Vercel ครบ ถูกรูป และตรงกับ fingerprint ที่แอปจำไว้ในฐาน · `currentVersion` = เวอร์ชันที่ใช้ hash PIN ใหม่ · `usersByVersion` = จำนวนผู้ใช้ที่ PIN ถูก hash ด้วยแต่ละเวอร์ชัน (ว่าง `{}` ได้ตอนยังไม่มีใครสมัคร) — หน้านี้**ไม่แสดงค่า pepper หรือ fingerprint**
  - `pepper.ok:false` = health ตอบ **503** (`ok:false` ทั้งก้อน) และ login/สมัครถูกปิดชั่วคราว → G7
  - `push` = Web Push เปิดอยู่ไหม (`true` = env VAPID ครบ 3 ตัว · `false` = ช่องทางปิด ซึ่งปกติ ไม่ทำให้ health 503) — ไม่แสดงค่าใด ๆ (ส่วน L)
  - `argon2:true` = runtime เป็น Node 24 ที่ hash PIN ได้ (ถ้า `false` → D5)
  - `vercelCron: null` ปกติสำหรับ deploy แรก (cron ยังไม่เคยรัน) — ทำ F2
  - หน้าแสดง HTTP 503 / `ok:false` หรือขึ้นแค่ `Internal Server Error` (500) → ส่วน G1

☐ **F2** (deploy แรก หรือเมื่อ `vercelCron` เป็น `null`) สั่ง cron รายวันรอบแรกด้วยมือ — **วิธี 1**: Settings → Cron Jobs → ปุ่ม **Run** ข้าง `/api/cron/daily` (ถ้ามี) · **วิธี 2** PowerShell:
```powershell
$s = [System.Net.NetworkCredential]::new('', (Read-Host -AsSecureString 'วาง CRON_SECRET ของ production')).Password
Invoke-RestMethod -Uri "https://maewmeet.vercel.app/api/cron/daily" -Headers @{ Authorization = "Bearer $s" }
Remove-Variable s
```
  ควรได้ผลที่มีคำว่า `data` (ไม่ใช่ error) → เปิด F1 ใหม่: `vercelCron` ต้องเป็นตัวเลขเล็ก ๆ (เช่น `0`)
  ถ้าได้ `401` = CRON_SECRET ไม่ตรงกับ Vercel → G3

☐ **F3** GitHub → **Actions → keepalive → Run workflow** (branch `main`) → รอ ~1 นาที → ต้องเป็น ✅ สีเขียว
  - เปิด run นั้น → หน้า Summary ควรมี `✅ keepalive ผ่าน — heartbeat ส่งแล้ว · health HTTP 200 · vercelCron … ชม.`
  - เปิด F1 อีกครั้ง: `githubActions` ต้องเป็นตัวเลขแล้ว
  - ถ้า ❌ แดง อ่านข้อความสีแดงใน log แล้วไปส่วน G ตามข้อความ (ควรได้อีเมลแจ้งด้วย — ถ้าไม่ได้ ตรวจ E2/E3)

☐ **F4** (ตรวจ security headers — ไม่บังคับ) PowerShell:
```powershell
(Invoke-WebRequest -Uri "https://maewmeet.vercel.app/" -Method Head -UseBasicParsing).Headers['Content-Security-Policy']
```
  ควรเห็นข้อความยาวขึ้นต้น `default-src 'self'` และมี `frame-ancestors 'none'`

☐ **F5** รอบแรกหลังตั้งค่าเสร็จ: ทำ C8 (ซ้อมกู้ pepper) แล้วแจ้ง Lead ว่า F1–F3 ผ่าน + ลิงก์ preview/production

---

## G. Runbook — เมื่อมีอะไรผิดปกติ
ดูอาการจาก **อีเมลแจ้ง keepalive ล้ม** (เปิด run ใน Actions อ่านบรรทัดสีแดง) หรือจาก `/api/health`

### G1 `/api/health` ตอบ 503 (`ok:false`) หรือ **ทุกหน้าตอบ 500 `Internal Server Error`**
health ไม่บอกสาเหตุต่อสาธารณะ (ตั้งใจ) — ดูใน Vercel:
1. Vercel → Project → **Logs** (เก็บแค่ 1 ชม. บน Hobby — เปิด `/api/health` อีกครั้งแล้วดู log สด) ค้นคำว่า `Invalid environment configuration`
   - env "ต้องมี" หาย/ผิดรูป → แอป**ไม่ยอมเริ่ม** (R0-5): ทุก URL รวม `/api/health` ตอบ **500** ข้อความ `Internal Server Error` (ไม่ใช่ JSON) และ log มีบรรทัด `An error occurred while loading instrumentation hook: Invalid environment configuration — missing: X` / `invalid: X (...)` → แก้ env ชื่อ X ตามส่วน D3 → Redeploy (log บอกแค่**ชื่อ**ตัวแปร ไม่มีค่า)
   - ไม่มีบรรทัดนั้น แต่ health ตอบ JSON `db:false` → ฐานต่อไม่ได้ → G2
2. ตรวจ Turso status ที่ <https://status.turso.tech> และ Vercel ที่ <https://www.vercel-status.com>

### G2 ฐาน Turso หลับ/ถูก archive (กู้ภายในไม่กี่นาที)
แผนฟรีของ Turso archive/sleep ฐานที่ไม่มีการใช้งาน 10 วัน — ปกติ keepalive กันไว้ แต่ถ้าหลุด:
1. เปิด <https://app.turso.tech> ดูสถานะฐาน `maewmeet-prod` (ถ้าหน้าเว็บมีปุ่มปลุก/unarchive กดได้เลย)
2. หรือใน WSL (A5):
```bash
turso db list                      # ดูชื่อฐาน
turso db show maewmeet-prod        # ดูสถานะ / group
turso db wakeup maewmeet-prod      # ปลุกฐานที่หลับ
turso group list                   # ถ้าฐานยังใช้ไม่ได้ ดูว่า group ถูก archive หรือไม่
turso group unarchive default      # แทน default ด้วยชื่อ group จาก turso group list / db show
```
3. เปิด `/api/health` → ต้อง `db:true` → ทำ F2 + F3 ให้ heartbeat สดอีกครั้ง
4. ถ้าเกิดซ้ำบ่อย: พิจารณาแผน Turso Developer ($5.99/เดือน — กติกา 10 วันใช้กับแผนฟรี · ADR 0001 §3.1) แจ้ง Lead
5. ถ้า token หมดอายุ/ถูกเพิกถอน (`db:false` แต่ฐานตื่นอยู่): สร้าง token ใหม่ (B4) → แก้ `TURSO_AUTH_TOKEN` ใน Vercel → Redeploy

### G3 keepalive: `POST /api/cron/heartbeat ตอบ HTTP 401`
`CRON_SECRET` ใน GitHub (E1) ไม่ตรงกับ Vercel Production → เอาค่าจากตัวจัดการรหัสผ่าน (C6) ใส่ทั้งสองที่ใหม่ (GitHub: Update secret · Vercel: Edit → Redeploy) → F3
ถ้าค่าในตัวจัดการรหัสผ่านหาย: สร้างใหม่ (C6) แล้วใส่ทั้งสองที่

### G4 keepalive: `HTTP 000` หรือ `5xx` ที่ heartbeat
`000` = ต่อแอปไม่ได้เลย: ตรวจ `APP_ORIGIN` ใน GitHub (E1) สะกดถูก, เปิดโดเมนในเบราว์เซอร์ได้ไหม, Vercel status · `5xx` = ดู G1

### G5 keepalive: `heartbeat ของ Vercel cron เก่า … ชม.` หรือ `vercelCron = null`
cron รายวันของ Vercel ไม่ทำงาน (Turso ยังไม่หลับเพราะ keepalive ยังเขียน heartbeat ให้ — แต่ชั้นหลักหาย):
1. Vercel → Settings → **Cron Jobs**: ถูก Disable ไหม → เปิดใหม่ · กด **View Logs** ดูผลรอบล่าสุด
2. deployment ล่าสุดที่เป็น Production ต้องมี `vercel.json` ที่มี cron (ถ้าเพิ่ง Instant Rollback ไปรุ่นเก่า cron จะเป็นของรุ่นนั้น)
3. สั่งด้วยมือ (F2) แล้ว F3 → ต้องเขียว
4. ยังล้ม: แจ้ง Lead พร้อมภาพหน้าจอ Cron Jobs + log (อย่าให้มีความลับในภาพ)

### G6 keepalive: `อ่าน heartbeatAgeHours.vercelCron จาก /api/health ไม่ได้`
`/api/health` ไม่ได้ตอบ JSON ตามสัญญา — มักเป็นเพราะ `APP_ORIGIN` ชี้ผิดที่ (เช่น โดเมนที่ redirect ไปหน้าอื่น หรือหน้า login ของ Vercel Deployment Protection) → ตั้ง `APP_ORIGIN` เป็นโดเมน **production** (D6) ไม่ใช่ลิงก์ preview

### G7 pepper (ตั้งแต่ R1)
อาการ: `/api/health` ตอบ **503** และมี `"pepper":{"ok":false,...}` · ผู้ใช้เห็น "ระบบเข้าสู่ระบบปิดปรับปรุงชั่วคราว ข้อมูลของคุณปลอดภัย" · ไม่มีใครถูกนับว่า PIN ผิด ไม่มีใครถูกล็อก (ตั้งใจ) · คนที่ล็อกอินค้างอยู่ใช้งานส่วนอื่นได้ตามปกติ

**ข้อ 1 (ทำก่อนเสมอ) — เอาค่าเดิมคืน ห้ามสร้าง pepper ใหม่ทับ**
1. เปิดตัวจัดการรหัสผ่าน → รายการ `maewmeet PIN_PEPPER_V1 (production)` (C2)
2. Vercel → Project → **Settings → Environment Variables** → ตรวจ `PIN_PEPPER_CURRENT_VERSION` และ `PIN_PEPPER_V1` (ตั้งเป็น Secret แล้วอ่านค่ากลับไม่ได้ — ใส่ค่าที่ถูกทับลงไปใหม่ได้เลย) → ใส่ค่าจากข้อ 1 ให้ครบ Production → **Redeploy** (ทุกครั้งที่แก้ env ต้อง Redeploy — ส่วน D)
3. เปิด `/api/health` (F1) → ต้อง `pepper.ok:true` และ HTTP 200
4. ทำ H2 เทียบ fingerprint เพื่อให้แน่ใจว่าได้ค่าที่ถูกต้อง
ถ้าตัวจัดการรหัสผ่านไม่มี → ใช้สำเนาออฟไลน์ (C3) พิมพ์ลงตัวต่อตัว แล้วทำ H2 เทียบก่อนใส่ Vercel

**ข้อ 2 (ทางสุดท้าย — pepper หายครบทุกสำเนาจริง ๆ เท่านั้น)** → ใช้สคริปต์กู้ฉุกเฉิน `scripts/admin-reset-pin.ts` ตาม **ส่วน H4** · แจ้ง Lead ก่อนเริ่มทุกครั้ง · เหตุผลที่ต้องมี: ถ้า pepper หาย super admin เองก็ล็อกอินไม่ได้ จึงอนุมัติ reset ให้ใครไม่ได้

### G8 โค้ดเชิญใช้ไม่ได้พร้อมกันหลายคน (429 ตอนใช้โค้ด) — ถังรวมทั้งระบบเต็ม (R18 H3 · security-v1 Low 1)
**ถังคืออะไร:** ทุกครั้งที่มีคนใส่โค้ดเชิญ **ผิด** ระบบนับ 1 ในถังรวมทั้งระบบ `redeem:all` (300 ครั้ง/15 นาที · แถวใน `rate_limit_bucket` คีย์ `redeem:all:global` · ไม่มีข้อมูลผู้ใช้/โค้ด) · ใช้สำเร็จ เป็นสมาชิกอยู่แล้ว กลุ่มเต็ม หรือถึงเพดานสมาชิก = คืนโควตา ไม่นับ
**ผลเมื่อเต็ม:** ปิดกั้น **เฉพาะผู้เรียกที่ถัง IP/ผู้ใช้ของเขามีรอยเดาผิดอยู่แล้ว** (ได้ 429 ข้อความเดิมทันที ไม่ต่อคิว) · ผู้ใช้ปกติที่ยังไม่เคยเดาผิดในหน้าต่างนั้นยังใช้โค้ดได้ตามปกติ (โค้ดถูก = เข้ากลุ่ม · โค้ดผิด = นับในถัง IP/ผู้ใช้ของเขา) · หน้าต่างรีเซ็ตเองภายใน 15 นาที ไม่มีอะไรต้อง deploy
**วิธีสังเกต:**
1. ผู้ใช้แจ้งว่าใส่โค้ดแล้วขึ้นว่าลองมากเกินไปทั้งที่เพิ่งลองครั้งแรก/ใส่ถูก — หรือ log Vercel มีคำขอใช้โค้ดเชิญตอบ 429 ถี่ผิดปกติ
2. ยืนยันที่ฐาน (อ่านอย่างเดียว · แทน `<prod-db>` ด้วยชื่อฐาน production): `turso db shell <prod-db> "SELECT key, count, window_start FROM rate_limit_bucket WHERE key = 'redeem:all:global';"` · ตัวนับใกล้/ถึง 300 และหน้าต่างเริ่มภายใน 15 นาทีที่ผ่านมา = ถังเต็ม (ชื่อคอลัมน์ดูจาก `drizzle/` · เฉพาะคีย์นี้ไม่มีข้อมูลผู้ใช้ — ระวังอย่า `SELECT *` ทั้งตารางแล้วแคปหน้าจอ เพราะคีย์อื่นมี IP/id ผู้ใช้)
3. แยกโจมตีกับคนจริงเยอะ: ดู log จำนวนคำขอใช้โค้ดต่อ IP (log ไม่มีโค้ด) · มาจาก IP/บัญชีไม่กี่ราย = เดาโค้ด
**ต้องทำอะไร:**
- **ปกติไม่ต้องทำอะไร** — ถังนี้ออกแบบให้กัน brute-force ทั้งระบบโดยไม่ล็อกผู้ใช้สะอาด · รอ 15 นาที
- ถ้าเกิดซ้ำต่อเนื่อง: แจ้ง Lead พร้อมเวลาและจำนวน 429 · ผู้ดูแลกลุ่มที่โค้ดอาจถูกเดา → เพิกถอนโค้ดแล้วออกโค้ดใหม่ (หน้าตั้งค่ากลุ่ม → คำเชิญ) หรือใช้คำเชิญตรงแทนโค้ด
- **ห้ามลบแถวถังด้วย SQL เพื่อ "ปลดล็อก" ระหว่างถูกโจมตี** (เปิดช่องให้เดาต่อ) · ลบได้เฉพาะเมื่อแน่ใจว่าเป็นคนจริงเยอะ (เช่นงานรวมกลุ่มใหญ่) และ Lead เห็นชอบ: `DELETE FROM rate_limit_bucket WHERE key = 'redeem:all:global';`
- ปรับเพดาน 300: แก้ค่าคงที่ `INVITE_RATE_LIMITS.redeemGlobal` ใน `src/lib/data/services/invites.ts` ผ่าน PR (ไม่ใช่ env)

---

## H. super admin คนแรก + ซ้อมกู้ pepper (ตั้งแต่ R1)
> ข้อความที่ติดป้าย **(ตรวจกับหน้าจอจริง)** = เขียนจากความจำเกี่ยวกับหน้าตาของเว็บ Turso / Chrome / Vercel ซึ่งเปลี่ยนได้ ยังไม่เคยกดตามจริงบนเครื่อง boss — ถ้าหน้าจอไม่ตรง ให้หยุดและถาม Lead อย่าเดา
> คำสั่ง `turso` ทั้งหมดรันใน WSL (A5) · คำสั่ง `npx tsx ...` รันใน PowerShell ในโฟลเดอร์ `maewmeet` (A2)

### H1 ตั้ง super admin คนแรก (ทำครั้งเดียวหลัง deploy R1 ผ่าน F1)
หลักการ: **ไม่มีสคริปต์และไม่มีหน้าเว็บใดสร้าง super admin ได้** (ตั้งใจ — กันคนอื่นยกตัวเองเป็นแอดมิน) วิธีเดียวคือ boss แก้ฐานข้อมูลเองด้วยคำสั่ง SQL 1 บรรทัดหลังสมัครบัญชีธรรมดาก่อน

☐ **H1.1** เปิดเว็บ production (โดเมนจาก D6) → **สมัครบัญชีของ boss ตามปกติ** (username + ชื่อที่แสดง + PIN 6 หลัก) แล้วจด username ให้ตรงตัวอักษร (ตัวพิมพ์เล็กใหญ่ตามที่พิมพ์ตอนสมัคร)
☐ **H1.2** ตั้งสิทธิ์ — **วิธีที่ 1 (แนะนำ ใช้คำสั่ง)** ใน WSL (แทน `<admin-username>` ด้วย username จริง):
```bash
turso db shell maewmeet-prod "UPDATE user SET is_admin = 1 WHERE username = '<admin-username>';"
```
รูปแบบทั่วไปของคำสั่ง SQL: `UPDATE user SET is_admin = 1 WHERE username = '<name>';` (แทน `<name>` ด้วย username จริง) · ถ้า username มีเครื่องหมาย `'` ให้ใช้วิธีที่ 2 · ผลที่ควรเห็น: คำสั่งจบเงียบ ๆ ไม่มี error (ถ้าเห็น `no such table` = ชี้ผิดฐาน/ยังไม่ migrate → B6)

☐ **H1.2 (วิธีที่ 2 — ผ่านเว็บ Turso)** <https://app.turso.tech> → ฐาน `maewmeet-prod` → เมนูที่เป็นช่องพิมพ์ SQL (ชื่อเมนูอาจเป็น **Edit Data / SQL Console / Shell**) → วางคำสั่งเดียวกับด้านบน แล้วกด **Run** **(ตรวจกับหน้าจอจริง)**
☐ **H1.3** ตรวจผล — ใน WSL:
```bash
turso db shell maewmeet-prod "SELECT username,is_admin FROM user WHERE is_admin=1;"
```
ควรเห็นตารางที่มี **เฉพาะชื่อของ boss** และ `is_admin` = `1` · ถ้ามีชื่อที่ boss ไม่รู้จัก **หยุดทันที** แจ้ง Lead (อาจมีคนแก้ฐานด้วยสิทธิ์ที่รั่ว → ไปเปลี่ยน TURSO_AUTH_TOKEN ตาม B4)
☐ **H1.4** ในเว็บ ไม่ต้อง login ใหม่ — โหลดหน้าใหม่ แล้วเปิด `/admin/pin-resets` ต้องเห็นหน้ารายการคำขอ reset (ว่างได้) · ถ้าขึ้น "ไม่มีสิทธิ์" ให้ล็อกเอาต์/ล็อกอินใหม่ แล้วย้อนไป H1.3 **(ตรวจกับหน้าจอจริง — ชื่อเมนู/ลิงก์ไปหน้านี้)**

ถอนสิทธิ์ (ถ้าตั้งผิดคน): `turso db shell maewmeet-prod "UPDATE user SET is_admin = 0 WHERE username = 'ชื่อ';"` แล้วทำ H1.3 ซ้ำ

### H2 ซ้อมกู้ pepper — เทียบ fingerprint กับหน้า super admin (ADR 0002 §7.4)
ทำ 1 ครั้งหลัง deploy R1 ครั้งแรก, หลังหมุน pepper ทุกครั้ง (C9) และถ้าอยากมั่นใจเมื่อไรก็ได้ — **ไม่กระทบผู้ใช้**
☐ **H2.1** เปิดหน้า super admin (login ด้วยบัญชี H1) → หาส่วนที่แสดง **pepper / fingerprint** ของแต่ละเวอร์ชัน → จด **8 ตัวอักษร** ของ `V1` **(ตรวจกับหน้าจอจริง — ตำแหน่ง/ชื่อหัวข้อ)** · หน้านี้แสดงจำนวนผู้ใช้ต่อเวอร์ชันด้วย
☐ **H2.2** สำเนาที่ 1 — ตัวจัดการรหัสผ่าน: คัดลอกค่าในรายการ `maewmeet PIN_PEPPER_V1 (production)` (กดปุ่มคัดลอก อย่าให้ค่าขึ้นจอ) แล้วใน PowerShell:
```powershell
cd $HOME\maewmeet
Get-Clipboard | npx tsx scripts/pepper-fingerprint.ts
Set-Clipboard -Value ' '
```
ควรได้ **8 ตัวอักษร** (ตัวเลข 0-9 และ a-f) บรรทัดเดียว · บรรทัดสุดท้ายล้างคลิปบอร์ด
☐ **H2.3** สำเนาที่ 2 — ออฟไลน์ (กระดาษ/USB เข้ารหัส): พิมพ์ลง Notepad → Ctrl+A, Ctrl+C → ปิด Notepad โดย**ไม่บันทึก** → รันคำสั่ง H2.2 ซ้ำ
☐ **H2.4** ผลที่ถูก: H2.1, H2.2, H2.3 เป็น **8 ตัวอักษรเดียวกันทั้งสามที่** → จดลงช่องโน้ตของรายการในตัวจัดการรหัสผ่าน (C2) พร้อมวันที่ซ้อม
  - ได้ข้อความ `ค่าที่ได้รับผิดรูปแบบ` = คัดลอกไม่ครบ/มีช่องว่างปน/ผิดตัวอักษร (สำเนากระดาษมักผิด `0/O`, `1/l/I`) → แก้สำเนานั้นแล้วทำใหม่ **ก่อนจะเชื่อสำเนานั้น**
  - ได้ 8 ตัวแต่**ไม่ตรง**กับหน้า super admin = ค่านี้ไม่ใช่ pepper ที่แอปใช้ (หรือสำเนาผิดหนึ่งตัวอักษร) → อย่าเอาไปใส่ Vercel → แจ้ง Lead
  - สคริปต์ไม่พิมพ์ pepper และรับค่าทาง stdin เท่านั้น — ถ้าเผลอพิมพ์ pepper ต่อท้ายคำสั่ง สคริปต์จะปฏิเสธ (แต่ค่าอาจค้างใน history ของ PowerShell → รัน `Clear-History` แล้วถือว่า pepper นั้นเสี่ยง ปรึกษา Lead เรื่องหมุน C9)

### H3 ซ้อมจริง "เมื่อ Vercel ลบ pepper ไปโดยไม่ได้ตั้งใจ" (ทำบน **preview** เท่านั้น — ไม่ทำบน production)
☐ **H3.1** Vercel → Settings → Environment Variables → ตัวแปร `PIN_PEPPER_V1` ของ **Preview** → ลบ (หรือแก้ค่าเป็นอย่างอื่น) → Redeploy preview
☐ **H3.2** เปิด `<url preview>/api/health` → ควรเห็น HTTP 503 และ `"pepper":{"ok":false,...}` · ลอง login บน preview → ข้อความ "ปิดปรับปรุงชั่วคราว" (ไม่ใช่ "PIN ผิด")
☐ **H3.3** ใส่ค่าเดิมกลับ → Redeploy → `/api/health` กลับเป็น 200 และ `pepper.ok:true` → login ได้ตามปกติ (ไม่มีใครถูกล็อก)
☐ **H3.4** (ไม่บังคับ) ซ้ำ H3.1 แต่ใส่ pepper **ค่าใหม่ที่ไม่ใช่ของเดิม** → health ต้องยังเป็น 503 (แอปจำ fingerprint ของค่าเดิมไว้ จึงไม่ยอมใช้ค่าผิด) → ใส่ค่าเดิมกลับ
หมายเหตุ: แอปจำ fingerprint ตอนมีการเรียกที่ต้องใช้ pepper ครั้งแรกหลัง deploy (เปิด `/api/health` ก็นับ) — ก่อนเปิด health บน preview อย่างน้อย 1 ครั้ง H3.4 จะผ่านเป็น 200 ได้ (ไม่ใช่ความผิดปกติ)

### H4 กู้ฉุกเฉิน — pepper หายครบทุกสำเนา (ใช้ `scripts/admin-reset-pin.ts` — ใช้ครั้งสุดท้ายเท่านั้น)
**ก่อนเริ่ม ต้องครบทุกข้อ:** ☐ ค้นตัวจัดการรหัสผ่านแล้วไม่มี ☐ ค้นสำเนาออฟไลน์แล้วไม่มี ☐ ลองใส่ค่าเดิมใน Vercel ตาม G7 ข้อ 1 ไม่สำเร็จ ☐ แจ้ง Lead แล้ว
สิ่งที่ต้องยอมรับ: ผู้ใช้ทุกคนที่ PIN ถูก hash ด้วย pepper เดิมจะ**ล็อกอินด้วย PIN เดิมไม่ได้อีก** ต้องใช้ flow "ลืม PIN" ที่ super admin อนุมัติ (ADR 0002 §5) · ข้อมูลอื่น (กลุ่ม ปฏิทิน) ไม่หาย

☐ **H4.1** สร้าง pepper **ค่าใหม่** เป็นเวอร์ชันถัดไป (C1–C4 แต่ตั้งชื่อ `PIN_PEPPER_V2`) · ใน Vercel (Production): เพิ่ม `PIN_PEPPER_V2` = ค่าใหม่, ตั้ง `PIN_PEPPER_CURRENT_VERSION` = `2`, **ลบ** `PIN_PEPPER_V1` (ค่าเดิมใช้ไม่ได้อยู่แล้ว ถ้าปล่อยไว้ผิดค่าแอปจะ fail closed) → Redeploy → `/api/health`: `pepper.currentVersion` = 2 · `pepper.ok` จะยัง **false** จนกว่าผู้ใช้เวอร์ชัน 1 จะ reset ครบ (เห็นได้ที่ `usersByVersion`) — ปกติในสถานการณ์นี้
☐ **H4.2** รันสคริปต์ใน PowerShell ในโฟลเดอร์ `maewmeet` (ค่าเชื่อมฐานอยู่ใน environment ของ PowerShell เท่านั้น — **ไม่ใส่เป็น argument** และ**ไม่ตั้ง** `PIN_PEPPER_*` ในหน้าต่างนี้):
```powershell
$env:TURSO_DATABASE_URL = "libsql://maewmeet-prod-xxxx.turso.io"     # URL จาก B3
$env:TURSO_AUTH_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host -AsSecureString 'วาง TURSO_AUTH_TOKEN ของ prod')).Password
npx tsx scripts/admin-reset-pin.ts --username <admin-username> --confirm-username <admin-username> --confirm-pepper-lost
Remove-Item Env:TURSO_AUTH_TOKEN, Env:TURSO_DATABASE_URL
```
(แทน `<admin-username>` ทั้งสองที่ด้วย username ของ super admin · ต้องพิมพ์ซ้ำสองที่ให้ตรงกัน และต้องมี `--confirm-pepper-lost` มิฉะนั้นสคริปต์**ไม่ทำอะไร**)
ผลที่ควรเห็น: บรรทัด `เปิดคำขอ reset แบบอนุมัติแล้วสำหรับบัญชี: ...`, เวลาหมดอายุ (24 ชม.), `ชื่อ cookie : __Host-mm_reset`, `ค่า cookie  : <ตัวอักษร a-z 2-7 ยาว ~52 ตัว>`
  - `ไม่ทำงาน: ... ไม่พบบัญชี super admin ...` = username ผิด หรือบัญชีนั้นยังไม่ได้ตั้ง `is_admin` (H1)
  - `ไม่ทำงาน: pepper ใน env ของเครื่องนี้ยังตรง ...` = ในหน้าต่าง PowerShell นี้มี `PIN_PEPPER_*` ค้างอยู่และยังตรงกับฐาน = pepper ไม่ได้หาย → กลับ G7 ข้อ 1
  - สคริปต์**ไม่พิมพ์ PIN ไม่พิมพ์ pepper ไม่พิมพ์ TURSO_AUTH_TOKEN** · ค่า cookie ใช้ได้ **ครั้งเดียว ภายใน 24 ชม. กับเบราว์เซอร์ที่ใส่ค่านี้เท่านั้น** — อย่าส่งให้ใคร ปิดหน้าต่าง PowerShell เมื่อเสร็จ
☐ **H4.3** ใส่ cookie ในเบราว์เซอร์ (Chrome) ที่จะใช้ login: เปิดเว็บ production → กด **F12** → แท็บ **Console** → พิมพ์ (ใส่ค่าที่ได้จริงแทน `ค่า_cookie`):
```js
document.cookie = "__Host-mm_reset=ค่า_cookie; path=/; Secure"
```
(ถ้า Chrome ไม่ยอมให้วางข้อความ ให้พิมพ์ `allow pasting` กด Enter ก่อน) **(ตรวจกับหน้าจอจริง)** · ตรวจ: F12 → **Application → Storage → Cookies →** โดเมนของเรา ต้องเห็นแถวชื่อ `__Host-mm_reset` ที่ Path = `/` และ Secure ติ๊กอยู่ **(ตรวจกับหน้าจอจริง)**
☐ **H4.4** ในเบราว์เซอร์เดียวกันนี้ ไปหน้า login → username ของ boss + **PIN ชั่วคราวของ flow "ลืม PIN"** (PIN `123456` ตาม ADR 0002 §5 — ใช้ได้เฉพาะเครื่องที่มี cookie จาก H4.3 เท่านั้น) → ระบบพาไปหน้า **ตั้ง PIN ใหม่** → ตั้ง PIN ใหม่ที่ไม่ใช่ `123456` · PIN ใหม่ถูก hash ด้วย pepper V2
☐ **H4.5** เข้า `/admin/pin-resets` → ผู้ใช้อื่นกด "ลืม PIN" ตามปกติ แล้ว boss อนุมัติทีละคน (ผู้ใช้ที่ยังไม่ขอ จะเห็นข้อความปิดปรับปรุงจนกว่าจะขอ reset) → `usersByVersion` ใน `/api/health` ของเวอร์ชัน 1 ค่อย ๆ เหลือ 0 → `pepper.ok` กลับเป็น `true`
☐ **H4.6** ทำ C2–C4 กับ `PIN_PEPPER_V2` (ตัวจัดการรหัสผ่าน + สำเนาออฟไลน์) **ก่อนปิดงาน** แล้วทำ H2 ซ้ำกับ V2
ถ้าผลไม่ตรงข้อใดข้างบน: หยุด อย่าลองซ้ำหลายรอบ (การรันสคริปต์ซ้ำจะออก cookie ใหม่และยกเลิกอันเก่า ไม่เป็นอันตรายแต่สับสน) แจ้ง Lead พร้อมข้อความที่เห็น (ไม่ต้องแนบค่า cookie)

---

## I. super admin และบัญชีผู้ใช้ (ตั้งแต่ R5)
> คำสั่ง `turso` รันใน WSL (A5) · แทน `maewmeet-prod` ด้วยชื่อฐานจริง · ข้อความที่ติด **(ตรวจกับหน้าจอจริง)** ยังไม่เคยกดตามจริงบนเครื่อง boss — ถ้าไม่ตรงให้หยุดถาม Lead
> R5 เพิ่มหน้า `/admin` (ผู้ใช้ · กลุ่ม · audit log) — งานประจำทำในหน้าเว็บได้หมด ส่วนนี้คือเรื่องที่**ตั้งใจไม่ให้ทำในแอป**

### I1 ตั้ง super admin (เพิ่ม/ถอน)
เหมือน H1 ทุกข้อ: ไม่มีหน้าเว็บหรือสคริปต์ใดยกใครเป็น super admin ได้ — ใช้ SQL บรรทัดเดียวหลังผู้นั้นสมัครบัญชีธรรมดาแล้ว
```bash
turso db shell maewmeet-prod "UPDATE user SET is_admin = 1 WHERE username_normalized = lower('ชื่อผู้ใช้') AND status = 'active';"
turso db shell maewmeet-prod "SELECT username, is_admin, status FROM user WHERE is_admin = 1;"
```
- ผลที่ควรเห็นจากคำสั่งที่สอง: มีเฉพาะชื่อที่ boss ตั้งใจ · มีผลทันที (แอปอ่านสิทธิ์จาก DB ทุก request) ไม่ต้องล็อกอินใหม่
- แนะนำให้มี super admin **อย่างน้อย 2 คน** (คนที่ไว้ใจ) — เพื่อให้ I2 ทำได้โดยไม่ต้องใช้ทางฉุกเฉิน
- ถอนสิทธิ์: เปลี่ยน `1` เป็น `0` · **ห้ามถอนคนสุดท้าย** (ระบบจะไม่มีใครอนุมัติ reset PIN ได้)
- super admin ระงับ (suspend) กันเองในแอปไม่ได้ และลบบัญชีตัวเองในแอปไม่ได้ (ตั้งใจ — ADR 0003 §R5)

### I2 super admin ลืม PIN
1. **มี super admin คนอื่น (ทางปกติ)**: คนที่ลืมกด "ลืม PIN" ที่ `/forgot` บนเครื่องของตัวเอง → super admin อีกคนอนุมัติที่ `/admin/pin-resets` (ยืนยันตัวตนนอกแอปก่อน) → ใช้ PIN `123456` บนเครื่องเดิมภายใน 24 ชม. → ตั้ง PIN ใหม่ — เหมือนผู้ใช้ทั่วไปทุกข้อ
2. **มี super admin คนเดียว (ทางฉุกเฉิน)**: ใช้ `scripts/admin-reset-pin.ts` ตาม **H4.2–H4.4** โดย**ข้าม H4.1** (pepper ไม่ได้หาย — ไม่ต้องสร้างค่าใหม่ ไม่แตะ Vercel)
   - หน้าต่าง PowerShell นั้นต้อง**ไม่มี** `PIN_PEPPER_*` (สคริปต์ปฏิเสธถ้า pepper ในเครื่องตรงกับฐาน — กันการใช้ผิดที่) · แฟลก `--confirm-pepper-lost` ยังต้องใส่ (ความหมายจริง = "ยอมรับว่าใช้ทางฉุกเฉิน")
   - ผล: PIN เดิมของบัญชีนั้นใช้ไม่ได้ทันที ได้ cookie ผูกเครื่อง 24 ชม. → login ด้วย `123456` บนเครื่องที่ใส่ cookie → ตั้ง PIN ใหม่ · ผู้ใช้คนอื่นไม่โดนผลกระทบ · มีแถว `script.adminResetPin` ใน audit log
   - หลังกู้: ทำ I1 เพิ่ม super admin คนที่สองไว้ จะได้ไม่ต้องใช้ทางนี้อีก

### I3 ลบบัญชีด้วยมือ (OPS — ใช้เมื่อผู้ใช้ลบเองในแอปไม่ได้เท่านั้น)
ทางปกติคือผู้ใช้ลบเองที่แท็บ "ฉัน" → "ลบบัญชี" (ต้องใส่ PIN · ถ้าเป็นผู้ดูแลกลุ่มต้องโอนก่อน) · ทำด้วยมือเฉพาะกรณีเหล่านี้:
- **ลบบัญชี super admin**: ทำ I1 ถอน `is_admin` ของบัญชีนั้นก่อน (ต้องเหลือ super admin อย่างน้อย 1 คน) แล้วให้เจ้าของลบเองในแอป — **ไม่ต้องใช้ SQL ข้างล่าง**
- **เจ้าของขอให้ลบแต่เข้าแอปไม่ได้** (ลืม PIN และไม่อยากกู้): ยืนยันตัวตนนอกแอปก่อน แล้วทำขั้นตอนด้านล่าง
- **บัญชีที่ต้องเอาออกเพราะใช้ผิด**: ใช้ "ระงับ" ที่ `/admin/users` ก่อนเสมอ (ย้อนได้) · ลบด้วยมือเฉพาะเมื่อ boss ตัดสินแล้ว

☐ **I3.1** หา id และตรวจว่าไม่ได้เป็นผู้ดูแลกลุ่มใด (ต้องได้ **0 แถว** จากคำสั่งที่สอง — ถ้าไม่ใช่ ให้โอนผู้ดูแลกลุ่มนั้นที่ `/admin/groups` → กลุ่ม → "โอนความเป็นผู้ดูแล" ก่อน):
```bash
turso db shell maewmeet-prod "SELECT id, username, status, is_admin FROM user WHERE username_normalized = lower('ชื่อผู้ใช้');"
turso db shell maewmeet-prod "SELECT g.id, g.name FROM group_member gm JOIN groups g ON g.id = gm.group_id WHERE gm.user_id = 'USER_ID' AND gm.role = 'admin' AND g.deleted_at IS NULL;"
```
ต้องเห็น `status` = `active` หรือ `suspended` (บัญชีที่ระงับไว้ลบได้เลย ไม่ต้องยกเลิกระงับก่อน) และ `is_admin = 0` (ถ้า `is_admin = 1` → ทางแรกของ I3 แทน)

☐ **I3.2** สร้างไฟล์ `delete-user.sql` ในเครื่อง (แทน `USER_ID` **ทุกที่** ด้วย id จาก I3.1 — ใน editor ใช้ Find/Replace) — ทำแบบเดียวกับ `POST /api/me/delete` ทุกข้อ (`src/lib/data/repos/account.ts`) ในธุรกรรมเดียว · รันซ้ำได้ไม่เกิดผลซ้ำ (id ของแถว audit ต้องเป็นรูป UUID — cursor ของหน้า audit ตรวจรูปนี้) · ทดสอบแล้วด้วย `tests/ops/manual-delete-sql.test.ts`:
```sql
BEGIN;
-- 1) ด่าน: ลบได้เฉพาะบัญชี active หรือถูกระงับ · ไม่ใช่ super admin · ไม่ถือผู้ดูแลกลุ่มที่ยังอยู่ (ไม่ตรง = ไม่มีอะไรเปลี่ยน ทุกคำสั่งข้างล่างไม่ได้แถว)
DELETE FROM login_throttle WHERE key = 'u:' || (SELECT username_normalized FROM user WHERE id = 'USER_ID' AND status IN ('active', 'suspended') AND is_admin = 0
   AND NOT EXISTS (SELECT 1 FROM group_member gm JOIN groups g ON g.id = gm.group_id WHERE gm.user_id = 'USER_ID' AND gm.role = 'admin' AND g.deleted_at IS NULL));
UPDATE user SET status = 'deleted', deleted_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000, updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000,
       pin_hash = NULL, must_change_pin = 0, display_name = '', line_user_id = NULL,
       username = 'deleted-' || id, username_normalized = 'deleted-' || id
 WHERE id = 'USER_ID' AND status IN ('active', 'suspended') AND is_admin = 0
   AND NOT EXISTS (SELECT 1 FROM group_member gm JOIN groups g ON g.id = gm.group_id WHERE gm.user_id = 'USER_ID' AND gm.role = 'admin' AND g.deleted_at IS NULL);
-- 2) ร่องรอย (ทุกคำสั่งทำเฉพาะเมื่อขั้น 1 สำเร็จ)
UPDATE notification SET params = json_set(params, '$.inviterName', '')
 WHERE kind = 'group.invite.received' AND user_id <> 'USER_ID' AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted')
   AND json_extract(params, '$.inviteId') IN (SELECT id FROM group_invite WHERE created_by = 'USER_ID');
UPDATE notification SET params = json_set(params, '$.inviteeName', '')
 WHERE kind IN ('group.invite.accepted', 'group.invite.declined') AND user_id <> 'USER_ID' AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted')
   AND json_extract(params, '$.inviteId') IN (SELECT id FROM group_invite WHERE invitee_user_id = 'USER_ID');
DELETE FROM session WHERE user_id = 'USER_ID' AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted');
DELETE FROM group_member WHERE user_id = 'USER_ID' AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted');
DELETE FROM busy_block WHERE user_id = 'USER_ID' AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted');
DELETE FROM busy_routine_skip WHERE routine_id IN (SELECT id FROM busy_routine WHERE user_id = 'USER_ID') AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted');
DELETE FROM busy_routine WHERE user_id = 'USER_ID' AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted');
DELETE FROM appointment_rsvp WHERE user_id = 'USER_ID' AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted');
DELETE FROM notification_outbox WHERE user_id = 'USER_ID' AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted');
DELETE FROM line_link_code WHERE user_id = 'USER_ID' AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted');
DELETE FROM notification WHERE user_id = 'USER_ID' AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted');
UPDATE group_invite SET status = 'revoked', revoked_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000, revoked_by = 'USER_ID'
 WHERE created_by = 'USER_ID' AND status = 'active' AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted');
UPDATE group_invite SET status = 'declined' WHERE invitee_user_id = 'USER_ID' AND kind = 'direct' AND status = 'active' AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted');
UPDATE pin_reset_request SET status = 'cancelled' WHERE user_id = 'USER_ID' AND status IN ('pending', 'approved') AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted');
UPDATE pin_reset_request SET requester_ua = NULL, requester_country = NULL WHERE user_id = 'USER_ID' AND EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted');
INSERT INTO audit_log (id, actor_id, action, target_type, target_id, group_id, meta, created_at)
 SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + abs(random()) % 4, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))), NULL, 'user.delete', 'user', 'USER_ID', NULL, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000
  WHERE EXISTS (SELECT 1 FROM user WHERE id = 'USER_ID' AND status = 'deleted') AND NOT EXISTS (SELECT 1 FROM audit_log WHERE action = 'user.delete' AND target_id = 'USER_ID');
COMMIT;
```
☐ **I3.3** รัน: `turso db shell maewmeet-prod < delete-user.sql` → ผลที่ควรเห็น: จบเงียบ ๆ ไม่มี error (ถ้ามี error ธุรกรรมจะไม่ถูกบันทึก — อ่านข้อความ แล้วแจ้ง Lead อย่าแก้สุ่ม) · ลบไฟล์ `delete-user.sql` ทิ้ง
☐ **I3.4** ตรวจ: `turso db shell maewmeet-prod "SELECT username, status, display_name, pin_hash IS NULL FROM user WHERE id = 'USER_ID';"` ต้องได้ `deleted-<id> | deleted | (ว่าง) | 1` · ใน `/admin/audit` กรอง "รหัสเป้าหมาย" = USER_ID ต้องเห็น "ลบบัญชีตัวเอง" โดยผู้ทำ = "ระบบ"
- สิ่งที่ยังอยู่ (เหมือนลบในแอป): นัดที่ผู้นั้นสร้าง (ผู้สร้างแสดงเป็น "บัญชีที่ถูกลบ") · audit log เดิม · แถว `user` ที่ไม่มีชื่อ/PIN · **ไม่มีการกู้คืน** (บัญชี) · กลุ่มที่ลบเก็บ 30 วันแล้วกู้/ลบถาวร ดูส่วน K

## J. LINE OA — แจ้งเตือนก่อนนัด (R10)
อ้างอิง R10_CONTRACT §1.5, §2, §8 · ถ้าไม่ใส่ env ทั้งสองตัว = ช่องทาง LINE ปิดเงียบ กระดิ่งในแอปยังทำงานปกติ

### J1 ตั้งค่า LINE (boss ทำ main บอกทีละขั้น)
**ลำดับ:** J1.1 ทำ **ก่อน merge** · J1.2–J1.5 ทำ **หลัง merge** (merge แล้ว Vercel deploy ทันที โค้ดใหม่ต้องมีคอลัมน์ `appointment.scheduled_at` ในฐานแล้ว ไม่งั้น production พัง)

☐ **J1.1 (ก่อน merge)** รัน migration `0004` กับฐาน **preview (`maewmeet-preview`) ก่อน แล้วค่อย prod (`maewmeet-prod`)** ด้วยคำสั่งแบบ B6 (เปลี่ยน URL/token เป็นของแต่ละฐาน) · ตรวจว่าจบไม่มี error และมีตาราง `appointment_reminder`, `line_link_code` กับคอลัมน์ `scheduled_at` · migration เพิ่มอย่างเดียว โค้ดรุ่นเก่ายังใช้ฐานนี้ได้
☐ **J1.2 (หลัง merge)** LINE Developers Console → Provider `maewmeet` → Messaging API channel → ออก **Channel access token (long-lived)** · เก็บใน Bitwarden ทันที · **ห้ามส่งในแชท/ภาพหน้าจอ** (Channel secret อยู่แท็บ Basic settings)
☐ **J1.3 (หลัง merge)** Vercel → Settings → Environment Variables → เพิ่ม `LINE_MESSAGING_ACCESS_TOKEN` และ `LINE_MESSAGING_CHANNEL_SECRET` เป็น **Secret** เลือก environment **Production เท่านั้น** (Preview ไม่ติ๊ก) → **Redeploy** production
☐ **J1.4 (หลัง merge)** LINE Console → Messaging API → Webhook URL = `https://maewmeet.vercel.app/api/line/webhook` → กด **Verify** (ควรขึ้น Success) → เปิด **Use webhook**
☐ **J1.5 (หลัง merge)** ทดสอบ (R10-11): `/me` → เชื่อมต่อ LINE → ส่งโค้ดในแชท OA → ได้ข้อความยืนยัน → สร้างนัดที่ตอบ "ไป" แล้วรอเตือน → ต้องได้ 1 ครั้ง ไม่ซ้ำ · ค่อยชวนเพื่อน
- แผนฟรีส่งได้ 300 ข้อความ/เดือน เกินแล้วส่งไม่ได้ (กระดิ่งยังทำงาน) · ข้อความตอบกลับ (reply) ตอนเชื่อมบัญชีไม่กินโควตา

### J2 ตรวจว่า Schedules ทำงาน
Schedule ชื่อ `reminders` อยู่ใน `vercel.json` ทุก 15 นาที (เวลา `Asia/Bangkok`) เรียก `GET /api/cron/reminders` พร้อม `Authorization: Bearer <CRON_SECRET>` · `/api/cron/daily` เดิมยังเป็น Cron Job (`crons`) ไม่เปลี่ยน
☐ **J2.1** Vercel → Project → **Schedules** → ต้องเห็น `reminders` สถานะ Active (Production) · แถบ Cron Jobs ยังเห็น `/api/cron/daily`
☐ **J2.2** เลือก `reminders` → ดู **execution history**: ต้องมีรอบใหม่ทุก ~15 นาที (เหลื่อมได้ในกรอบ jitter 15 นาทีบน Hobby) และสถานะ 200
☐ **J2.3** ทดสอบทันที: ปุ่ม **Run Schedule** หรือ `vercel schedules invoke reminders` (นับ 1 รอบในโควตา) · ได้ 401 = `CRON_SECRET` ของ deployment นั้นไม่ตรง → Redeploy (Vercel ส่งค่า `CRON_SECRET` ของ deployment ปัจจุบัน)
☐ **J2.4** โควตา: ~2,900 รอบ/เดือนจากเพดาน Hobby 5,000 รอบ/เดือน (รันด้วยมือก็นับ) · ถ้าเกิน Vercel จะบล็อกจนรอบบิลถัดไป
- Preview: schedule บน branch preview เริ่มต้น **Inactive** (ไม่รันเอง) · ถ้าจะทดสอบให้ Enable ชั่วคราวใน Schedules แล้วปิดหลังทดสอบ · preview ไม่มี LINE env จึงไม่ส่งถึงคนจริงอยู่แล้ว
- Schedules ยังเป็น beta ถ้าไม่ทำงาน → แจ้ง main เพื่อเปลี่ยนไปใช้ cron-job.org เรียก endpoint เดิม (ไม่ต้องแก้ endpoint)

## K. เก็บกลุ่มที่ลบ 30 วัน · กู้คืน · ลบถาวรอัตโนมัติ (R17)
อ้างอิง R17_CONTRACT · โค้ด `src/lib/data/group-retention.ts` (กติกาเวลา ที่เดียว) · ไม่มี migration ในรอบนี้ · ไม่มี env ใหม่ · ไม่เพิ่ม cron (ใช้ cron รายวันเดิม)

### K1 นโยบาย retention
| อะไร | เก็บนานเท่าไร | กู้ได้ไหม |
|---|---|---|
| **กลุ่ม**ที่ลบ (soft delete, `groups.deleted_at`) | **30 วัน** นับจากวันลบ | super admin กู้ได้ภายใน 30 วัน · เกินแล้วถูกลบถาวรโดย cron รายวัน |
| **บัญชี**ที่ผู้ใช้ลบเอง | **ไม่เก็บ** — ล้างข้อมูลส่วนตัวทันทีที่ยืนยัน (PIN, ชื่อ, username, LINE, session, สมาชิกภาพ, busy, routine, RSVP, แจ้งเตือน) เหลือแถว `user` ว่างๆ (status `deleted`) ไว้ให้ FK ของนัด/audit | **ไม่ได้** แม้แต่ super admin (I3) |
| audit log | คงเดิม (ไม่เปลี่ยนใน R17) | — |

- ลบบัญชีในแอปต้องพิมพ์ชื่อผู้ใช้ของตัวเองให้ตรง + ใส่ PIN: `POST /api/me/delete` รับ `confirmUsername` (ไม่ส่ง/ไม่ตรง = 400 `VALIDATION` ก่อนตรวจ PIN และไม่นับเป็น PIN ผิด) · เรียก API ตรงต้องส่งฟิลด์นี้ด้วย
- **B2 — กลุ่มที่ลบไปก่อนออกรุ่น R17:** นับ 30 วันจาก `GROUP_RETENTION_START_DATE` (ไม่ใช่วันที่ลบจริง) · เวลานับ = `max(deleted_at, START)` + 30 วัน · จึงไม่มีกลุ่มเก่าถูกลบถาวรทันทีวันแรก · ค่าอยู่ใน `src/lib/data/group-retention.ts` ตอนนี้ = `'2026-12-01'` (00:00 Asia/Bangkok) ซึ่งเป็นวัน**ช้ากว่า**วันออกรุ่นที่คาดไว้ = เก็บนานขึ้น ไม่สั้นลง
- **ถ้าออกรุ่นหลัง 2026-12-01 ต้องเลื่อน `GROUP_RETENTION_START_DATE` ให้เป็นวันออกรุ่นจริง "ก่อน merge"** — ถ้าไม่เลื่อน กลุ่มเก่าที่ลบไว้ก่อนหน้านั้นจะถึงกำหนดลบถาวรเร็วกว่าที่ผู้ใช้ได้รับแจ้ง (กู้ไม่ได้อีก) · ขอให้ main/boss เช็กค่านี้ทุกครั้งที่ตั้งวันออกรุ่น

### K2 cron รายวันลบกลุ่มถาวร
`GET /api/cron/daily` (cron เดิม ส่วน E/J) เรียก `runDailyMaintenance` — หลังเก็บกวาดเดิมแล้วลบกลุ่มที่ถึงกำหนด:
- ทำเป็นชุด: **ไม่เกิน 25 กลุ่มต่อรอบ** (`GROUP_PURGE_BATCH`) · เหลือค้างไปรอบถัดไป · หนึ่งธุรกรรมเขียนต่อกลุ่ม (ล้มกลางทางไม่ทำให้งานอื่นหาย)
- ตอบกลับมีฟิลด์ใหม่ `purgedGroups`: `{ "groups": <จำนวนที่ลบรอบนี้>, "failed": <จำนวนกลุ่มที่ลบไม่สำเร็จรอบนี้>, "remaining": <true ถ้ายังมีกลุ่มถึงกำหนดค้าง หรืออ่านรายการไม่ได้> }` (ฟิลด์เดิม `heartbeat`, `cleaned` ไม่เปลี่ยน)
- audit `group.purge` ต่อกลุ่ม (ผู้ทำ = ระบบ) เก็บแค่ **id กลุ่ม + จำนวนแถวที่ลบ** (members, invites, appointments, rsvps, reminders, notifications, outbox) — ไม่เก็บชื่อกลุ่มหรือข้อความผู้ใช้ · ดูได้ที่ `/admin/audit` (ป้ายไทย/อังกฤษมีแล้ว)
- **ที่ลบ:** แถวกลุ่ม · สมาชิก · คำเชิญ · นัดทั้งหมด + RSVP + ตัวเตือนนัด · แจ้งเตือนในกระดิ่งและคิว LINE (outbox) ที่อ้างกลุ่มนั้น
- **ที่เก็บไว้:** `audit_log` (รวมแถว `group.delete`/`group.restore`/`group.purge` ที่อ้าง id กลุ่ม — มีแค่ id/enum ไม่มีชื่อกลุ่ม) · แถว `user` ของสมาชิก · `rate_limit_bucket` ที่คีย์มี id กลุ่ม (cron ลบเองภายใน 2 วัน)
- **ถ้า `failed` > 0:** ค้น Vercel log ด้วย `[cron] group.purge failed <groupId> <CODE>` (log เฉพาะ id กลุ่มกับรหัส error ไม่มีชื่อกลุ่ม/ข้อมูลคน) · กลุ่มนั้น**ยังอยู่ครบ** (rollback ทั้งกลุ่ม) และกลุ่มอื่นในชุดทำต่อได้ · cron ลองใหม่เองทุกวัน · **กลุ่มเดียวกันล้มหลายวันติด → ตรวจกลุ่มนั้นด้วยมือ** (อ่านรหัส error แล้วแจ้ง Lead อย่าลบด้วย SQL สุ่ม)
- `[cron] group.purge failed list <CODE>` (ตำแหน่ง groupId เป็นคำว่า `list`) = รอบนั้นอ่านรายการกลุ่มที่ถึงกำหนดไม่ได้ · ไม่มีกลุ่มถูกลบ `remaining` เป็น true · ลองใหม่รอบถัดไป
- แถวแจ้งเตือน/คิว LINE ที่ JSON เสีย (malformed) ถูกข้ามตอนลบกลุ่ม ไม่ทำให้ลบกลุ่มล้ม · แถวเหล่านั้นหมดอายุเองด้วยการเก็บกวาดปกติ 90 วัน
- รันซ้ำได้ (กลุ่มที่ลบแล้วไม่อยู่ในรายการอีก) · ถ้าถูกกู้คืนระหว่างรัน ฝั่งที่เขียนก่อนชนะ (กู้ก่อน = ไม่ถูกลบ)
- ตรวจ: ดู JSON ที่ cron ตอบใน Vercel → Logs หรือรัน cron ด้วยมือด้วย `CRON_SECRET` ตาม F/J2 แล้วดู `purgedGroups` · ตรวจแถวที่ถึงกำหนดค้าง: `turso db shell maewmeet-prod "SELECT id, deleted_at FROM groups WHERE deleted_at IS NOT NULL ORDER BY deleted_at LIMIT 20;"` (ไม่ลบด้วยมือ — ปล่อยให้ cron)

### K3 super admin กู้กลุ่ม
**ในแอป (ทางปกติ):** `/admin/groups` → ตัวกรอง "ลบแล้ว" → แถวกลุ่มแสดง "จะลบถาวรในอีก N วัน" → ปุ่ม "กู้คืน" → ยืนยัน · หรือเข้าหน้ารายละเอียดกลุ่มแล้วกดกู้คืนที่นั่น
- ผลเมื่อกู้: ล้าง `deleted_at` → สมาชิก นัด คำเชิญเดิมกลับมาทั้งหมด · audit `group.restore` · สมาชิกที่บัญชี active ทุกคน (ยกเว้นผู้กด) ได้แจ้งเตือนในกระดิ่ง "กลุ่ม X ถูกกู้คืนแล้ว" (ไม่ส่ง LINE · ไม่แสดงชื่อ super admin ใช้ "ผู้ดูแลระบบ")

**API:** `POST /api/admin/groups/:gid/restore` (super admin เท่านั้น ตรวจที่เซิร์ฟเวอร์ · ไม่มี body)
| ผล | ความหมาย |
|---|---|
| 200 `{ group: { id, restored: true, changed: true } }` | กู้แล้ว |
| 200 ... `changed: false` | กลุ่มไม่ได้ลบอยู่ (กดซ้ำ/มีคนกู้ไปก่อน) — ไม่ audit ไม่แจ้ง |
| 403 `FORBIDDEN` | ไม่ใช่ super admin (เหมือน route `/api/admin/*` ทุกตัว) |
| 404 `NOT_FOUND` | ไม่มีกลุ่มนี้ หรือถูกลบถาวรไปแล้ว (กู้ไม่ได้อีก) |
| 409 `CONFLICT` + `reason: "RETENTION_EXPIRED"` | เกิน 30 วันแล้วแต่ cron ยังไม่ได้ลบ — กู้ไม่ได้ |
| 409 `CONFLICT` + `reason: "NO_ACTIVE_ADMIN"` | กลุ่มไม่เหลือผู้ดูแลที่บัญชี active (เช่นถูกลบ/ระงับหมด) — กู้ไม่ได้ ต้องแก้เรื่องผู้ดูแลก่อน |
| 429 `RATE_LIMITED` + `Retry-After` | เขียนเกินเพดาน (ด้านล่าง) |

- **rate limit:** ถัง `admin:write` (60 ครั้ง/10 นาที/ผู้ใช้) ที่เดิมใช้กับการเขียนของหน้า admin ตอนนี้ **ครอบคลุมการกู้คืนด้วย** · ไม่มีถังใหม่
- ไม่มีวิธีกู้ด้วย SQL ทางการ — ใช้ปุ่ม/API เท่านั้น (เงื่อนไข 30 วัน/มี admin ตรวจในคำสั่งเดียว ทำด้วยมือเสี่ยงข้ามเงื่อนไข) · ปัญหาที่กู้ไม่ได้และควรกู้ → แจ้ง Lead

### K4 ข้อควรรู้หลังกู้คืน และเรื่องที่ตัดสินแล้วว่าไม่แก้ (R18 D2/D3)
**ก่อนกดกู้คืน super admin ควรรู้ 2 ข้อ** (security-r17 Info 1–2):
- **เพดานกลุ่มต่อผู้สร้างอาจเกินได้:** เพดาน `groupsCreatedPerUser` (และเพดานคำเชิญค้างต่อผู้ถูกเชิญ) นับเฉพาะกลุ่มที่ยังไม่ถูกลบ · ผู้ใช้ที่สร้างครบเพดาน ลบ 1 สร้างใหม่ 1 แล้ว super admin กู้กลุ่มเดิม จะมีกลุ่มเกินเพดาน 1 กลุ่ม · ทำได้เฉพาะ super admin ไม่ใช่ช่องยกระดับสิทธิ์ · ยอมรับได้ (ไม่ต้องทำอะไร ผู้ใช้แค่สร้างกลุ่มใหม่เพิ่มไม่ได้จนกว่าจะต่ำกว่าเพดาน)
- **โค้ดเชิญที่ยังไม่หมดอายุใช้ได้อีก:** คำเชิญเดิมกลับมาพร้อมกลุ่มโดยตั้งใจ (R17 G1) · โค้ดอายุ 7 วัน จึงมีผลเมื่อกู้ภายใน 7 วันหลังสร้างโค้ด · **ถ้ากลุ่มถูกลบเพราะโค้ดเชิญรั่ว ให้ผู้ดูแลกลุ่มเพิกถอนโค้ดเองหลังกู้** (หน้าตั้งค่ากลุ่ม → คำเชิญ) · กล่องยืนยันกู้คืนของ super admin บอกข้อนี้แล้ว (R18 D2)

**ตัดสินแล้ว ไม่แก้ (บันทึก 2026-11-20 ตาม R18 D3):**
| ข้อ | เรื่อง | เหตุผลที่ไม่แก้ |
|---|---|---|
| security-r17 Info 3 | purge ลบแถว outbox ที่ส่งแล้ว ตัวนับ OA รายเดือนอาจลดได้ | เกิดได้เฉพาะเดือน 31 วันที่ลบกลุ่มวันที่ 1 แล้ว purge วันที่ 31 · คลาดได้ไม่กี่ข้อความ เพดาน 300 ยังเป็นเพดานนุ่ม · แก้ต้องเก็บแถวไว้นานขึ้น ซึ่งขัดนโยบายลบถาวร |
| security-r17 Info 4 | `json_extract` สแกนทั้งตารางต่อกลุ่ม (ไม่มี index) | ≤ 25 กลุ่มต่อวัน บนข้อมูลขนาดปัจจุบันที่เล็ก · เพิ่ม index ต้องมี migration และ index บน JSON ไม่คุ้ม · ถ้าตารางโตจน cron ช้า ให้วัด `EXPLAIN` แล้วค่อยพิจารณา (ADR 0015) |
| security-r16 Info 2 | rate limit `api:read` เป็น fixed window + ทางลัดไม่แชร์ข้าม instance | เป็นเรื่องโหลด ไม่ใช่สิทธิ์ · ช่วงรอยต่อหน้าต่างยิงได้ราว 2 เท่า (≈1,200 ใน 2 นาที) ไม่เกินเพดานที่ DB รับได้ · sliding window ซับซ้อนกว่าที่คุ้มกับผู้ใช้ระดับนี้ |
| security-r16 Info 3 | หน้า Server Component อ่านข้อมูลโดยไม่นับ `api:read` | ตั้งใจและบันทึกใน ARCHITECTURE ข้อ 11 · หน้าเหล่านี้ต้องมี session และตรวจสิทธิ์ที่เซิร์ฟเวอร์เหมือนกัน · contract H3 กำหนดที่ `route.ts` เท่านั้น |
| security-r16 Info 4 | ถอด `is_admin` ของ SA ด้วย SQL ขณะคำเชิญค้าง ชื่อใน `/api/me/invites` กลับเป็นชื่อจริง | เกิดได้เฉพาะงาน ops ด้วยมือ ภายใน 7 วัน ผลกระทบต่ำ · ถ้าจะถอด `is_admin` ให้รอคำเชิญของคนนั้นหมดอายุ หรือเพิกถอนก่อน |

## L. Web Push — แจ้งเตือนบนมือถือ (ADR 0018)
อ้างอิง `docs/contracts/WEB_PUSH_CONTRACT.md` · ถ้าไม่ตั้ง env VAPID ทั้ง 3 ตัว = ช่องทาง Web Push ปิดเงียบ (กระดิ่ง/LINE ทำงานปกติ · `/api/health` แสดง `push:false`) · ตั้งไม่ครบ 3 ตัว หรือรูปผิด = **แอปบูตล้ม** (ทุก URL 500 → G1)

### L1 ตั้งค่า (boss ทำ main บอกทีละขั้น)
**ลำดับ (ตาม WEB_PUSH_CONTRACT §3/§6):** L1.1–L1.4 ทำ **ก่อน merge ทั้งหมด** · L1.5 merge · L1.6 ตรวจหลัง deploy
☐ **L1.1 (ก่อน merge)** สร้างคู่คีย์บนเครื่อง boss **แยก 2 คู่ — Preview 1 คู่ และ Production อีก 1 คู่** (รันคำสั่งสองครั้ง):
```powershell
npx web-push generate-vapid-keys
```
  ได้ Public Key กับ Private Key (base64url) · เก็บทั้งคู่ใน Bitwarden ทันที · **ห้ามส่งในแชท/ภาพหน้าจอ/PR** (Public Key ไม่ลับแต่ต้องคู่กับ Private Key) · แล้ว Vercel → Settings → Environment Variables ตั้ง 3 ตัวนี้ให้ environment **Preview** (ด้วยคู่ Preview) — ตัวแปร Production ตั้งที่ L1.4:
  - `VAPID_PUBLIC_KEY` = Public Key (Type Config ได้)
  - `VAPID_PRIVATE_KEY` = Private Key (**Type Secret**)
  - `VAPID_SUBJECT` = `https://maewmeet.vercel.app` (ไม่ใช้อีเมลส่วนตัว · ต้องเป็น `https:` ที่ไม่ใช่ localhost หรือ `mailto:`)
☐ **L1.2 (ก่อน merge)** รัน migration `0008` (ตาราง `push_subscription` + คอลัมน์ `outbox.push_subscription_id` + `user.push_preview`) กับฐาน **preview (`maewmeet-preview`)** ด้วยคำสั่งแบบ B6 (เปลี่ยน URL/token เป็นของฐาน preview) · ตรวจว่าจบไม่มี error · migration เพิ่มอย่างเดียว โค้ดรุ่นเก่ายังใช้ฐานนี้ได้ · แล้ว Redeploy preview ของ branch นี้
☐ **L1.3 (ก่อน merge · D7)** ทดสอบบนมือถือจริงที่ **preview deployment**: เปิดแอปที่ติดตั้งบนหน้าจอหลัก (iOS ต้อง Add to Home Screen ก่อน) → `/me` → เปิดแจ้งเตือนบนเครื่องนี้ → กดทดสอบ → ต้องได้การแจ้งเตือน · ล็อกจอแล้วสร้างนัดจากอีกบัญชี → ต้องเด้ง → แตะแล้วเปิดหน้านัด · logout แล้วต้องไม่เด้ง · ผ่านแล้วค่อยไปต่อ
☐ **L1.4 (ก่อน merge)** ตั้ง env 3 ตัวเดิมให้ environment **Production** ด้วยคู่คีย์ **Production** (คนละคู่กับ Preview) · รัน migration `0008` กับฐาน **prod (`maewmeet-prod`)** ด้วยคำสั่งแบบ B6 (เปลี่ยน URL/token เป็นของ prod) · ตรวจว่าจบไม่มี error · แล้วจึงบอก main ว่าพร้อม merge
☐ **L1.5** boss ตรวจและกด Merge เอง (Vercel deploy production อัตโนมัติ)
☐ **L1.6 (ตรวจหลัง deploy)** เปิด `https://maewmeet.vercel.app/api/health` ต้องได้ `ok:true` และ `"push":true` (ถ้าได้ 500 ทุกหน้า = env ไม่ครบ/รูปผิด → ดู log ของ Vercel หาชื่อตัวแปรที่แจ้ง · G1 · แก้แล้ว Redeploy) · ตรวจ header ของ service worker:
```powershell
(Invoke-WebRequest -Uri "https://maewmeet.vercel.app/sw.js" -Method Head -UseBasicParsing).Headers['Cache-Control']
```
  ต้องเห็น `no-cache, no-store, must-revalidate` · แล้วทดสอบบนมือถือบน production สั้น ๆ (เปิดแจ้งเตือน → กดทดสอบ → ได้การแจ้งเตือน)

### L2 หมุนคีย์ — เฉพาะเมื่อสงสัยว่า Private Key รั่ว
สร้างคู่ใหม่ (L1.1) → แทนค่า 3 ตัวใน Vercel → Redeploy · **ผลกระทบ:** การลงทะเบียนเครื่องเก่าทั้งหมดใช้ไม่ได้ (ผูกกับคีย์เดิม) — แอปลงทะเบียนใหม่ให้เองตอนผู้ใช้เปิดแอปครั้งถัดไป (ไม่ต้องทำอะไร) · ระหว่างนั้นเครื่องที่ยังไม่เปิดแอปจะไม่ได้ push (กระดิ่งในแอปยังทำงาน) · ไม่หมุนตามรอบเวลา

### L3 ปิดฉุกเฉิน
ลบ env `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` **ทั้ง 3 ตัว** ใน Vercel แล้ว **Redeploy** → ช่องทางปิดเงียบ (`push:false`) · ลบแค่บางตัว = บูตล้ม (ห้าม) · ข้อมูลการลงทะเบียนเดิมในฐานยังอยู่ ตั้ง env กลับแล้วใช้ต่อได้ (ถ้าคีย์คู่เดิม)

## ดูแลหลังปิดโปรเจกต์ (v1.0 · R18 §6)
หลัง v1.0.0 ทีม agent ไม่ได้ทำงานต่อเนื่อง — ระบบอยู่ได้ด้วยตัวเองเป็นส่วนใหญ่ บทนี้บอกว่า **boss** ต้องทำอะไรและเมื่อไหร่ (agent ช่วยเมื่อ boss เปิดรอบใหม่) · กติกาเดิมยังใช้: ทุกอย่างเข้า `main` ผ่าน PR ที่ boss กด Merge เอง · ความลับอยู่ใน env/ตัวจัดการรหัสผ่านเท่านั้น

| ความถี่ | ทำอะไร | ทำอย่างไร | ถ้าผิดปกติ |
|---|---|---|---|
| **ทุกวัน (อัตโนมัติ — boss แค่ดูอีเมล)** | keepalive + heartbeat: GitHub Actions `keepalive` ทุก 12 ชม. ยิง `/api/cron/heartbeat` แล้วตรวจ `/api/health` · cron รายวันของ Vercel (`/api/cron/daily` · `vercel.json`) ทำความสะอาด เตือนก่อนนัด ลบกลุ่ม/คำเชิญที่เกิน 30 วัน | ไม่ต้องทำอะไรถ้าไม่มีอีเมล "workflow failed" · อีเมลแจ้งไปที่อีเมลของ boss (ส่วน E) | อีเมลล้ม → ส่วน G (G1–G6) |
| **ทุกสัปดาห์ (2 นาที)** | เปิด `<APP_ORIGIN>/api/health` ต้องได้ `ok:true` · GitHub → Actions ดูว่า `keepalive` ล่าสุดเขียว | — | G1–G8 · ถ้า keepalive หยุดเงียบ (ไม่มีรันใหม่) = repo สาธารณะที่เงียบ 60 วันถูก GitHub ปิด schedule → ส่วน E: กด Enable workflow แล้ว Run workflow |
| **ทุกเดือน** | (1) เปิดดู Actions 1 ครั้งกันถูกปิดเพราะเงียบ (2) Dependabot / `npm audit` (3) โควตา LINE OA (4) หน้า super admin: ผู้ใช้ที่ยังอยู่ pepper เวอร์ชันเก่า (ควรเป็น 0 ถ้าไม่ได้หมุน) | หัวข้อด้านล่าง | — |
| **ทุกปี / เมื่อเปลี่ยนเครื่องหรือผู้ดูแล** | ซ้อมกู้ pepper (C8/H2) · ตรวจว่าสำเนา pepper ออฟไลน์ยังอ่านได้ · ตรวจว่า Node ที่ Vercel (`.nvmrc`, Node 24) ยังได้รับการดูแล · ต่ออายุ token ที่มีวันหมดอายุ (Turso, LINE) | C8, H2 | — |

### สำรองข้อมูล (backup)
- **ความลับ/pepper:** สำเนาออฟไลน์ตามส่วน C (ตัวจัดการรหัสผ่าน + สำเนาออฟไลน์) — pepper หายครบทุกสำเนา = ผู้ใช้เข้าด้วย PIN เดิมไม่ได้ (กู้ฉุกเฉิน H4 เป็นทางสุดท้าย)
- **ฐานข้อมูล Turso:** ก่อนรัน migration ทุกครั้งสร้างสำเนา เช่น `turso db shell <prod-db> .dump > backup-<วันที่>.sql` เก็บไว้ในที่ปลอดภัย **ไม่เก็บใน repo** (มีข้อมูลผู้ใช้) · ความสามารถสำรองอัตโนมัติ/point-in-time ของ Turso ขึ้นกับแผน **ยังไม่ได้ตรวจกับบัญชีจริง** — boss ตรวจที่ Turso dashboard แล้วจดผลไว้ที่นี่ · กลุ่มที่ลบมีที่กู้ 30 วันในแอปอยู่แล้ว (ส่วน K)
- **โค้ด:** อยู่ใน GitHub (`main` + tag `vX.Y.Z`) · Vercel Instant Rollback ย้อนแอปได้ทันที

### หมุน pepper
ทำเมื่อสงสัยว่ารั่วเท่านั้น (ไม่มีรอบบังคับ) ตามส่วน C9: สร้าง V(n+1) → ตั้ง `PIN_PEPPER_CURRENT_VERSION` → Redeploy → รอผู้ใช้เวอร์ชันเก่า = 0 บนหน้า super admin → จึงลบตัวเก่า · **ห้ามลบเวอร์ชันเก่าก่อน** · ซ้อมกู้ C8 หลังหมุนทุกครั้ง · อย่าเปลี่ยน `APP_SECRET` โดยไม่จำเป็น: ลิงก์ชวนแขกที่แจกไปแล้วจะใช้ไม่ได้ (สมาชิกกดชวนใหม่ได้) — ตรวจผลข้างเคียงอื่นใน ARCHITECTURE §7 ก่อนเปลี่ยน

### Dependabot และ `npm audit`
- GitHub ส่งอีเมล Dependabot alert ถึง boss · ทุกเดือนรัน `npm audit` และ `npm audit --omit=dev` บน `main` ที่สะอาด
- **รายการที่รู้จักแล้ว:** picomatch GHSA-fc5q-39xc-vjpf — ยังไม่มีรุ่นแก้ (ตรวจ 2026-11-20) ยอมรับความเสี่ยงเพราะไม่ถึงคำขอผู้ใช้ (ดู "ผลประเมิน Dependabot" ท้ายเอกสาร) · เมื่อมีรุ่นแก้ → เพิ่ม `overrides` ใน `package.json` แล้วรัน build + typecheck + lint + vitest
- **ห้ามรัน `npm audit fix`** (ถอย vitest) · ช่องโหว่ใหม่ระดับ high/critical ที่ถึงโค้ดบน production → เปิดรอบใหม่กับ main (เรียก security ตรวจ) ไม่แก้เองแบบเดา
- **นโยบาย Dependabot (boss ตัดสิน 2026-12-06 · แทนนโยบาย "ปิดถาวร"):** Dependabot เป็นงานระบบ ไม่ใช่งานของ boss — เปิด PR เฉพาะ **security updates** (`.github/dependabot.yml`: `open-pull-requests-limit: 0` ปิด version updates · `groups` แบบ `applies-to: security-updates` รวมทุก package ต่อ ecosystem `npm` และ `github-actions` เป็น PR เดียว) → `.github/workflows/dependabot-auto-merge.yml` เปิด auto-merge (squash) เมื่อเป็น **patch/minor** → GitHub merge เองหลัง required checks ของ ruleset `main` ผ่านครบ (lint · typecheck · test + migration · build · contrast · e2e) → ลบ branch เอง · **งานที่ boss สั่ง** (sprint/feature/feedback) boss ยัง review + merge เองเหมือนเดิม (กฎเหล็กข้อ 10)
- **major ไม่ merge เอง:** workflow ปิด auto-merge ที่เคยเปิดไว้ (กรณี Dependabot อัปเดต PR เดิมจน patch กลายเป็น major) แล้วคอมเมนต์ไว้ที่ PR และค้างไว้ · main รวบทำตอนต้นรอบงานถัดไป (boss ไม่ต้องดู)
- **หยุดฉุกเฉิน:** ปิด "Allow auto-merge" ใน Settings → General (หรือ `gh api -X PATCH repos/ieatbaozi-stack/maewmeet -F allow_auto_merge=false`) หรือ disable workflow `dependabot-auto-merge` ที่แท็บ Actions · ปิดตัวเปิด PR: Settings → Advanced Security → Dependabot security updates
- **ผลข้างเคียงที่ยอมรับ:** การ merge ด้วย `GITHUB_TOKEN` ไม่ trigger workflow `ci` บน push `main` (เอกสาร GitHub: events ที่เกิดจาก GITHUB_TOKEN ไม่สร้าง workflow run ใหม่ ยกเว้น `workflow_dispatch`/`repository_dispatch`) — ยอมรับได้เพราะ PR ผ่าน required checks ชุดเดียวกันแล้ว · **Vercel deploy จาก commit ของ bot ยืนยันจากเอกสารไม่ได้** → ต้องดูหลัง Dependabot PR แรกถูก merge ว่า production deploy เกิดจริง (ถ้าไม่เกิด แจ้ง boss) · ruleset `require_extra_approval_for_unattributed_changes` ตามเอกสาร GitHub ใช้กับ PR ของ Copilot ที่ไม่มีคนรับผิดชอบ ไม่ใช่ Dependabot
- ถ้ามี PR ของ Dependabot ค้างที่ไม่ใช่ patch/minor merge ได้เมื่อ CI เขียวทั้ง `test + migration` และ e2e เท่านั้น

### migration
- schema เปลี่ยนด้วย migration แบบมีเวอร์ชันเท่านั้น (ส่วน B) · **ลำดับเสมอ:** สำรองฐาน → ซ้อมบน preview → รัน migration บน prod → แล้วจึง merge/deploy · migration ที่ลบ/แปลงข้อมูล = breaking (ขยับ MAJOR ตาม `docs/VERSIONING.md`) · คนรัน migration บน prod คือ boss (token Turso บนเครื่อง boss)

### ออกรุ่น (release)
boss รันเอง (agent ไม่ออกรุ่น): `git switch main` → `git pull --ff-only` → `npm ci` → `npx tsx scripts/release.ts <เลข> --dry-run` → ตรวจ → `npx tsx scripts/release.ts <เลข>` → push `main` และ tag ตามที่สคริปต์พิมพ์ · ขั้นตอนเต็มและข้อความ error ใน `docs/VERSIONING.md` §6 · เลขรุ่นตามกติกา "หลัง 1.0": PATCH = แก้บั๊ก · MINOR = ความสามารถใหม่ที่ไม่ breaking · MAJOR = breaking (ต้องมี Upgrade notes) · สคริปต์ขยับเลขรุ่นในเอกสารหลักทั้ง 5 ไฟล์ให้ใน commit เดียว (**ไม่ต้องเปิด PR เอกสารตามหลัง release และไม่ต้องเปิด PR จด `/api/health`** — `keepalive.yml` ตรวจ `/api/health` อัตโนมัติทุก 12 ชม.)

### โควตา LINE OA
แผนฟรี 300 ข้อความ/เดือน (นับตามเดือนปฏิทิน Asia/Bangkok · แอปหยุดส่งที่ 300 เป็น `LINE_OA_CAP` · กระดิ่งยังทำงาน) · ทุกเดือนดูจำนวนที่ส่งใน LINE Official Account Manager · ใกล้เพดานบ่อย → พิจารณาแผนที่สูงขึ้นแล้วปรับเพดานในโค้ดผ่าน PR · ข้อความหยุดส่งทั้งที่ยังไม่ถึงเพดาน → ตรวจ token/secret ตามส่วน J · การเตือนแขกที่ชวนผ่านลิงก์นับในเพดานเดียวกัน

### เมื่อไม่แน่ใจ
อย่าแก้ฐานหรือ env ด้วยมือแบบเดา · ใช้ runbook ส่วน G/K · ปัญหาที่ runbook ไม่ครอบคลุม → เปิดรอบใหม่ให้ main เขียน contract ก่อนลงมือ (กฎ 1)

## ภาคผนวก: ตารางสรุปตัวแปร env
อ้างอิงเต็มใน `.env.example` (ARCHITECTURE §7) · ที่มาของกติกาเข้ม/ผ่อน: `src/lib/shared/env.ts`
| ตัวแปร | ต้องมีเมื่อ | ถ้าขาด |
|---|---|---|
| `TURSO_DATABASE_URL` | ทุกที่ (deploy ต้องเป็น `libsql://`/`https://`) | แอปไม่เริ่ม: ทุก URL 500 (G1) |
| `TURSO_AUTH_TOKEN` | production + preview | แอปไม่เริ่ม: ทุก URL 500 (G1) |
| `APP_SECRET` (base64 ≥ 32 ไบต์) | ทุกที่ | แอปไม่เริ่ม: ทุก URL 500 (G1) |
| `CRON_SECRET` (≥ 16 ตัว) | ทุกที่ | แอปไม่เริ่ม: ทุก URL 500 (G1) · keepalive ล้ม |
| `APP_ORIGIN` | production (preview ใช้ `VERCEL_URL` แทนได้) | แอปไม่เริ่ม: ทุก URL 500 (G1) |
| `PIN_PEPPER_CURRENT_VERSION`, `PIN_PEPPER_V<n>` | ทุกที่ที่ต้อง login/สมัคร (บังคับตั้งแต่ R1) | แอปยังเริ่มได้ แต่ **health 503** (`pepper.ok:false`) และ login/สมัครตอบ `AUTH_MAINTENANCE` — ไม่มีใครถูกล็อก (G7) |
| `TRUST_PROXY_HEADERS` | ไม่บังคับ — ตั้ง `1` เฉพาะ self-host หลัง proxy ที่เขียนทับ header IP (Vercel ไม่ต้องตั้ง) | ไม่เชื่อ header IP → ถัง `unknown` ร่วม เพดาน ×50 |
| `LINE_MESSAGING_ACCESS_TOKEN`, `LINE_MESSAGING_CHANNEL_SECRET` | production เท่านั้น เมื่อจะเปิด LINE (ส่วน J) | ช่องทาง LINE ปิดเงียบ · กระดิ่งทำงานปกติ |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | ไม่บังคับ — ตั้ง **ครบ 3 ตัว** เมื่อจะเปิด Web Push (ส่วน L · Preview/Production คนละคู่คีย์) | ไม่ตั้งเลย = ช่องทางปิดเงียบ (`push:false`) · ตั้งไม่ครบ/รูปผิด = แอปไม่เริ่ม: ทุก URL 500 (G1) |
| `LOG_LEVEL` | ไม่บังคับ (มีค่าเริ่มต้น) | ใช้ค่าเริ่มต้น |

## ภาคผนวก — การเก็บกวาด busy (R3)
cron รายวัน (`/api/cron/daily`) ลบ `busy_block` ที่ `end_at` เก่ากว่า 90 วัน (`BUSY_RETENTION_DAYS`) ผลอยู่ใน `cleaned.oldBusyBlocks` · เพดาน 300 รายการ/คน นับแถวที่ `end_at > now − 8 วัน` (หน้าต่างที่ยังแก้/ย้อนลงได้) จึงไม่ต้องรอ cron เพื่อคุมจำนวน

## ภาคผนวก — Server-Timing: วัดเวลา DB ต่อคำขอ (R7)
**คืออะไร:** header `Server-Timing` ที่เซิร์ฟเวอร์แนบมากับคำตอบ API บอกว่าคำขอนั้นใช้ DB กี่ query นานเท่าไร และใช้เวลารวมเท่าไร เช่น `db;dur=84.2;desc="6 queries", total;dur=131.5` (หน่วยมิลลิวินาที) — ใช้หาว่าหน้าไหนช้าเพราะ DB (Turso ญี่ปุ่น) หรือเพราะอย่างอื่น

**แนบเมื่อไร:** เฉพาะ **ผู้ใช้ที่ล็อกอินแล้ว + คำตอบสำเร็จ (สถานะ < 400)** · เฉพาะ **API (`/api/...`)** — ยังไม่มีบนหน้าเว็บ (RSC) · ไม่แนบให้ login/สมัคร/ลืม PIN/health/cron และไม่แนบเมื่อคำตอบเป็น error · ค่าใน header มีแค่ตัวเลข ไม่มี SQL, พารามิเตอร์, id หรือข้อมูลผู้ใช้

**env `SERVER_TIMING_ENABLED`**
| ค่า | ผล |
|---|---|
| `true` | เปิด |
| `false` | ปิด |
| ไม่ตั้ง/ว่าง | เปิด ยกเว้นเมื่อ `VERCEL_ENV=production` (production = ปิด) |
| ค่าอื่น | ปิด (และ `assertEnv` แจ้งชื่อตัวแปร) |

**เปิดชั่วคราวบน Vercel (preview ไม่ต้องทำอะไร — ไม่ตั้งก็เปิดอยู่แล้ว · production ต้องตั้งเอง):**
1. Vercel → โปรเจกต์ maewmeet → **Settings → Environment Variables**
2. **Add New** → Key `SERVER_TIMING_ENABLED` · Value `true` · เลือก environment ที่ต้องการ (Preview และ/หรือ Production) → Save
3. ไปแท็บ **Deployments** → deploy ล่าสุด → เมนู `…` → **Redeploy** (ค่า env ใหม่มีผลหลัง redeploy เท่านั้น)
4. **ปิดกลับ:** ลบตัวแปรนั้น (production จะกลับไปปิด) หรือแก้ Value เป็น `false` → Redeploy อีกครั้ง · ทำทันทีที่วัดเสร็จ

**ขั้นตอนให้ boss อ่านค่าเอง (ทีละขั้น):**
1. เปิดหน้า preview ใน Chrome แล้ว **ล็อกอิน** (ต้องล็อกอิน ไม่งั้น header ไม่ขึ้น)
2. กด **F12** (เปิด DevTools) → แท็บ **Network**
3. ติ๊ก **Disable cache** ไว้ (ให้วัดจริง ไม่ใช่จากแคช) แล้วกดปุ่ม **Fetch/XHR** เพื่อเหลือแต่คำขอ API
4. ในแอป กดสลับแท็บ (หน้าแรก, ปฏิทิน, กลุ่ม, ฉัน) หรือกด **RSVP** หนึ่งครั้ง — จะมีแถว `/api/...` โผล่ในรายการ
5. คลิกแถว `/api/...` หนึ่งแถว → แท็บ **Timing** → เลื่อนลงหาหัวข้อ **Server Timing**
6. อ่านสองบรรทัด: **`db`** = เวลาที่ใช้กับ DB (ms) และจำนวน query (`N queries`) · **`total`** = เวลารวมที่เซิร์ฟเวอร์ใช้ (ms)
7. จดมาให้ main: ชื่อ endpoint (เช่น `/api/appointments/...`), สิ่งที่ทำ (เปิดหน้าไหน/RSVP), ค่า `db` (ms + จำนวน query), ค่า `total` (ms) · ทำซ้ำ 3 รอบต่อ endpoint แล้วจดทุกรอบ (รอบแรกอาจช้ากว่าเพราะ cold start) · ถ้าไม่เห็นหัวข้อ Server Timing → ตรวจว่าล็อกอินแล้ว คำตอบสำเร็จ และ env เปิดอยู่ (ดูตารางด้านบน) แล้วแจ้ง main

## ภาคผนวก — ผลประเมิน Dependabot (2026-11-18, docs/sync-r15)
ตรวจด้วย `npm ls <pkg> --all` และ `npm audit` / `npm audit --omit=dev` บน `main` `8af88ee` · ทั้ง 3 รายการเป็น transitive ทั้งหมด

| แพ็กเกจ | ช่องโหว่ | มาจาก | ถึงโค้ดที่รันบน production? | ที่ทำ |
|---|---|---|---|---|
| `esbuild` 0.18.20 | GHSA-67mh-4wv8-2f99 (moderate · เว็บใดก็ส่งคำขอถึง dev server ของ esbuild ได้) แก้ใน 0.25.0 | `drizzle-kit` → `@esbuild-kit/esm-loader` → `@esbuild-kit/core-utils` | **ไม่** — เครื่องมือ dev/migration เท่านั้น (ไม่ได้อยู่ใน bundle ของ Next) และช่องโหว่ต้องรัน esbuild serve | `overrides`: `@esbuild-kit/core-utils` → `esbuild` `0.25.12` (รุ่นเดียวกับที่ drizzle-kit ใช้อยู่แล้ว) · `drizzle-kit check` ผ่าน |
| `minimatch` 10.2.6 → 11.0.10 | GHSA-g3hv-75wg-m249 (moderate · DoS) แก้ใน 11.0.1 · ต่อมา alert #7 (`>=11.0.0 <=11.0.6` แก้ 11.0.7) และ #8 (`>=7.4.0 <=11.0.7` แก้ 11.0.8) | `eslint-config-next` → `typescript-eslint` → `@typescript-eslint/typescript-estree` | **ไม่** — lint ตอนพัฒนา/CI เท่านั้น | `overrides`: `@typescript-eslint/typescript-estree` → `minimatch` `11.0.10` (อัปเดต 2026-12-06 · ตัวอื่นของ eslint ยังใช้ 3.1.5 ซึ่งอยู่นอกช่วง `>=7.0.0` ของทุก advisory) · lint ผ่าน |
| `ws` 8.22.0 → 8.23.1 | Dependabot alert #9 (high · `>=8.0.0 <8.23.0` แก้ 8.23.0) | `@libsql/client` → `@libsql/hrana-client` → `@libsql/isomorphic-ws` | **ใช่ (runtime ผ่านไคลเอนต์ Turso)** — จึงแก้ทันที | ขยับใน `package-lock.json` เป็น 8.23.1 ด้วย `npm update ws` (ไม่ใช้ override) |
| `picomatch` (ทุกรุ่น) | GHSA-fc5q-39xc-vjpf (**high** · ReDoS ผ่าน extglob ซ้ำ) **ยังไม่มีรุ่นที่แก้** (ตรวจซ้ำ 2026-11-20: ดูด้านล่าง) | `vite`/`vitest`/`tinyglobby`/`fdir` (เทสต์), `micromatch` → `fast-glob` → `@next/eslint-plugin-next` (lint), `@parcel/watcher` ← `next-intl` | **ไม่พบทางถึงคำขอผู้ใช้** — picomatch รับ "รูปแบบ glob" จากโค้ด/คอนฟิกของเรา ไม่เคยรับจากคำขอของผู้ใช้ · ส่วนใหญ่เป็น dev/test/lint · `@parcel/watcher` อยู่ใน dependencies ของ `next-intl` แต่ใช้เฝ้าไฟล์ตอน dev/extract เท่านั้น แอปเราไม่ได้เปิดใช้ | **ไม่แก้** (ไม่มีรุ่นแก้ · `npm audit fix --force` จะถอย vitest เป็น 3.1.4 ซึ่งผิดทาง) · ตรวจซ้ำเมื่อ picomatch ออกรุ่นแก้ แล้วเพิ่ม override |

หมายเหตุ: `npm audit --omit=dev` ยังรายงาน picomatch เพราะ `@parcel/watcher` นับเป็น production dependency ของ `next-intl` ตามไฟล์ package แต่ไม่ถูกเรียกในเส้นทางคำขอ

**นโยบาย 2026-12-06:** Dependabot security updates ทำงานแบบ PR รวมกลุ่ม + merge เองเมื่อ CI ผ่าน (patch/minor) ดูหัวข้อ "Dependabot และ `npm audit`" · major และ alert ที่ไม่มีรุ่นแก้ให้รวบไปทำตอนต้นรอบงานที่วางแผน ไม่เปิดรอบแยก

**คำเตือน: ห้ามรัน `npm audit fix`** (แม้ไม่ใส่ `--force`) — dry-run แล้วจะถอย `vitest` เป็น 3.1.4 และ picomatch ก็ยังอยู่ · แก้ด้วย `overrides` ใน `package.json` เท่านั้น

**ตรวจซ้ำ 2026-11-20 (R18 H7): ยังไม่มีรุ่นแก้ — คงสถานะยอมรับความเสี่ยง** · `npm view picomatch versions` รุ่นล่าสุด 4.0.7 · `gh api advisories/GHSA-fc5q-39xc-vjpf` ช่วงที่ได้รับผลกระทบ `<= 4.0.7` และ `first_patched_version` เป็น null · Dependabot alert ที่เปิดอยู่ = ไม่มี · `npm audit` รายงาน 0 vulnerabilities (ฐาน audit ของ npm ยังไม่รวมรายการนี้) · lockfile ใช้ picomatch 4.0.7 และ 2.3.2 (ผ่าน micromatch) · ตรวจซ้ำครั้งถัดไปเมื่อมี Dependabot alert ใหม่หรือก่อนรุ่นถัดไป

**เงื่อนไขประเมิน picomatch ใหม่:**
- ถ้าเปิดใช้ `extract` ของ next-intl (ใช้ `@parcel/watcher`) หรือตั้ง `images` patterns ใน `next.config.ts` ให้ประเมินใหม่ทันที เพราะ picomatch อาจรับ pattern ที่เกี่ยวกับ runtime
- เมื่อ picomatch ออกรุ่นที่แก้แล้ว ให้เพิ่ม override ตามรุ่นนั้นแล้วรัน build + typecheck + lint + vitest

## ภาคผนวก — ออกรุ่น: เลขรุ่นในเอกสาร (DOCS_SYNC §7)

`npx tsx scripts/release.ts <เลข>` (boss รันเอง · ขั้นตอนเต็มใน `docs/VERSIONING.md` §6) เปลี่ยนเลข `vX.Y.Z` ใน 5 ไฟล์เอกสารหลัก — `docs/guides/quickstart-th.html` (ท้ายหน้า) · `docs/prd/PRD.md` (บรรทัด "สถานะปัจจุบัน") · `docs/team/PROGRESS.md` (บรรทัด "อัปเดตล่าสุด") · `README.md` (บรรทัด `**สถานะ:**`) · `docs/team/HANDOFF.md` (บรรทัด "เวอร์ชันล่าสุดที่ออกแล้ว") — ให้ใน commit `chore(release)` เดียวกับ `package.json`/`CHANGELOG.md` — CI `test + migration` (docs-sync) บน main จึงเขียวทันทีและไม่ต้องเปิด PR เอกสารตามหลัง release · ถ้าสคริปต์หยุดด้วย `หาตำแหน่งเลขรุ่นไม่เจอ` ให้แจ้ง Lead (เจ้าของไฟล์ต้องคืนบรรทัดนั้น)
