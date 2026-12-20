# กระบวนการทำงาน Full Loop (software engineering ไม่ใช่ vibe code · มาตรฐาน v2)

หลักการ: **เขียนข้อตกลงก่อนโค้ด · เลือก Track ให้เหมาะกับขนาดงาน · ทุกงานมีเกณฑ์ผ่านที่ตรวจได้ · คนทำกับคนตรวจเป็นคนละบทบาท/โมเดล · Single-Gate SHA Verification · Crash-Safe Micro-Commits · ไม่มีอะไรเข้าโดยไม่ผ่านเกต**
ทีม: [TEAM.md](TEAM.md) · เลขา: [SECRETARY.md](SECRETARY.md) · Routing ฝั่ง Antigravity: [.agents/MODEL_ROUTING.md](../../.agents/MODEL_ROUTING.md)

> **ใช้ทุกรอบ (ตั้งแต่ 2026-11-18):** [DOCS_SYNC_CONTRACT](../contracts/DOCS_SYNC_CONTRACT.md) — เอกสารต้องตรงกับของจริงใน PR เดียวกัน · ชื่อ "Lead" ในเอกสารนี้หมายถึง main (ผู้ประสานงาน) ตาม CLAUDE.md
> **กติกาส่งงาน:** 1 contract ≥ 1 branch/PR · agent ทำบน branch ที่ main กำหนด, push เฉพาะ branch นั้น, เปิด PR แล้วหยุด · ห้าม push `main`, ห้าม merge, ห้าม tag/release · boss เป็นคน merge และออกรุ่นเอง (`npx tsx scripts/release.ts <เลข>` แล้ว push tag) · **ข้อยกเว้น:** PR ของ Dependabot (security update · patch/minor) merge อัตโนมัติเมื่อ required checks ผ่านครบ (ดู CLAUDE.md ข้อ 10) — agent ไม่ merge PR ของตัวเอง

## Speed Tracks & Lean Dispatch Matrix (v2)

ระบุ `Track` ที่หัวไฟล์ Contract ทุกครั้ง และเรียกเฉพาะ Agent ที่จำเป็น:
- **Track S (Express):** แก้ ≤ 3 ไฟล์ ไม่แตะ Schema/Auth/RBAC/API หลัก → Micro-Contract (5 บรรทัด) → Dev (1 ตัว) → `tech-lead` (quick diff review) → PR *(ข้าม `qa`/`security` ได้ · งาน Docs ล้วนข้าม `tech-lead` ได้ แต่ยังต้องตรวจข้อเท็จจริง + `docs-sync`)*
- **Track M (Standard):** ฟีเจอร์ทั่วไป → Full Contract → Dev (`platform`/`frontend`/`ux`/`test`/`ops` ขนานกันได้ถ้าไฟล์ไม่ชน) → `tech-lead` → `qa` → `secretary` → PR
- **Track L (Heavy):** แตะ Schema/Migration, Auth/RBAC (`src/lib/auth/**`, `src/lib/rbac/**`, `src/app/api/auth/**`), API route, ข้อมูลส่วนบุคคล (busy, share link, guest), ความลับ, ADR/รื้อโครง → `architect` (ถ้าต้องมี ADR) → Full Contract (`boss` อนุมัติ) → Dev (`platform` escalate `opus`/`Gemini Neon xhigh` ในจุดเสี่ยง) → `tech-lead` → `qa` ∥ `security` → `secretary` → PR *(migration รันกับ `boss` บน preview ก่อนเปิด PR และบน prod ก่อน merge)*

## กติกาที่ทำให้ไม่ใช่ vibe code

1. **ไม่มี contract ไม่มีโค้ด** — `*_CONTRACT.md` ระบุ: `Track`, เป้าหมาย, user story, API/ชนิดข้อมูล, ใครดูแลไฟล์ไหน, เกณฑ์ผ่าน (ตรวจได้ด้วยคำสั่ง/เทสต์) และ `## Execution Log & Checkpoint`
2. **เทสต์มาพร้อมโค้ด** — ทุกบทบาทที่เขียนโค้ดเขียนเทสต์ของตัวเองในงานเดียวกัน
3. **ขอบเขตไฟล์** — ห้ามแก้นอกขอบเขต ถ้าต้องแก้ให้เสนอผ่าน Lead (ยกเว้น `qa` ในขอบเขต QA Strict Guardrail)
4. **ตัดสินใจสำคัญต้องมี ADR** (`docs/adr/NNNN-*.md`) เช่น วิธีเก็บ/ตรวจ PIN, โมเดลสิทธิ์ (RBAC), การเก็บเวลา/timezone, อัลกอริทึมวันว่างร่วม, ขอบเขตการมองเห็นของ busy ข้ามกลุ่ม
5. **Schema เปลี่ยนด้วย migration แบบมีเวอร์ชันเท่านั้น** (Drizzle) — CI ต้องรันทุก migration บน DB ว่างได้ ห้าม migration ที่ย้อนข้อมูลไม่ได้โดยไม่ผ่าน Lead
6. **สิทธิ์ตรวจที่เซิร์ฟเวอร์** — ทุก API เรียก policy กลางใน `src/lib/rbac/**` (ห้ามเช็ก role กระจายเป็น if ในแต่ละ route) และมีเทสต์เมทริกซ์ role × action ครอบทุกช่อง รวมกรณี "ไม่ใช่สมาชิกกลุ่มนั้น"
7. **SemVer ตั้งแต่ v0.1.0** + CHANGELOG (`[Unreleased]`) · agent เสนอเลข boss รันสคริปต์ release และ push · ชื่อรอบงานไม่ใช่เลขเวอร์ชัน
8. **ความลับ** (DB token, session secret, LINE channel secret/token, VAPID private key) อยู่ใน env เท่านั้น มี `.env.example` ห้ามคอมมิตค่า
9. **ข้อมูลคนเป็นส่วนตัวโดยปริยาย** — ตารางว่าง/ไม่ว่างของใครมองเห็นได้เฉพาะคนในกลุ่มเดียวกัน; มีเทสต์ยืนยันว่าคนนอกกลุ่มเห็นไม่ได้
10. **เวลาเป็นจุดเสี่ยงอันดับต้น** — ใช้ไลบรารีกลาง `src/lib/calendar/**` เท่านั้น เทสต์ขอบเขต: ข้ามเที่ยงคืน, ข้ามเดือน/ปี, ช่วงหลายวัน, ทั้งวัน, เริ่ม=จบ, ปีอธิกสุรทิน
11. **ผู้ตรวจอิสระแยกบทบาทและโมเดล** — `tech-lead` (ไม่มี Edit/Write) ตรวจ Diff/สถาปัตยกรรม/SHA · `qa` ตรวจพฤติกรรมจริงบน viewport มือถือ (375/390/768px) ตาม QA Strict Guardrail · `security` (STRICT Read-Only) ตรวจความปลอดภัยใน Track L และไม่เขียนช่องโหว่ลง public repo

## Single-Gate SHA Verification (ลดรัน Full Gate ซ้ำ)

- **Dev (`platform`, `frontend`, `ux`, `ops`, `test`):** รัน Gate ที่เกี่ยวข้องเต็มชุดบน **commit ล่าสุด** แล้วแนบ **Commit SHA (`git rev-parse HEAD`) + ผลลัพธ์จริง** ใน Handoff Certificate และ `## Execution Log & Checkpoint` ท้าย Contract
- **`tech-lead`:** ตรวจว่า `git rev-parse HEAD` ตรงกับ **Commit SHA** ที่ Dev รัน Gate แล้วหรือไม่:
  - ถ้าตรงและผล Gate เขียว → เน้นอ่าน Diff เชิงลึก (9 ข้อ) + รันเฉพาะ **Targeted Test** ในจุดที่สงสัย (ไม่ต้องรัน full suite ซ้ำ)
  - ถ้าไม่ตรง, มีไฟล์แก้ค้าง หรือสงสัยว่าเทสต์หลอก/ถูกข้าม → รัน Full Gate เองทันที
- **Main:** รัน Full Gate รอบสุดท้ายก่อน Push PR **เฉพาะเมื่อมีการแก้โค้ดเพิ่มหลัง `tech-lead`/`qa`**

## ตรวจตัวเองก่อนส่ง และ Handoff Certificate (บังคับ)

ทุก agent ที่ส่งงาน ต้องทำตามนี้ **ก่อน** บอกว่าเสร็จ:

1. อ่าน "เกณฑ์ผ่าน" ใน contract รอบนั้นทีละข้อ
2. **รันคำสั่งตรวจจริง** บน commit ล่าสุด (lint, typecheck, test ที่เกี่ยวข้อง, build) และเปิดดูผลงานจริง (หน้าจอ/เอกสาร/ผล API) ไม่ใช่อ่านโค้ดตัวเองแล้วเชื่อว่าถูก
3. ไล่ตรวจกับ **เช็กลิสต์เฉพาะบทบาท** (ด้านล่าง)
4. ถ้าพบปัญหา แก้แล้วรันซ้ำ จนผ่านจริง — ไม่ผ่านให้รายงานตรงๆ ว่าไม่ผ่านพร้อมเหตุผล ห้ามปิดเงียบ
5. แนบใบรับรองนี้ท้ายงาน (ใน PR/ข้อความส่งงานถึง Lead) พร้อม **Commit SHA** — ใบรับรองที่ไม่มี SHA หรือผลคำสั่งจริงถือว่าไม่ได้ตรวจ

```markdown
## Handoff Certificate — <บทบาท> · <contract/รอบ> · <วันที่-เวลา>
- **Commit SHA (Verified):** `<git rev-parse HEAD>`
### เกณฑ์ผ่านใน contract
| # | เกณฑ์ | ผล (ผ่าน/ไม่ผ่าน) | หลักฐาน (คำสั่ง + ผลจริง / ไฟล์ / ภาพหน้าจอ) |
### คำสั่งที่รันจริง (บน Commit SHA ด้านบน)
- `npm run lint` → <ผลจริง>
- `npm run typecheck` → <ผลจริง>
- `npx vitest run <ขอบเขต> --reporter=agent` → <ผ่าน X / ทั้งหมด Y>
### เช็กลิสต์เฉพาะบทบาท  [x] ผ่านแล้ว  [ ] ไม่ผ่าน (ระบุ)
### ไฟล์ที่แก้ (ทั้งหมดอยู่ในขอบเขตของบทบาทหรือไม่)
### สิ่งที่ไม่ได้ทำ / ข้อจำกัด / ความเสี่ยงที่รู้
### ยืนยัน: ข้าพเจ้าตรวจงานนี้ด้วยตนเองตามข้างต้น และผลทั้งหมดเป็นผลจริงจากการรันบน Commit SHA ที่ระบุ
```

### เช็กลิสต์เฉพาะบทบาท (ขั้นต่ำ)
- **Platform (รวม Auth & RBAC / Calendar / Integrations):** ทุก endpoint ผ่าน policy กลาง (`src/lib/rbac/**`) · เทสต์ role×action ครบ · ไม่มี PIN/hash/token ใน log และ response · lockout/throttle มีเทสต์ · migration รันบน DB ว่างผ่าน (`npm run db:check`) · Calendar เทสต์ขอบเขตเวลาครบตามข้อ 10 + ผลว่างร่วมตรงตัวอย่างคำนวณมือ + ไม่คำนวณวันนอก `src/lib/calendar/**` · Integrations ตรวจ `X-Line-Signature` ทุก webhook / ไม่ส่ง PIN ผ่านแชท / จัดการ 429 + outbox retry มีเทสต์
- **Front-end:** ตรวจครบ 4 ชุด (TH/EN × สว่าง/มืด) · ไม่มีข้อความ hard-code · คีย์ TH/EN ครบ · ใช้ได้มือเดียวบน 375px · ปุ่มแตะ ≥ 44px · ไม่มี horizontal scroll · มีสถานะ loading/ว่าง/error ครบ · ลบถาวรต้อง type-to-confirm · ไม่มีค่าสี/ระยะที่ไม่ได้มาจาก tokens · **ผ่าน Anti-slop checklist ใน UI_DIRECTION**
- **UX & Brand:** wireframe/ตัวอย่างครบทุกสถานะ · tokens ผ่านคอนทราสต์ (ตัวอักษร ≥ 4.5:1 · `npm run contrast`) · มีภาพหน้าจอ 375/390/768 แนบ
- **OPS / TEST / Release:** CI เขียวจริงบน branch สะอาด · เอกสารคำสั่งใช้งานตามนั้นแล้วรันได้ · ไม่มี `waitForTimeout`/sleep กลบ flake · `tests/ops/docs-sync.test.ts` ผ่าน

## เกต (Definition of Done) — ทุกรอบต้องผ่านก่อนส่งงาน

| เกต | คำสั่ง/วิธีตรวจ |
|---|---|
| Lint + Typecheck | `npm run lint` · `npm run typecheck` |
| Unit/Integration | `npm test` (Vitest, DB ชั่วคราวรัน migration จริง) หรือ `npx vitest run <ไฟล์> --reporter=agent` |
| เมทริกซ์สิทธิ์ | เทสต์ role × action ครบ (super admin / group admin / moderator / member / ไม่ใช่สมาชิก / ไม่ได้ล็อกอิน) |
| เวลา/ปฏิทิน | เทสต์ขอบเขตเวลา + ตัวอย่างวันว่างร่วมที่คำนวณมือ |
| E2E มือถือ | `npm run test:e2e -- --reporter=line` (Playwright viewport 375/390/768) |
| Build | `npm run build` |
| Migration | `npm run db:check` + apply ทุก migration บน DB ว่าง |
| Docs Sync | `npx vitest run tests/ops/docs-sync.test.ts tests/ops/operations-doc.test.ts --reporter=agent` |
| A11y/UX | ปุ่มแตะ ≥ 44px, คอนทราสต์ ≥ 4.5:1 (`npm run contrast`), ใช้มือเดียวได้ในหน้าหลักและหน้าลง busy |
| UI Anti-slop | `qa` ตรวจตาม checklist ใน UI_DIRECTION พร้อมภาพหน้าจอ |
| Security (Track L) | lockout/throttle, session, invite code, privilege escalation, ข้อมูลข้ามกลุ่มไม่รั่ว (ตรวจแบบ Read-Only รายงานส่วนตัว) |
| ประสิทธิภาพ | Lighthouse มือถือบน preview: Performance/Accessibility ≥ เกณฑ์ที่ contract กำหนด (เมื่องานแตะหน้าจอหลัก) |

## Strict Sequential Relay & Hot-Swap (Crash-Safe + Takeover)

ทำงานแบบ **วิ่งผลัดทีละ 1 Harness เท่านั้น** (Claude Code หรือ Antigravity — ห้ามเปิดรันซ้อนทับกันบน branch/worktree เดียวกัน) รองรับทั้ง Clean Handoff และ Sudden Takeover (ชน Usage Limit กลางคัน):
1. **Crash-Safe Micro-Commits (ฝั่งทำ):** จบ 1 Task ย่อยใน Contract = `git commit` + ติ๊ก `[x]` ใน Contract ทันที ห้ามดองหลาย Task โดยไม่ commit · จบแต่ละ Phase ให้อัปเดต Commit SHA และสถานะใน `## Execution Log & Checkpoint (Hot-Swap State)` ท้าย Contract
2. **4-Step Takeover Protocol (ฝั่งรับไม้เมื่อสลับ Harness หรือชน Limit):** ก่อนแตะโค้ดทุกครั้งต้องทำ 4 ขั้นนี้เสมอ:
   1. รัน `git status`, `git diff`, `git log -n 5 --stat` ตรวจไฟล์แก้ค้างครึ่งทาง (uncommitted/dirty)
   2. อ่าน Contract ที่เปิดอยู่ (`docs/contracts/*_CONTRACT.md`) และ `docs/team/HANDOFF.md`
   3. รัน Targeted Test หรือ Gate เช็กว่าฐานปัจจุบันเขียวหรือแดงตรงไหน
   4. สรุปสถานะหน้างาน + แผนจัดการไฟล์ค้าง (ต่อยอดหรือ revert เฉพาะไฟล์ที่พัง) + ขั้นถัดไปให้ `boss` ดูสั้นๆ แล้วทำต่อจาก Task ที่ยังเป็น `[ ]`

## ธรรมเนียม git
- `user.name` = ชื่อบทบาท และ `user.email` = อีเมล noreply ของ boss (`309017158+ieatbaozi-stack@users.noreply.github.com`) · commit แบบ conventional · **1 contract ≥ 1 branch/PR** · main รวมผลและเปิด PR · boss merge และออกรุ่นเอง · เอกสารล้วนไม่ต้องออกรุ่น

## รูปแบบ CONTRACT (แม่แบบ v2)
```markdown
# <ชื่อรอบ>_CONTRACT.md
> Track: S | M | L · สถานะ: รอ boss เห็นชอบ / boss เห็นชอบแล้ว (YYYY-MM-DD)

## เป้าหมาย / user stories ที่ครอบคลุม
## ขอบเขต (ทำ / ไม่ทำ)
## API & ชนิดข้อมูล
## ความรับผิดชอบไฟล์ (บทบาท → ไฟล์)
## ลำดับ/ความขึ้นต่อกัน (อะไรขนานได้)
## เกณฑ์ผ่าน (คำสั่ง + ผลที่คาดหวัง ทีละข้อ มีเลขข้อ ให้ Handoff Certificate อ้างได้)
## ความเสี่ยง / สิ่งที่ boss ต้องตัดสินใจ

## Execution Log & Checkpoint (Hot-Swap State)
- **Track:** S | M | L
- **Status:** Planning | In Progress | In Review | Ready for PR | Done
- **Active Harness:** Claude Code | Antigravity (<Model>)
- **Branch:** `<branch-name>`
- **Last Verified Commit SHA:** `<sha>` (Gate: `<คำสั่ง + ผลจริง>`)
- **Task Checklist:**
  - [ ] T1: <งานย่อย 1> (`<บทบาท>`)
  - [ ] T2: <งานย่อย 2> (`<บทบาท>`)
- **Next Action:** <ขั้นตอนถัดไปแบบ 1–2 บรรทัดสำหรับผู้รับไม้>
```

*(งาน Track S ขนาดเล็กมาก ใช้ Micro-Contract 5 บรรทัดในคำอธิบาย PR ได้: Track S · เป้าหมาย · ไฟล์ · เกณฑ์ผ่าน · Last Verified SHA)*

## กฎวนแก้และ Two-Strike Escalation Policy (v2)
- `tech-lead`, `qa` หรือ `security` ตีกลับ (`REQUEST CHANGES` / `FAIL`) → main มอบให้ **ผู้ทำตัวเดิม** แก้บน branch เดิม → ผู้ทำตรวจตัวเองแล้วแนบ Handoff + Commit SHA ใหม่ → กลับไปขั้นตรวจอิสระ
- **Two-Strike Escalation:** หาก Dev ถูกตีกลับ **2 รอบติดในประเด็นเดิม** → ห้ามวนรอบที่ 3 ด้วยโมเดล/Effort เดิม · ผู้ตรวจระบุ **`[ESCALATION REQUIRED]`** ในรายงาน → Main อัปเกรดโมเดลทันที (`sonnet`→`opus` หรือ `Gemini Helium`→`Gemini Neon high`→`Gemini Neon xhigh`/`Gemini Carbon high`) หรือหยุดถาม `boss`
- หากผ่านการ Escalate แล้วยังวนประเด็นเดิมเกินรอบที่ 3 → main หยุดและถาม `boss` ทันที (มักเป็นปัญหาที่ contract ไม่ใช่โค้ด)
- **QA Strict Guardrail:** `qa` แก้บั๊กเล็กเองได้ไม่เกิน 1 รอบ (เฉพาะ selector, typo, a11y, layout overflow เล็กน้อย) · ห้าม `waitForTimeout`/sleep กลบ flake · ห้าม skip test · ห้ามแก้ business logic ซับซ้อน · ไม่ผ่านใน 1 รอบ → ส่ง `FAIL` กลับ Dev
- ข้อพบ 🟡/🟢 ที่ไม่ใหญ่ แก้ในรอบนี้หรือจดเป็นงานค้างใน HANDOFF/PROGRESS ตามที่ main ตัดสิน

## เส้นทางงานเอกสารล้วน (Track S — Docs Only)
- งานที่ไม่แตะโค้ด/เทสต์/config (เช่น ดูแลเอกสารทีม, README, CHANGELOG) **ข้ามขั้น `tech-lead`, `security` และขั้น review โค้ดได้**
- ยังต้องมี branch → PR → หยุด · ยังต้องมี Handoff + Commit SHA ของผู้ทำ
- ตรวจว่าเอกสารตรงของจริง: ทุก path/คำสั่ง/ชื่อ agent/เลขเวอร์ชัน ที่เอกสารอ้างต้องมีจริง (`git ls-files`, `package.json`, `.claude/agents/`) และรัน `npx vitest run tests/ops/docs-sync.test.ts tests/ops/operations-doc.test.ts --reporter=agent` ผ่าน
- งานเอกสารไม่ต้องออกรุ่น (ตาม DOCS_SYNC)

## เช็กลิสต์ main ก่อนเปิด PR
- [ ] contract มีสถานะ "boss เห็นชอบ" และระบุ `Track` (Track S ใช้ Micro-Contract 5 บรรทัดได้) + อัปเดต `## Execution Log & Checkpoint` แล้ว
- [ ] Handoff Certificate ของผู้ทำทุกตัวครบ มี **Commit SHA** และผลคำสั่งจริง
- [ ] `tech-lead` (Track S/M/L ยกเว้น Docs ล้วน) ยืนยัน SHA + Verdict `APPROVE` / `APPROVE WITH NOTES` ไม่มี 🔴 ค้าง
- [ ] `qa` (Track M/L) verdict = ผ่าน / ผ่านแบบมีข้อสังเกต · `security` (Track L) verdict = ผ่าน / ผ่านแบบมีข้อสังเกต (รายงานส่วนตัว ไม่มีช่องโหว่ค้างใน public repo)
- [ ] หากมีการแก้โค้ดเพิ่มหลัง `tech-lead`/`qa` → main รัน Full Gate รอบสุดท้ายแล้ว
- [ ] ไม่มีใครแก้นอกขอบเขตไฟล์ · ไม่มี commit บน `main` · ไม่มี tag
- [ ] เอกสารที่เกี่ยวข้องอัปเดตใน PR เดียวกัน (DOCS_SYNC) · `secretary` อัปเดต PROGRESS และ HANDOFF แล้ว (Track M/L)
- [ ] migration (ถ้ามี): boss รันบน preview ก่อนเปิด PR และบน prod ก่อน merge
- [ ] คำอธิบาย PR มี: Track · เปลี่ยนอะไร · ผลเทสต์จริง (Commit SHA + คำสั่ง + ผล) · ผลตรวจอิสระ · หัวข้อ "เอกสาร" (DOCS_SYNC) · agent/โมเดลที่ใช้ทำและตรวจ · สิ่งที่ boss ต้องทำเอง
- [ ] เปิด PR แล้ว **หยุด** รอ boss (ห้าม merge · ห้ามออกรุ่น) · ยกเว้น PR ของ Dependabot ที่ merge อัตโนมัติตามกฎข้อ 10

## บทเรียน (จากทีมต้นแบบ + maewmeet)
- **Windows:** checkout เป็น CRLF ทำให้เทสต์ตรวจ permission ล้ม และ `.bin` ENOENT ทำให้เทสต์ CLI ล้ม — อ้างหมายเหตุเครื่อง boss ใน agent แทนสืบซ้ำ · ยึดผล CI เป็นหลัก
- **โควตา CI:** อัปโหลด artifact เฉพาะตอนเทสต์ล้ม + `retention-days` สั้น
- **อีเมล commit:** ชื่อผู้เขียนเป็นชื่อบทบาทได้ แต่อีเมลต้องเป็น noreply ที่ผูกบัญชีจริง ไม่งั้น Vercel ไม่ deploy
- **ค่าลับและ Public Repo:** ค่าลับห้ามอยู่ในแชทหรือ repo · ตั้งแต่ repo เป็น Public ห้ามเขียนรายละเอียดช่องโหว่ที่ยังไม่แก้/PoC ลงไฟล์ใน repo (`security` รายงานส่วนตัวในแชทเท่านั้น)
- **UI ที่ยังไม่ได้ยืนยันกับหน้าจอจริง:** บอก boss ตรงๆ และให้คำสั่ง/ขั้นตอนที่รันได้จริงทีละบรรทัด
- **เอกสารต้องตรงของจริงใน PR เดียวกัน** ไม่เลื่อนไปรอบหน้า (DOCS_SYNC)
- **ไม่แน่ใจ → หยุดแล้วถาม** ไม่เดาแล้วทำต่อ · เจอบั๊กนอกขอบเขต → จดผ่านเลขา ไม่แอบแก้

## กติกาสำหรับเครื่องมือ AI ทุกตัว
- กติการ่วมของ Claude Code และ Antigravity (Track S/M/L, บทบาท→ขอบเขตไฟล์, Relay/Hot-Swap, คำสั่งตรวจ) อยู่ที่ [AGENTS.md](../../AGENTS.md) และ [.agents/MODEL_ROUTING.md](../../.agents/MODEL_ROUTING.md)
- สถานะล่าสุดสำหรับเปิด repo ใหม่หรือรับไม้ต่อ: [HANDOFF.md](HANDOFF.md)

## แผนรอบงานเริ่มต้น [ประวัติ — สถานะจริงดู PROGRESS]

| รอบ | เนื้อหา | บทบาทหลัก |
|---|---|---|
| R0 | Foundation: โครงโปรเจกต์ + CI + migration + release + design tokens/ธีมพาสเทล + RBAC skeleton | Lead, Platform, OPS, TEST, UX |
| R1 | บัญชี: สมัคร/เข้าสู่ระบบด้วย PIN 6 หลัก, lockout, session, ขอ reset PIN → admin approve → ตั้งเป็น 123456 + บังคับเปลี่ยน, isadmin flag, shell หน้า super admin เฉพาะ approve reset | Platform (Auth/RBAC), Front-end, Security |
| R2 | กลุ่ม: สร้าง/แก้ชื่อ/ลบกลุ่ม, สมาชิก, บทบาท (admin/moderator/member), ชวนตรง + invite code (สร้างจากสมาชิก, แชร์ได้, ใช้เข้ากลุ่ม), ออก/เตะ | Platform, Front-end, Security |
| R3 | **Core: ปฏิทินกลุ่ม + ลง busy (ช่วงหลายวัน/ทั้งวัน/ช่วงชั่วโมง + บอกว่าทำอะไร)** มุมมองเดือน/วัน | Platform (Calendar), Front-end, TEST |
| R4 | **วันว่างร่วม + สร้างนัด** (สถานที่, pin, เวลา, RSVP) + **หน้าหลักโชว์ upcoming เด่น** | Platform (Calendar), Front-end |
| R5 | หน้า super admin เต็ม (จัดการกลุ่ม/ผู้ใช้/reset), audit log, จัดการสมาชิกในกลุ่มครบ | Platform, Front-end, Security |
| R6 | Hardening + ขัด UI/UX + ทดสอบบนอุปกรณ์จริง (มือถือ/iPad) + ความพร้อมเปิดใช้ | QA, OPS, UX, Lead |
| R7 (v1.x) | LINE: ผูกบัญชี/Login, push แจ้งเตือน reset PIN approve และนัดใหม่/เตือนก่อนนัด | Platform (Integrations), Security |
