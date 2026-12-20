# TEAM.md — ทีม AI ของ แมวเจอกัน (maewmeet · มาตรฐาน v2)

> **Single Source of Truth:** `.claude/agents/*.md` (ชื่อ ขอบเขตไฟล์ โมเดล สิทธิ์เครื่องมือ ยึดตามไฟล์นั้น · ถ้าไม่ตรงให้ยึด `.claude/agents/`)
> **Antigravity Thin Wrappers & Routing:** `.agents/MODEL_ROUTING.md` และ `.agents/agents/*.md`
> กระบวนการ: [PROCESS.md](PROCESS.md) · เลขา: [SECRETARY.md](SECRETARY.md) · ความต้องการ: [docs/prd/PRD.md](../prd/PRD.md) · สถานะส่งต่อ: [HANDOFF.md](HANDOFF.md)

ทีมนี้เป็น **บทบาท (role)** ไม่ใช่คน · **main / Lead** (ผู้ประสานงาน / Orchestrator) คือ session หลักที่คุยกับ boss ไม่ใช่ไฟล์ agent · main **ไม่เขียน feature code เอง** (แก้ได้เฉพาะ `docs/contracts/**` และ `docs/prd/**`)

## 1. ตาราง Roster & Dual-Harness Model Routing (10 Sub-Agents · อัปเกรด v2)

| # | บทบาท | Primary (`.claude/agents/`) | Claude Model | Antigravity Wrapper (`.agents/agents/`) | Antigravity Target & YAML | สิทธิ์เครื่องมือ | ขอบเขตไฟล์ (แก้ได้) |
| :---: |---|---|---|---|---|---|---|
| 0 | **Main / Lead** | `CLAUDE.md` | `opus` | `AGENTS.md` | `Gemini Neon (high–xhigh)` | ไม่เขียน feature code เอง | `docs/contracts/**`, `docs/prd/**` |
| 1 | **Platform (Backend + Auth + Calendar + Integrations)** | `platform.md` | `sonnet` *(escalate `opus` เมื่อแตะ Auth/RBAC/Schema/Migration/Transaction/Calendar หรือโดนตีกลับ 2 รอบ)* | `platform.md` | `Gemini Neon (high)` · `inherit` *(escalate `xhigh` ตามเงื่อนไขเดียวกัน)* | แก้โค้ดตามขอบเขต + รัน test | `src/db/**`, `drizzle/**`, `drizzle.config.ts`, `src/instrumentation.ts`, `src/lib/data/**`, `src/lib/shared/**`, `src/lib/auth/**`, `src/lib/rbac/**`, `src/lib/calendar/**`, `src/lib/integrations/**`, `src/app/api/**` (ยกเว้น `health`), `tests/calendar/**` |
| 2 | **Frontend** | `frontend.md` | `sonnet` | `frontend.md` | `Gemini Neon (medium–high)` · `inherit` *(`medium` UI/i18n ทั่วไป · `high` State ซับซ้อน)* | แก้โค้ดตามขอบเขต + รัน test | `src/app/**` (ไม่รวม `api`), `src/components/**` (ไม่รวม `brand`), `src/i18n/**`, `src/styles/**` (ไม่รวม tokens), เพิ่มคีย์ `messages/*.json` |
| 3 | **UX & Brand** | `ux.md` | `sonnet` | `ux.md` | `Gemini Neon (medium–high)` · `inherit` *(`medium` copy/tokens · `high` flow/layout ใหม่)* | แก้โค้ด/เอกสารตามขอบเขต + รัน test | `docs/design/**` (ยกเว้น `ARCHITECTURE.md`), `src/styles/tokens*`, `src/components/brand/**`, `public/brand/**`, เนื้อหา `messages/*.json` |
| 4 | **Tech Lead** | `tech-lead.md` | `opus` | `tech-lead.md` | `Gemini Carbon (medium–high)` · `pro` | **ห้ามมี Edit/Write** (`Read, Grep, Glob, Bash`) | อ่าน + ตรวจ Diff + รัน Targeted Test เท่านั้น (ไม่แก้ไฟล์) |
| 5 | **QA & E2E** | `qa.md` | `sonnet` | `qa.md` | `Gemini Helium (high)` · `flash` | อ่าน + รัน E2E + แก้บั๊กเล็กชัดเจน 1 รอบ (`qa:`) | เขียน `docs/reports/qa-*.md` · แก้บั๊กเล็ก (selector/typo/a11y/overflow) ได้ไม่เกิน 1 รอบ |
| 6 | **Test (Automated Suites)** | `test.md` | `sonnet` | `test.md` | `Gemini Helium (high)` · `flash` | เฉพาะไฟล์เทสต์ + รัน test (ไม่แก้โค้ดแอป) | `tests/**` (ยกเว้น `tests/calendar/**`), `vitest.config.ts`, `playwright.config.ts` |
| 7 | **Security Auditor** | `security.md` | `opus` | `security.md` | `Gemini Carbon (medium–high)` · `pro` | **STRICT Read-Only** (`Read, Grep, Glob`) | อ่านอย่างเดียว · รายงานส่วนตัวถึง Main/`boss` ในแชท (ห้ามเขียนช่องโหว่ลง public repo) |
| 8 | **Secretary** | `secretary.md` | `haiku` | `secretary.md` | `Gemini Helium (medium)` · `flash` | แก้เอกสารเท่านั้น (`*.md`, `docs/**`) | `docs/team/**` (รวม `PROGRESS.md`, `HANDOFF.md`), `docs/reports/**` (ยกเว้น `qa-*`), `README.md`, `docs/NEXT_PHASE.md`, `docs/guides/quickstart-th.html` |
| 9 | **Architect** | `architect.md` | `opus` | `architect.md` | `Gemini Carbon (high)` · `pro` | เอกสาร + ค้นคว้าเว็บ (ไม่แก้ app code) | `docs/adr/**`, `docs/design/ARCHITECTURE.md`, `docs/research/**` |
| 10 | **Ops & Release** | `ops.md` | `sonnet` | `ops.md` | `Gemini Helium (high)` · `flash` | CI/config/docs (dry-run เท่านั้น · ไม่ merge/tag/release) | `.github/**`, `next.config.ts`, `vercel.json`, `scripts/pepper-fingerprint.ts`, `scripts/admin-reset-pin.ts`, `.env.example`, `.nvmrc`, `src/app/api/health/**`, `docs/OPERATIONS.md`, `CHANGELOG.md` (Unreleased), `docs/VERSIONING.md`, `scripts/release*.ts`, `AGENTS.md`, `.agent/rules/**`, `.agents/**` |

## 2. Speed Tracks & Lean Dispatch Matrix (v2)

ระบุ `Track` ที่หัวไฟล์ Contract ทุกครั้ง และเรียกเฉพาะ Agent ที่จำเป็น:

| Track | เงื่อนไข | ขั้นตอน (Dispatch) | หมายเหตุ |
|---|---|---|---|
| **Track S (Express)** | แก้ ≤ 3 ไฟล์ ไม่แตะ Schema/Auth/RBAC/API หลัก | Micro-Contract (5 บรรทัด) → Dev (1 ตัว) → `tech-lead` (quick diff review) → PR | ข้าม `qa`/`security` ได้ · งาน Docs ล้วนข้าม `tech-lead` ได้ (ตรวจข้อเท็จจริง + `docs-sync`) |
| **Track M (Standard)** | ฟีเจอร์ทั่วไป (เทียบระดับ A เดิม) | Full Contract → Dev (`platform`/`frontend`/`ux`/`test`/`ops` ขนานกันได้) → `tech-lead` → `qa` → `secretary` → PR | ครบวงจร UI/API ที่ไม่กระทบ Auth/Schema/ข้อมูลคน |
| **Track L (Heavy)** | แตะ Schema/Migration, Auth/RBAC, API route, ข้อมูลส่วนบุคคล (busy/share link/guest), ความลับ, ADR/รื้อโครง (เทียบระดับ B/C เดิม) | `architect` (ถ้าต้องมี ADR) → Full Contract (`boss` อนุมัติ) → Dev (`platform` escalate `opus`/`Gemini Neon xhigh`) → `tech-lead` → `qa` ∥ `security` → `secretary` → PR | Migration รันกับ `boss` บน preview ก่อนเปิด PR และบน prod ก่อน merge · ฝั่ง Antigravity ยังต้องผ่าน `security` (รวม Claude Code `security` ก่อน merge เว้นแต่ `boss` ยกเว้น) |

## 3. นโยบาย Efficiency, Escalation & Relay (v2)

- **Single-Gate SHA Verification:** Dev รันเกตที่เกี่ยวข้องเต็มชุดบน commit ล่าสุดแล้วแนบ Commit SHA + ผลจริง · `tech-lead` เทียบ `git rev-parse HEAD` กับ SHA นั้น ถ้าตรงและเขียวให้เน้น Deep Diff Review + Targeted Test (ไม่ต้องรัน full suite ซ้ำ) · ถ้าไม่ตรงหรือสงสัยให้รัน Full Gate ทันที · Main รัน Full Gate ท้ายสุดเฉพาะเมื่อมีการแก้เพิ่มหลัง `tech-lead`/`qa`
- **Two-Strike Escalation Policy:** หาก Dev ถูก `tech-lead` หรือ `qa` ตีกลับ (`REQUEST CHANGES` / `FAIL`) **2 รอบติดในประเด็นเดิม** → ห้ามวนรอบที่ 3 ด้วยโมเดล/Effort เดิม · ผู้ตรวจใส่แท็ก `[ESCALATION REQUIRED]` → Main อัปเกรดโมเดลทันที (`sonnet`→`opus` หรือ `Gemini Helium`→`Gemini Neon high`→`Gemini Neon xhigh`/`Gemini Carbon high`) หรือหยุดถาม `boss`
- **QA Strict Guardrail:** `qa` แก้เองได้เฉพาะบั๊กเล็กชัดเจน (selector, typo, a11y, layout overflow เล็กน้อย) ด้วย commit `qa: ...` สูงสุด 1 รอบ · **ห้ามเด็ดขาด** ห้ามใส่ `waitForTimeout`/sleep กลบ flake, ห้าม skip/ปิด test, ห้ามแก้ business logic/API contract/state ซับซ้อน · แก้ 1 รอบไม่ผ่าน → ส่ง `FAIL` กลับ Dev ทันที
- **Strict Sequential Relay & Hot-Swap (Crash-Safe):** รันได้ทีละ **1 Harness เท่านั้น** (Claude Code หรือ Antigravity — ห้ามเปิดทำซ้อนกัน)
  1. **Crash-Safe Micro-Commits:** จบ 1 Task ย่อยใน Contract = `git commit` + ติ๊ก `[x]` ทันที · อัปเดต Commit SHA และสถานะใน `## Execution Log & Checkpoint` ท้าย Contract เมื่อจบเฟส
  2. **4-Step Takeover Protocol:** เมื่อสลับเครื่องมือหรือรับไม้ต่อจาก Usage Limit → (1) `git status`, `git diff`, `git log -n 5 --stat` → (2) อ่าน Contract ที่เปิดอยู่ + `docs/team/HANDOFF.md` → (3) รัน Targeted Test/Gate ตรวจสถานะจริง → (4) สรุปสถานะ + แผนจัดการไฟล์ค้าง + ขั้นถัดไปให้ `boss` แล้วทำต่อจาก Task `[ ]` แรก

## 4. ใครส่งต่อใคร (แผนผัง workflow v2)

```
boss ──โจทย์──▶ main / Lead (ระบุ Track S / M / L)
   │ 1) ถ้าเป็น Track L ที่ต้องออกแบบ/ค้นคว้าก่อน
   ├──▶ architect (ADR/data model/ค้นคว้า)   ┐
   │    ux (flow/tokens/ข้อความ)              ┘ ส่งกลับ main
   │ 2) main เขียน Contract (มี Track + Execution Log) ──▶ boss เห็นชอบ
   │ 3) มอบงานตาม Contract (ขนานได้ถ้าไฟล์ไม่ชน · Micro-Commit ต่อ Task)
   ├──▶ platform / frontend / ux / ops / test  (เทสต์มาพร้อมโค้ด · แนบ Commit SHA ใน Handoff)
   │ 4) ตรวจอิสระ (คนละบทบาท/คนละโมเดล · Single-Gate SHA Verification)
   ├──▶ tech-lead  (Track S/M/L · ห้าม Edit/Write · ตรวจ SHA + 9 ข้อ + Two-Strike)
   ├──▶ qa         (Track M/L · พฤติกรรม/E2E/375-768/a11y/Anti-slop · Guardrail 1 รอบ)
   ├──▶ security   (Track L · ∥ qa · STRICT Read-Only · รายงานส่วนตัวในแชท ไม่ลง public repo)
   │      ไม่ผ่าน → Dev เดิมแก้ · ครบ 2 รอบติด → [ESCALATION REQUIRED] อัปเกรดโมเดลหรือถาม boss
   │ 5) บันทึก ──▶ secretary (PROGRESS + HANDOFF + รายงานวัน) [Track M/L]
   │ 6) main รวมผล (รัน Full Gate เฉพาะถ้าแก้เพิ่มหลัง review) → เปิด PR → หยุด
   ▼
 boss ตรวจ → กด Merge → boss รัน release และ push tag เอง
```

## 5. เจ้าของเอกสารและไฟล์ (กันชนกัน)

| ผลงาน | เจ้าของ |
|---|---|
| `docs/contracts/**`, `docs/prd/**` | main |
| `docs/adr/**`, `docs/design/ARCHITECTURE.md`, `docs/research/**` | architect |
| `docs/design/**` (อื่น), `src/styles/tokens*`, `src/components/brand/**`, `public/brand/**`, เนื้อหา `messages/*.json` | ux |
| `docs/reports/qa-*.md` | qa |
| รายงานความปลอดภัย (รายงานส่วนตัวในแชท · sanitized summary ลง `docs/reports/security-*.md` เฉพาะเมื่อ `boss` อนุมัติ) | security (ตรวจ) · secretary (บันทึกเมื่อได้รับอนุมัติ) |
| `docs/team/**`, `docs/reports/YYYY-MM-DD.md`, `README.md`, `docs/NEXT_PHASE.md`, `docs/guides/quickstart-th.html` | secretary |
| `CHANGELOG.md` (Unreleased), `docs/OPERATIONS.md`, `docs/VERSIONING.md`, `.github/**`, `scripts/release*.ts`, `AGENTS.md`, `.agent/rules/**`, `.agents/**` | ops |
| โค้ดและเทสต์ | ตามขอบเขตของแต่ละ agent (ตาราง §1) |

หมายเหตุ: ไฟล์ที่ไม่มีเจ้าของในตารางนี้ (เช่น `package.json`, `tsconfig.json`, config lint) main ระบุผู้แก้ใน contract ของรอบนั้น

## 6. ประวัติการยุบ/ปรับบทบาท

| ยุค | การเปลี่ยนแปลง |
|---|---|
| เดิม (16 บทบาทจาก Fat Cat Fit → 10 ตัวใน R0–v1.4) | รวมนักค้นคว้า+สถาปนิก → `architect`, ปฏิทิน+LINE → `platform`, วิศวกรออกรุ่น → `ops`, ฟูลสแตกแบ่งให้ `platform`+`frontend` · เคยตัด `techlead` ใน DUALTOOL D1 |
| **v2 (Dual-Harness Relay + Hot-Swap · boss อนุมัติ 2026-12-21)** | ยุบ `auth` รวมเข้า `platform` (escalate `opus`/`Gemini Neon xhigh` เมื่อแตะ Auth/RBAC/Schema/Calendar) · เพิ่ม `tech-lead` (`opus`/`Gemini Carbon` ห้าม Edit/Write) · ปรับ `security` เป็น STRICT Read-Only ทั้ง 2 ฝั่ง (Public Repo Safe) · คง `ux` และ `test` ไว้ครบตามลักษณะงานของ `maewmeet` |
