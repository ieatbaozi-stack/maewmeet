# AGENTS.md — กติกาสำหรับ AI ทุกเครื่องมือที่ทำงานใน repo maewmeet (มาตรฐานทีม v2)

ผู้อ่าน: AI ใน Antigravity (Gemini Neon / Carbon / Helium), Claude Code หรือเครื่องมืออื่น · กติกาเดียวกันทุกเครื่องมือ (Dual-Harness Parity) · คุยกับ boss เป็นภาษาไทย สั้น ตรง ไม่ฟุ้ง
ต้นฉบับกติกาละเอียด: [CLAUDE.md](CLAUDE.md) · [docs/team/TEAM.md](docs/team/TEAM.md) · [docs/team/PROCESS.md](docs/team/PROCESS.md) · [.agents/MODEL_ROUTING.md](.agents/MODEL_ROUTING.md) · สถานะงาน [docs/team/PROGRESS.md](docs/team/PROGRESS.md) · สถานะส่งต่อ [docs/team/HANDOFF.md](docs/team/HANDOFF.md) · ความต้องการ [docs/prd/PRD.md](docs/prd/PRD.md) · เอกสารตาม [docs/contracts/DOCS_SYNC_CONTRACT.md](docs/contracts/DOCS_SYNC_CONTRACT.md)
ถ้าไฟล์นี้ขัดกับ `CLAUDE.md` ให้ยึด `CLAUDE.md` แล้วแจ้ง boss · โฟลเดอร์ `Pre-start/` อ่านได้ ห้ามแก้ ห้ามอ้างแทนเอกสารที่ root

## 1. กฎเหล็ก (ย่อ — ละเมิดแล้วงานถูกตีกลับ)
1. ไม่มี contract ไม่มีโค้ด (`docs/contracts/*_CONTRACT.md` ระบุ `Track: S | M | L` + `## Execution Log & Checkpoint` · Track S เล็กมากใช้ Micro-Contract 5 บรรทัดใน PR ได้)
2. แตะเฉพาะไฟล์ในขอบเขตบทบาท (§4) ต้องแก้นอกขอบเขต → หยุดแล้วถาม/แจ้ง
3. เทสต์มาพร้อมโค้ดในงานเดียวกัน
4. ตรวจงานตัวเองก่อนส่ง แนบ Handoff Certificate (แม่แบบใน `PROCESS.md`) พร้อม **Commit SHA (`git rev-parse HEAD`)** และผลคำสั่งจริง · ห้ามเขียนว่า "ผ่าน" ถ้าไม่ได้รัน ห้ามแต่งตัวเลข
5. คนทำกับคนตรวจเป็นคนละบทบาทและคนละโมเดล (§6) · `tech-lead` ห้ามมี Edit/Write · `security` เป็น STRICT Read-Only และห้ามเขียนช่องโหว่ที่ยังไม่แก้ลง public repo
6. สิทธิ์ตรวจที่เซิร์ฟเวอร์เสมอ (ซ่อนปุ่มใน UI ไม่นับ) ผ่าน policy กลางใน `src/lib/rbac/**`
7. ความลับอยู่ใน env เท่านั้น · `.env.example` ไม่มีค่าจริง · ห้าม log PIN/token/hash/VAPID private key · ห้ามให้ boss ส่งค่าลับในแชท
8. Schema เปลี่ยนด้วย migration แบบมีเวอร์ชัน (Drizzle) เท่านั้น · ห้ามเดาข้อมูลในฐานจริง
9. เวลา/วันที่: เก็บ UTC + วันที่ท้องถิ่นแยก (ดีฟอลต์ Asia/Bangkok) ใช้ `src/lib/calendar` เท่านั้น ห้ามคำนวณวันด้วย string/`new Date()`
10. ส่งงานเป็น PR แล้วหยุด: ทำบน branch แยก · ห้ามทำ/commit/push บน `main` · ห้าม merge PR เอง · ห้ามสร้าง tag/release — boss merge และออกรุ่นเอง
   - **ข้อยกเว้น (boss ตัดสิน 2026-12-06):** PR ของ Dependabot (security update · patch/minor) merge อัตโนมัติด้วย `.github/workflows/dependabot-auto-merge.yml` เมื่อ required checks ผ่านครบ · agent ยังห้าม merge PR ของตัวเอง และห้ามขอให้ boss review/merge PR ของ bot · งานที่ boss สั่ง boss review + merge เองเหมือนเดิม

UI มี 2 ภาษา (ไทย/อังกฤษ) × 2 ธีม (สว่าง/มืด) — ห้าม hard-code ข้อความในคอมโพเนนต์ ทั้งสองภาษาต้องเป็นธรรมชาติ ไม่แปลตรงตัว (ดู [docs/design/UI_DIRECTION.md](docs/design/UI_DIRECTION.md))

## 2. เรื่องที่ boss ตัดสินแล้ว (ไม่ต้องถามซ้ำ)
- อีเมล commit ต้องเป็น `309017158+ieatbaozi-stack@users.noreply.github.com` เท่านั้น — อีเมลปลอมทำให้ Vercel ไม่ deploy
- Migration: รันกับ boss บน preview ก่อนเปิด PR และบน prod ก่อน merge แล้วค่อยบอกว่าพร้อม merge
- ลบถาวรใน UI ต้องยืนยันแบบพิมพ์คำ (type-to-confirm) ห้ามกดครั้งเดียว
- Repo เป็น **Public แล้ว** — ห้ามเขียนรายละเอียดช่องโหว่ที่ยังไม่แก้หรือ PoC ลงไฟล์ใน repo (`security` รายงานส่วนตัวในแชทเท่านั้น)
- เอกสารตาม DOCS_SYNC ครบใน PR งานหลักเลย · ตอนออกรุ่น `scripts/release.ts` ขยับเลขรุ่นในเอกสารหลักทั้ง 5 ไฟล์ให้ใน commit เดียว (**ไม่เปิด PR เอกสารตามหลัง release** และ **ไม่เปิด PR เพื่อจด `/api/health`** — `keepalive.yml` ตรวจอัตโนมัติ)
- ประหยัด token ได้เฉพาะวิธีที่ไม่ลดคุณภาพ ห้ามข้ามเทสต์/ผู้ตรวจ · เปิดแชตใหม่ต่อรอบ
- boss merge และออกรุ่นเอง: `npx tsx scripts/release.ts <ver> --skip-gates` แล้ว push tag · AI เสนอเลขเวอร์ชันได้ (ดู [docs/VERSIONING.md](docs/VERSIONING.md)) แต่รันได้เฉพาะ `--dry-run`

## 3. Speed Tracks, Efficiency & Hot-Swap (v2)
### Speed Tracks & Lean Dispatch Matrix
| Track | เงื่อนไข | ขั้นตอน (Dispatch) | หมายเหตุ |
|---|---|---|---|
| **Track S (Express)** | แก้ ≤ 3 ไฟล์ ไม่แตะ Schema/Auth/RBAC/API หลัก | Micro-Contract (5 บรรทัด) → Dev (1 ตัว) → `tech-lead` (quick diff review) → PR | ข้าม `qa`/`security` ได้ · งาน Docs ล้วนข้าม `tech-lead` ได้ |
| **Track M (Standard)** | ฟีเจอร์ทั่วไป (เทียบระดับ A เดิม) | Full Contract → Dev (ขนานกันได้ถ้าไฟล์ไม่ชน) → `tech-lead` → `qa` → `secretary` → PR | แยกโมเดลตรวจตาม `.agents/MODEL_ROUTING.md` |
| **Track L (Heavy)** | แตะ Schema/Migration, Auth/RBAC, `src/app/api/**`, ข้อมูลคน (busy/share link/guest), ความลับ, ADR/รื้อโครง (เทียบระดับ B/C เดิม) | `architect` (ถ้าต้องมี ADR) → Full Contract (`boss` อนุมัติ) → Dev (`platform` escalate `opus`/`Gemini Neon xhigh`) → `tech-lead` → `qa` ∥ `security` → `secretary` → PR | Migration รันกับ `boss` ตาม §2 · ฝั่ง Antigravity ต้องผ่าน Claude Code `security` 1 ครั้งก่อน merge (เว้นแต่ `boss` ยกเว้น) |

ไม่แน่ใจว่า Track ไหน → ใช้ Track สูงกว่า หรือถาม boss

### Single-Gate SHA Verification & Two-Strike Escalation
- **Single-Gate SHA Verification:** Dev รันเกตที่เกี่ยวข้องเต็มชุดบน commit ล่าสุดแล้วแนบ **Commit SHA + ผลจริง** ใน Handoff/Contract · `tech-lead` เช็กว่า `HEAD` ตรงกับ SHA นั้นหรือไม่ (ตรง+เขียว = เน้น Deep Diff Review + Targeted Test · ไม่ตรง/สงสัย = รัน Full Gate ทันที) · Main รัน Full Gate ท้ายสุดเฉพาะเมื่อมีการแก้โค้ดเพิ่มหลัง `tech-lead`/`qa`
- **Two-Strike Escalation:** ถูก `tech-lead`/`qa` ตีกลับ 2 รอบติดในประเด็นเดิม → ผู้ตรวจติดแท็ก `[ESCALATION REQUIRED]` → Main อัปเกรดโมเดลทันที (`Gemini Helium`→`Gemini Neon high`→`Gemini Neon xhigh`/`Gemini Carbon high` หรือ `sonnet`→`opus`) หรือหยุดถาม `boss` ห้ามวนรอบ 3 ด้วยโมเดลเดิม

### Strict Sequential Relay & Hot-Swap (Crash-Safe)
วิ่งผลัดทีละ **1 Harness เท่านั้น** (ห้ามเปิด Claude Code และ Antigravity รันซ้อนกัน):
1. **Crash-Safe Micro-Commits (ฝั่งทำ):** จบ 1 Task ย่อยใน Contract = `git commit` + ติ๊ก `[x]` ใน Contract ทันที ห้ามดองหลาย Task โดยไม่ commit · จบเฟสอัปเดต Commit SHA และสถานะใน `## Execution Log & Checkpoint` ท้าย Contract
2. **4-Step Takeover Protocol (ฝั่งรับไม้เมื่อสลับเครื่องมือหรือชน Limit):** ก่อนแตะโค้ดทุกครั้งต้องทำ 4 ขั้นเสมอ:
   1. รัน `git status`, `git diff`, `git log -n 5 --stat` ตรวจไฟล์แก้ค้างครึ่งทาง (uncommitted/dirty)
   2. อ่าน Contract ที่เปิดอยู่ (`docs/contracts/*_CONTRACT.md`) และ `docs/team/HANDOFF.md`
   3. รัน Targeted Test หรือ Gate เช็กว่าฐานปัจจุบันเขียวหรือแดงตรงไหน
   4. สรุปสถานะหน้างาน + แผนจัดการไฟล์ค้าง (ต่อยอดหรือ revert เฉพาะไฟล์ที่พัง) + ขั้นถัดไปให้ `boss` ดูสั้นๆ แล้วทำต่อจาก Task `[ ]` แรก

## 4. บทบาท → โมเดลและขอบเขตไฟล์ (Single Source of Truth: `.claude/agents/<บทบาท>.md`)
รายละเอียด YAML และ routing เต็มอยู่ที่ [.agents/MODEL_ROUTING.md](.agents/MODEL_ROUTING.md) และ wrappers ใน `.agents/agents/*.md`:

| บทบาท | Claude | Antigravity Target & YAML | ขอบเขตไฟล์ / สิทธิ์ |
|---|---|---|---|
| `Main / Lead` | `opus` | `Gemini Neon (high–xhigh)` | ผู้ประสานงาน (ไม่เขียน feature code เอง · เป็นเจ้าของ `docs/contracts/**`, `docs/prd/**`) |
| `platform` | `sonnet` *(esc. `opus`)* | `Gemini Neon (high)` · `inherit` *(esc. `xhigh`)* | `src/db/**`, `drizzle/**`, `drizzle.config.ts`, `src/instrumentation.ts`, `src/lib/data/**`, `src/lib/shared/**`, `src/lib/auth/**`, `src/lib/rbac/**`, `src/lib/calendar/**`, `src/lib/integrations/**`, `src/app/api/**` (ยกเว้น `health`), `tests/calendar/**` *(รวม `auth` เดิม)* |
| `frontend` | `sonnet` | `Gemini Neon (medium–high)` · `inherit` | `src/app/**` (ไม่รวม `api`), `src/components/**` (ไม่รวม `brand`), `src/i18n/**`, `src/styles/**` (ไม่รวม tokens), เพิ่มคีย์ `messages/*.json` |
| `ux` | `sonnet` | `Gemini Neon (medium–high)` · `inherit` | `docs/design/**` (ยกเว้น `ARCHITECTURE.md`), `src/styles/tokens*`, `src/components/brand/**`, `public/brand/**`, เนื้อหา `messages/*.json` |
| `tech-lead` | `opus` | `Gemini Carbon (medium–high)` · `pro` | **ห้ามมี Edit/Write** (`Read, Grep, Glob, Bash` · ตรวจ SHA + Diff 9 ข้อ + Two-Strike) |
| `qa` | `sonnet` | `Gemini Helium (high)` · `flash` | รายงาน `docs/reports/qa-*.md` + แก้บั๊กเล็กชัดเจนได้สูงสุด 1 รอบ (`qa:`) · ห้าม `waitForTimeout`/skip/แก้ logic ซับซ้อน |
| `test` | `sonnet` | `Gemini Helium (high)` · `flash` | `tests/**` (ยกเว้น `tests/calendar/**`), `vitest.config.ts`, `playwright.config.ts` (ไม่แก้โค้ดแอป) |
| `security` | `opus` | `Gemini Carbon (medium–high)` · `pro` | **STRICT Read-Only** (`Read, Grep, Glob`) · รายงานส่วนตัวในแชท ห้ามเขียนช่องโหว่ลง public repo |
| `secretary` | `haiku` | `Gemini Helium (medium)` · `flash` | `docs/team/**` (`PROGRESS.md`, `HANDOFF.md`, `TEAM.md`), `docs/reports/**` (ยกเว้น `qa-*`), `README.md`, `docs/NEXT_PHASE.md`, `docs/guides/quickstart-th.html` |
| `architect` | `opus` | `Gemini Carbon (high)` · `pro` | `docs/adr/**`, `docs/design/ARCHITECTURE.md`, `docs/research/**` (ไม่แก้ app code/migration) |
| `ops` | `sonnet` | `Gemini Helium (high)` · `flash` | `.github/**`, `next.config.ts`, `vercel.json`, `scripts/pepper-fingerprint.ts`, `scripts/admin-reset-pin.ts`, `.env.example`, `.nvmrc`, `src/app/api/health/**`, `docs/OPERATIONS.md`, `CHANGELOG.md` (Unreleased), `docs/VERSIONING.md`, `scripts/release*.ts`, `AGENTS.md`, `.agent/rules/**`, `.agents/**` |

ไฟล์ที่ไม่มีเจ้าของ (เช่น `package.json`, `tsconfig.json`, config lint) → ให้ contract ของรอบระบุผู้แก้ ไม่ใช่แก้เองตามใจ

## 5. วิธีเรียก Sub-Agent หรือสวมบทบาท
- **เมื่อใช้ Antigravity ที่มี Sub-Agent:** เรียก thin wrapper ใน `.agents/agents/<บทบาท>.md` ตาม routing ใน `.agents/MODEL_ROUTING.md` (ให้ sub-agent อ่าน `.claude/agents/<บทบาท>.md` เต็มไฟล์ก่อนทำ)
- **เมื่อสวมบทบาทในเซสชันเดียว (ถ้าเครื่องมือไม่มี sub-agent):** เลือกบทบาทตามตาราง §4 → อ่าน `.claude/agents/<บทบาท>.md` ทั้งไฟล์ → ทำทีละบทบาท commit แยกด้วย `user.name=<บทบาท>` + แนบ Handoff Certificate พร้อม Commit SHA · ห้ามสวมบทบาทตรวจ (`tech-lead`/`qa`/`security`) กับงานที่ตัวเองเพิ่งเขียนในแชตเดียวกัน

## 6. ผู้ตรวจ (Cross-Model Review)
- แยกบทบาทและโมเดลจากผู้ทำ (`Gemini Neon` ทำ → `tech-lead` บน `Gemini Carbon` + `qa` บน `Gemini Helium` + Track L `security` บน `Gemini Carbon` / Claude Code `security`) · ถ้าตรวจแบบ manual ให้เปิดแชตใหม่คนละโมเดล
- `tech-lead` ตรวจ Commit SHA + Code Review 9 ข้อ (ห้ามแก้ไฟล์) · `qa` ตรวจพฤติกรรม/E2E/375-390-768/TH-EN/สว่าง-มืด/a11y/Anti-slop ตาม QA Strict Guardrail แล้วเขียน `docs/reports/qa-<รอบ>.md` · `security` (Track L) ตรวจแบบ STRICT Read-Only และรายงานส่วนตัวในแชทเท่านั้น

## 7. git
- branch แยกต่อ 1 contract (ชื่อแนว `feat/xxx`, `docs/xxx`, `fix/xxx`, `chore/xxx`) · ห้าม commit บน `main` · push เฉพาะ branch ตัวเอง
- commit แบบ conventional: `feat:` `fix:` `qa:` `docs:` `chore:` `test:` (Micro-Commit ต่อ 1 Task ย่อย)
- ผู้เขียน = ชื่อบทบาท + อีเมล noreply ของ boss:
  `git -c user.name=<บทบาท> -c user.email=309017158+ieatbaozi-stack@users.noreply.github.com commit -m "feat: ..."`
- trailer ท้าย message แยกสองกรณี:
  - **Claude Code (ทีม agent):** ใช้ trailer ที่ main กำหนดในรอบนั้น
  - **Antigravity:** ใช้ **ชื่อโมเดลที่ใช้จริงในแชตนั้น** ห้ามอ้างโมเดลที่ไม่ได้ใช้ เช่น `Co-Authored-By: <ชื่อโมเดลจริง> <noreply@google.com>` หรือ `<noreply@anthropic.com>`
- อย่าใช้ `git add -A` เมื่อมีไฟล์อื่นใน worktree — ระบุไฟล์ของตัวเอง · ห้าม `git stash`/สลับ branch ถ้าไม่ได้รับมอบ
- เปิด PR แล้ว **หยุด** · คำอธิบาย PR ต้องมี: Track · เปลี่ยนอะไร · ผลเทสต์จริง (Commit SHA + คำสั่ง + ผลลัพธ์) · ผลตรวจจากผู้ตรวจอิสระ · หัวข้อ "เอกสาร" ตาม DOCS_SYNC · บทบาทและโมเดลที่ใช้ทำ/ตรวจ

## 8. คำสั่งตรวจคุณภาพ (ทุกคำสั่งอยู่ใน `package.json`)
| เกต | คำสั่ง |
|---|---|
| Lint | `npm run lint` |
| Typecheck | `npm run typecheck` |
| Unit/Integration (เฉพาะไฟล์) | `npx vitest run <ไฟล์> --reporter=agent` |
| Unit/Integration (ทั้งชุด) | `npm test` — รันชุดที่เกี่ยวข้องเต็มหนึ่งครั้งบน commit ล่าสุดก่อนส่ง |
| Build | `npm run build` |
| E2E (Playwright, viewport 375/390/768) | `npm run test:e2e -- --reporter=line` |
| Migration | `npm run db:generate` (สร้าง) · `npm run db:check` (ตรวจ) |
| คอนทราสต์ tokens | `npm run contrast` |
| เอกสารตรงของจริง | `npx vitest run tests/ops/docs-sync.test.ts tests/ops/operations-doc.test.ts --reporter=agent` |

## 9. ข้อจำกัดเครื่อง Windows ของ boss (ปัญหาเดิม — รายงานตามจริง ยึดผล CI)
- checkout เป็น CRLF ทำให้ `tests/security/config-hygiene.test.ts` ข้อ permissions ล้ม
- `tests/release` ส่วน CLI ล้มเพราะ `.bin/tsx` ENOENT
- `npm test` ทั้งชุดมี EPERM/timeout จำนวนมาก
- ความล้มเหลวเหล่านี้ให้อ้างถึง ไม่ต้องสืบซ้ำ และห้ามแก้เทสต์/config เพื่อให้ผ่านบนเครื่องเดียว · ผลจริงดูจาก CI (`.github/workflows/ci.yml`)

## 10. เมื่อไม่แน่ใจ
ความต้องการกำกวมหรือขัดกัน → หยุดแล้วถาม boss อย่าเดาแล้วทำต่อ · เจอบั๊กนอกขอบเขต → จดไว้ใน PR หรือแจ้ง boss ไม่แอบแก้ · วนแก้ประเด็นเดิมครบ 2 รอบ → Escalate โมเดลตาม Two-Strike Policy (ถ้ายังติดหลัง Escalate → หยุดแล้วถาม boss)
