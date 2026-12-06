# DEPENDABOT_AUTOMERGE_CONTRACT.md — Dependabot ดูแลตัวเองครบวงจร (เปิด PR → CI → merge เอง) + ปิด alert ที่ค้าง + แก้เทสต์ไม่นิ่ง

> ผู้เขียน: main (Claude Code) · 2026-12-06 · สถานะ: **boss เห็นชอบแล้ว** (2026-12-06 ในแชท: "ถ้าจะ merge auto ก็ทำเลยครับ … แต่ถ้างานผม ผมต้อง review แล้ว merge PR เอง เหมือนเดิม")
> branch งาน: `fix/deps-ws-minimatch` (ต่อจาก `58a80ea` ops · `49add8f` secretary · `fcb69d9` qa) · **1 PR เดียว · ไม่มี migration · ไม่มี env ใหม่ · ไม่แตะโค้ดแอปใน `src/`**
> ระดับงาน: **ระดับ B** — แตะ CI/สิทธิ์ของ workflow (สิทธิ์เขียน repo + merge อัตโนมัติ) → บังคับผ่าน `qa` + `security` · เลขรุ่นที่เสนอ: **v1.2.2** (PATCH — security fix ของ dependency + ops)

---

## 0. เป้าหมายและนโยบายที่ boss ตัดสิน
- **งานที่ boss review + merge เอง = เฉพาะงานที่ boss สั่ง** (sprint/feature/feedback) — เหมือนเดิมทุกอย่าง (กฎเหล็กข้อ 10)
- **Dependabot เป็นงานระบบ ไม่ใช่งานของ boss:** เปิด PR เฉพาะ security update → CI ชุดเดิมผ่านครบ → merge เองอัตโนมัติ → ลบ branch เอง · boss ไม่ต้องดู ไม่ต้องกด
- **ความปลอดภัยต้องเท่าเดิมหรือดีกว่า:** โค้ดที่เข้า `main` ผ่าน required checks ชุดเดิมทุกตัว (lint · typecheck · test + migration · build · contrast · e2e ×4) เหมือนตอน boss กด merge · ไม่ลด check · ไม่ bypass ruleset
- **repo ต้องไม่รก:** รวบหลาย package เป็น PR เดียว · ลบ branch หลัง merge · CI ต้องนิ่ง (ไม่แดงมั่ว) ไม่อย่างนั้น PR จะค้าง

## 1. Dependabot config + auto-merge (`ops`)
- **A1 `.github/dependabot.yml`** (ใหม่):
  - ecosystem `npm` (directory `/`) และ `github-actions` (directory `/`)
  - **version updates ปิด** (`open-pull-requests-limit: 0`) — เปิด PR เฉพาะ **security updates** เท่านั้น (ยืนยันกับเอกสาร GitHub ว่า limit 0 ไม่กระทบ security updates · แนบลิงก์ใน certificate)
  - `groups` ที่ `applies-to: security-updates` รวมทุก package ต่อ ecosystem เป็น PR เดียว
  - commit message prefix ให้เป็น conventional (`fix(deps)` / `chore(deps)`)
- **A2 `.github/workflows/dependabot-auto-merge.yml`** (ใหม่):
  - trigger `pull_request` (ห้ามใช้ `pull_request_target`) · job รันเฉพาะเมื่อ `github.event.pull_request.user.login == 'dependabot[bot]'` และ repo เป็น `ieatbaozi-stack/maewmeet`
  - `permissions` ระดับ workflow = ไม่มี/อ่านอย่างเดียว · ระดับ job ให้แค่ `contents: write` + `pull-requests: write`
  - ใช้ `dependabot/fetch-metadata` **pin ด้วย commit SHA เต็ม** (ไม่ใช่ tag) · ไม่ checkout โค้ดของ PR · ไม่รันโค้ดจาก PR
  - semver **patch/minor** → `gh pr merge --auto --squash` (รอ required checks ผ่านครบก่อน merge ตาม ruleset)
  - semver **major** → ไม่ merge เอง · ใส่ label/คอมเมนต์ให้ main จัดการตอนต้นรอบงาน (boss ไม่ต้องดู)
- **A3 ตรวจผลข้างเคียง (บันทึกใน certificate + OPERATIONS):**
  - merge ด้วย `GITHUB_TOKEN` จะไม่ trigger workflow `ci` บน push `main` (พฤติกรรมของ GitHub) — ยอมรับได้เพราะ PR ผ่าน checks ชุดเดียวกันแล้ว (และประหยัดนาที) · เขียนให้ชัด
  - **Vercel:** commit ที่ squash จาก Dependabot ยัง deploy production ได้ไหม (เคยมีปัญหาอีเมลผู้เขียน — ดูประวัติใน OPERATIONS/HANDOFF) · ถ้าไม่แน่ใจให้ระบุเป็นข้อที่ต้องยืนยันหลัง merge ครั้งแรก ห้ามเดา
  - ruleset ของ `main` (`require_extra_approval_for_unattributed_changes: true`) ขวาง auto-merge ของ bot หรือไม่ — ตรวจจากเอกสาร GitHub · ถ้าขวางให้แจ้ง main (main จะถาม boss) ห้ามแก้ ruleset เอง
- **A4 `docs/OPERATIONS.md`:** แทนนโยบาย "ปิด Dependabot ถาวร" ด้วยนโยบายใหม่ (§0) · วิธีหยุดฉุกเฉิน (ปิด Allow auto-merge หรือ disable workflow) · major ให้ main รวบทำต้นรอบ · `CHANGELOG.md` [Unreleased] ปรับบรรทัด Security ให้ตรง
- **คงไว้จาก commit เดิม:** `ws` 8.23.1 · override `minimatch` 11.0.10 (ปิด alert #7 #8 #9)

## 2. เทสต์ไม่นิ่ง #64 (`test`)
- **T1** `tests/e2e/r6e-loading.spec.ts:155` ล้มบน CI ได้ 379 ms (เกณฑ์ ≥ 385 ms) — ปรับวิธีวัด/เกณฑ์ให้ทนความคลาดเคลื่อนของเครื่อง CI โดย**ยังจับบั๊กจริงได้** (ถ้า skeleton ค้างไม่ถึงขั้นต่ำ 250 ms ของ R15a ต้องยังล้ม) · อธิบายเหตุผลของตัวเลขในคอมเมนต์ · ห้ามแก้โค้ดแอป
- **T2** รันเทสต์นั้นซ้ำหลายรอบ (`--repeat-each`) แนบผลจริง · ถ้ามีเทสต์อื่นในไฟล์เดียวกันที่ใช้เกณฑ์เวลาแบบเดียวกัน ให้ตรวจด้วย

## 3. เอกสาร (`secretary`)
- **D1** `CLAUDE.md` กฎเหล็กข้อ 10 + `AGENTS.md` (ถ้ามีข้อความเดียวกัน) + `docs/team/PROCESS.md`: เพิ่มข้อยกเว้นสั้นๆ — PR ของ Dependabot (security update · patch/minor) merge อัตโนมัติเมื่อ required checks ผ่าน · agent ยังห้าม merge PR ของตัวเอง · งานที่ boss สั่งยังต้องให้ boss review + merge เหมือนเดิม (ผู้แก้ `CLAUDE.md`/`AGENTS.md` ในรอบนี้: secretary — main กำหนดตามกติกาไฟล์ไม่มีเจ้าของ)
- **D2** `docs/team/HANDOFF.md`, `PROGRESS.md`, `NEXT_PERF_BACKLOG.md`: แทนข้อความ "ปิด Dependabot ถาวร" ด้วยนโยบายใหม่ · #64 แก้ในรอบนี้ · #69 ปิดเพราะซ้ำกับ PR นี้
- **D3** issue #67: main ปรับเอง (ไม่ใช่ไฟล์ใน repo)

## 4. ตั้งค่า repo (main ทำด้วย `gh api` · boss อนุมัติในแชท 2026-12-06)
- **S1** ก่อน PR: เปิด `allow_auto_merge` และ `delete_branch_on_merge` (ช่วยทุก PR ไม่ให้ branch ค้าง)
- **S2** หลัง boss merge PR นี้: เปิด Dependabot security updates คืน (`automated-security-fixes`) → ตรวจว่า alert #7 #8 #9 ปิดเอง และไม่มี PR ซ้ำเกิดขึ้น
- **S3** ปิด Dependabot PR #69 พร้อมคอมเมนต์ว่าซ้ำกับ PR นี้ · ลบ branch `dependabot/npm_and_yarn/ws-8.23.1`
- ห้ามแก้ ruleset / required checks ของ `main` ในรอบนี้

## 5. ผู้ตรวจอิสระ
- `qa`: เทสต์ทั้งชุด + build + ตรวจ YAML (`actionlint` ถ้ามี หรืออ่านละเอียด) + ตรวจ T1 ว่ายังจับบั๊กได้ (ลองทำให้ skeleton สั้นลงชั่วคราวแล้วต้องล้ม — ไม่ commit)
- `security`: สิทธิ์ของ workflow (least privilege) · ไม่ใช้ `pull_request_target` · ไม่ checkout/รันโค้ด PR ในงานที่มีสิทธิ์เขียน · action pin SHA · major ไม่ merge เอง · ไม่มีช่องให้คนนอก (fork PR หรือ actor ปลอม) สั่ง merge · รายงานที่ `docs/reports/security-dependabot-automerge.md`

## 6. นอกขอบเขต
- ไม่แตะ `src/` · ไม่เปลี่ยน required checks/ruleset · ไม่เปิด version updates ทั่วไป · ไม่ทำงาน Perf/UX (#61–#63, #65, #66)

## 7. หลัง boss merge
- main ทำ S2–S3 · ดู PR ของ Dependabot ครั้งแรกว่า merge เองได้จริงและ Vercel deploy จริง (ถ้าไม่ได้ แจ้ง boss พร้อมหลักฐาน)
- boss ออกรุ่นได้ตามปกติ (`npx tsx scripts/release.ts 1.2.2`) — ไม่บังคับ
