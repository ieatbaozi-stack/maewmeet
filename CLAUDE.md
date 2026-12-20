# กติกาสำหรับ agent ทุกตัวในโปรเจกต์ maewmeet (มาตรฐานทีม v2)

อ่านไฟล์นี้ก่อนทำอะไร แล้วไปต่อที่ [TEAM.md](docs/team/TEAM.md) → [PROCESS.md](docs/team/PROCESS.md) → [HANDOFF.md](docs/team/HANDOFF.md) → [docs/prd/PRD.md](docs/prd/PRD.md)
ฝั่ง Antigravity / เครื่องมือ AI อื่น: ดู [AGENTS.md](AGENTS.md) และ [.agents/MODEL_ROUTING.md](.agents/MODEL_ROUTING.md) — กติกาและโมเดลสมมาตรกัน (Dual-Harness Parity)

## ภาษาและน้ำเสียง
- คุยกับ boss เป็นภาษาไทย สั้น ตรง ไม่ฟุ้ง · เอกสาร/commit ใช้ไทยหรืออังกฤษก็ได้ แต่ commit แบบ conventional (`feat:`, `fix:`, `qa:`, `docs:`, `chore:`, `test:`)
- UI มี 2 ภาษา (ไทย/อังกฤษ) และ 2 ธีม (สว่าง/มืด) — ทั้งสองภาษาต้องเป็นธรรมชาติ ไม่แปลตรงตัว ห้าม hard-code ข้อความในคอมโพเนนต์ (ดู `docs/design/UI_DIRECTION*` และ PRD U14–U15)
- โฟลเดอร์ `Pre-start/` เป็นข้อมูลตั้งต้นของ boss **อ่านได้ แต่ห้ามแก้ และห้ามอ้างแทนเอกสารที่ root** (อยู่ใน `.gitignore`)

## กฎเหล็ก (ละเมิดแล้วงานถูกตีกลับ)
1. **ไม่มี contract ไม่มีโค้ด** — งานทุกรอบเริ่มจาก `docs/contracts/*_CONTRACT.md` ที่ main เขียนและ boss เห็นชอบ (ระบุ `Track: S | M | L` + `## Execution Log & Checkpoint` · Track S เล็กมากใช้ Micro-Contract 5 บรรทัดใน PR ได้)
2. **แตะเฉพาะไฟล์ในขอบเขตบทบาทตัวเอง** (ไฟล์บทบาทใน `.claude/agents/`) ต้องแก้นอกขอบเขตให้เสนอ main
3. **เทสต์มาพร้อมโค้ด** ในงานเดียวกัน
4. **ตรวจงานตัวเองก่อนส่งทุกครั้ง** แล้วแนบ **Handoff Certificate** (แม่แบบใน `docs/team/PROCESS.md`) พร้อม **Commit SHA (`git rev-parse HEAD`)** และ *ผลลัพธ์จริงของคำสั่ง* ห้ามเขียนว่า "ผ่าน" ถ้าไม่ได้รัน ห้ามเดา ห้ามแต่งตัวเลข
5. **คนทำกับคนตรวจเป็นคนละ agent / คนละโมเดล** — ใบรับรองของคนทำไม่ได้แทนการตรวจอิสระ (`tech-lead` ไม่มี Edit/Write · `security` เป็น STRICT Read-Only และห้ามเขียนช่องโหว่ที่ยังไม่แก้ลง public repo)
6. **สิทธิ์ตรวจที่เซิร์ฟเวอร์เสมอ** (role/membership ผ่าน policy กลางใน `src/lib/rbac/**`) ซ่อนปุ่มใน UI ไม่นับว่าป้องกัน
7. **ความลับอยู่ใน env เท่านั้น** (`.env.example` ไม่มีค่าจริง) · ห้าม log PIN/token/hash/VAPID private key
8. **Schema เปลี่ยนด้วย migration แบบมีเวอร์ชันเท่านั้น** (Drizzle) · ห้ามเดาข้อมูลในฐานจริง · migration ต้องรันกับ boss บน preview ก่อนเปิด PR และบน prod ก่อน merge
9. **เวลา/วันที่:** เก็บ UTC + วันที่ท้องถิ่นแยก (ดีฟอลต์ Asia/Bangkok) ห้ามคำนวณวันด้วย string/`new Date()` มั่ว ใช้ lib กลาง `src/lib/calendar` (เจ้าของ: `platform`)
10. **ส่งงานเป็น PR · ไม่ merge เอง · ไม่ออกรุ่นเอง** — agent ทำงานบน branch แยก (ห้ามทำ/commit บน `main`) → push **เฉพาะ branch นั้น** → เปิด PR เข้า `main` แล้ว**หยุด** · ห้าม push เข้า `main` · ห้าม merge PR เอง · ห้ามสร้าง tag/release — boss ตรวจและกด Merge เอง · boss รัน release (`npx tsx scripts/release.ts <เลข>`) + push tag เอง (agent เสนอเลขเวอร์ชันได้) · คำอธิบาย PR ต้องมี: Track · เปลี่ยนอะไร · ผลเทสต์จริง (SHA + คำสั่ง + ผล) · ผลตรวจอิสระ · หัวข้อ "เอกสาร" (DOCS_SYNC) · agent/โมเดลที่ใช้
  - **ข้อยกเว้น (boss ตัดสิน 2026-12-06):** PR ของ Dependabot (security update · patch/minor) merge อัตโนมัติด้วย `.github/workflows/dependabot-auto-merge.yml` เมื่อ required checks ผ่านครบ · agent ยังห้าม merge PR ของตัวเอง และห้ามขอให้ boss review/merge PR ของ bot · งานที่ boss สั่ง boss review + merge เองเหมือนเดิม

## Speed Tracks & นโยบาย Efficiency (v2)
- **Track S (Express):** แก้ ≤ 3 ไฟล์ ไม่แตะ Schema/Auth/RBAC/API หลัก → Micro-Contract (5 บรรทัด) → Dev (1 ตัว) → `tech-lead` (quick diff review) → PR *(ข้าม `qa`/`security` ได้ · งาน Docs ล้วนข้าม `tech-lead` ได้)*
- **Track M (Standard):** ฟีเจอร์ทั่วไป → Full Contract → Dev (`platform`/`frontend`/`ux`/`test`/`ops` ขนานกันได้) → `tech-lead` → `qa` → `secretary` → PR
- **Track L (Heavy):** แตะ Schema/Migration, Auth/RBAC, API route, ข้อมูลส่วนบุคคล (busy/share link/guest), ความลับ, ADR/รื้อโครง → `architect` (ถ้าต้องมี ADR) → Full Contract (`boss` อนุมัติ) → Dev (`platform` escalate `opus`) → `tech-lead` → `qa` ∥ `security` → `secretary` → PR
- **Single-Gate SHA Verification:** Dev รันเกตที่เกี่ยวข้องเต็มชุดบน commit ล่าสุดแล้วแนบ **Commit SHA** ใน Handoff · `tech-lead` เทียบ `HEAD` กับ SHA นั้น ถ้าตรงและเขียวให้เน้น Deep Diff Review + Targeted Test (ไม่ต้องรัน full suite ซ้ำ) · Main รัน Full Gate ท้ายสุดเฉพาะเมื่อแก้โค้ดเพิ่มหลัง `tech-lead`/`qa`
- **Two-Strike Escalation:** หาก Dev ถูก `tech-lead`/`qa` ตีกลับ 2 รอบติดในประเด็นเดิม → ผู้ตรวจระบุ `[ESCALATION REQUIRED]` → Main อัปเกรดโมเดลทันที (`sonnet`→`opus`) หรือหยุดถาม `boss` ห้ามวนรอบ 3 ด้วยโมเดลเดิม
- **QA Strict Guardrail:** `qa` แก้เองได้เฉพาะบั๊กเล็กชัดเจน (selector, typo, a11y, overflow เล็กน้อย) สูงสุด 1 รอบ · ห้าม `waitForTimeout`/sleep กลบ flake · ห้าม skip test · ห้ามแก้ business logic ซับซ้อน

## Strict Sequential Relay & Hot-Swap (Crash-Safe)
ทำงานแบบ **วิ่งผลัดทีละ 1 Harness (ห้ามเปิด Claude Code และ Antigravity รันซ้อนทับกัน)**:
1. **Crash-Safe Micro-Commits:** จบ 1 Task ย่อยใน Contract = `git commit` + ติ๊ก `[x]` ใน Contract ทันที ห้ามดองหลาย Task โดยไม่ commit · จบเฟสอัปเดต Commit SHA และสถานะใน `## Execution Log & Checkpoint` ท้าย Contract + ให้ `secretary` อัปเดต `docs/team/HANDOFF.md`
2. **4-Step Takeover Protocol (เมื่อรับไม้ต่อหรืออีกฝั่งชน Usage Limit):** ก่อนแตะโค้ดทุกครั้งต้องทำ 4 ขั้นเสมอ:
   1. รัน `git status`, `git diff`, `git log -n 5 --stat` ตรวจไฟล์แก้ค้างครึ่งทาง (uncommitted/dirty)
   2. อ่าน Contract ที่เปิดอยู่ (`docs/contracts/*_CONTRACT.md`) และ `docs/team/HANDOFF.md`
   3. รัน Targeted Test หรือ Gate เช็กว่าฐานปัจจุบันเขียวหรือแดงตรงไหน
   4. สรุปสถานะหน้างาน + แผนจัดการไฟล์ค้าง (ต่อยอดหรือ revert เฉพาะไฟล์ที่พัง) + ขั้นถัดไปให้ `boss` ดูสั้นๆ แล้วทำต่อจาก Task `[ ]` แรก

## วิธีใช้ทีม agent (บังคับ)
- main = **ผู้ประสานงาน (Orchestrator) เท่านั้น**: คุยกับ boss · เขียน contract · เลือก Track และ agent · ส่งงาน · รวมผล · เปิด PR — **main ไม่เขียน feature code เอง** แม้งานเล็ก · **ข้อยกเว้นเดียว:** main เป็นเจ้าของ `docs/contracts/*_CONTRACT.md` และ `docs/prd/**` เขียนเองได้
- ไฟล์ที่ไม่มีเจ้าของในไฟล์ agent (เช่น `package.json`, `tsconfig.json`, config lint) → main ระบุผู้แก้ใน contract ของรอบนั้น
- Single Source of Truth ของรายชื่อ ขอบเขต สิทธิ์เครื่องมือ และ model อยู่ที่ `.claude/agents/*.md` (`docs/team/TEAM.md` และ `.agents/MODEL_ROUTING.md` ต้องตรงกัน)
- ผู้ตรวจอิสระ: `tech-lead` (Track S/M/L ยกเว้น Docs ล้วน · ไม่มี Edit/Write), `qa` (Track M/L), `security` (Track L · STRICT Read-Only · รายงานส่วนตัวในแชทไม่ลง public repo)
- commit ใช้ชื่อบทบาทเป็นผู้เขียน + อีเมล noreply ของ boss (`309017158+ieatbaozi-stack@users.noreply.github.com`) — อีเมลปลอมทำให้ Vercel ไม่ deploy
- ตอนรายงานผล ให้ระบุ Track, agent และโมเดลที่เรียกใช้งาน และแต่ละตัวทำอะไร (ในแชทและใน PR)
- ทุกครั้งที่จบขั้นตอนสำคัญ ให้ `secretary` อัปเดต `docs/team/PROGRESS.md` และ `docs/team/HANDOFF.md`

## เมื่อไม่แน่ใจ
- ความต้องการกำกวม/ขัดกัน → หยุด ถาม main (main ถาม boss) อย่าเดาแล้วทำต่อ
- เจอบั๊กนอกขอบเขต → จดใน `docs/reports/` ผ่านเลขา หรือแจ้ง main ไม่แอบแก้
