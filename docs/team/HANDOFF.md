# HANDOFF — สถานะล่าสุดสำหรับเครื่องมือใดก็ได้ที่เพิ่งเปิด repo

> อัปเดต: 2026-12-21 (เวลาไทย) โดย Main / Lead (Antigravity · Gemini Neon · อัปเกรดโครงสร้างทีม v2) · ฐาน `main` ที่ `79437e0` (ข้อมูล production/PR ด้านล่างยึดตามบันทึก 2026-12-19)
> **รอบที่กำลังทำ:** อัปเกรดทีม Sub-Agents เป็นมาตรฐาน **v2 (Dual-Harness Relay + Hot-Swap + Gemini Helium)** บน branch `chore/upgrade-agent-team-v2` (เอกสาร/agent config ล้วน · ไม่แตะโค้ดแอป) · งานฟีเจอร์ก่อนหน้า: Web Push (`v1.4.0`) · backlog Perf/UX อยู่ที่ [GitHub Issue #67](https://github.com/ieatbaozi-stack/maewmeet/issues/67) · repo เป็น **Public แล้ว** (2026-12-06) · **นโยบาย Dependabot: security updates + auto-merge patch/minor** (boss ตัดสิน 2026-12-06 · §4)
> **กติกา:** อัปเดตไฟล์นี้พร้อม PR งานหลัก · เมื่อ boss รัน `scripts/release.ts <ver>` สคริปต์จะขยับเลขรุ่นในไฟล์นี้ให้อัตโนมัติ (ไม่ต้องเปิด PR เอกสารตามหลัง release หรือ PR จด `/api/health`)

## 0. Active Relay & Hot-Swap State (สำหรับผู้รับไม้ต่อ)
- **Active Harness:** Antigravity (`Gemini Neon`) — *(ห้ามรัน 2 Harness ซ้อนกัน · ดู 4-Step Takeover Protocol ใน `AGENTS.md` / `CLAUDE.md`)*
- **Active Branch:** `chore/upgrade-agent-team-v2` (แตกจาก `main`)
- **Active Track & Scope:** Track S/M (Docs & Agent Config Only — อัปเกรดทีม v2: ยุบ `auth` เข้า `platform`, เพิ่ม `tech-lead`, ปรับ `security` เป็น STRICT Read-Only, เพิ่ม Speed Tracks / SHA Verification / Two-Strike / Hot-Swap)
- **Last Verified Commit SHA:** `1c43d5f` (`chore: upgrade sub-agent specs and Antigravity wrappers to team v2`)
- **Next Action:** เปิด PR `chore/upgrade-agent-team-v2` เข้า `main` รอ boss ตรวจและ merge → หลัง merge เริ่มรอบถัดไปด้วยมาตรฐาน v2 ครบชุด

## 1. Production
- เวอร์ชันล่าสุดที่ออกแล้ว: **v1.4.0** (tag → `79437e0` · CHANGELOG `[1.3.0] - 2026-12-07` · ตรวจ `git tag` 2026-12-08) (ปรับเลขรุ่นอัตโนมัติโดย `scripts/release.ts` · ดูประวัติและ tag จริงใน `CHANGELOG.md` และ `git tag`)
- รุ่นที่ยืนยันบน prod ล่าสุด: **v1.3.0** ตามรายงานของ main (`/api/health` = 1.3.0 · ตรวจ 2026-12-07 · secretary ยังไม่ได้ตรวจซ้ำ) · รุ่นก่อนหน้า: **v1.2.0** — boss ยืนยัน `/api/health = 1.2.0` และทดสอบบนเครื่องจริงแล้ว (2026-11-29) · รุ่นก่อนหน้าที่ยืนยันแล้ว: v1.1.1 (tag `v1.1.1` → `7f4c853`, 2026-11-25)
- `/api/health` บน prod: `.github/workflows/keepalive.yml` ตรวจอัตโนมัติทุก 12 ชม. — ไม่ต้องเปิด PR แยกเพื่อจดผลอีก (boss อนุมัติ 2026-11-25)
- โหมด: **maintenance mode** (ดู `docs/NEXT_PHASE.md`) · งานที่ทำคือแก้บั๊ก/security และงานที่ boss เห็นชอบแล้ว

## 2. Pull Request
| PR | หัวข้อ | สถานะ (ตรวจจาก `git log` / `gh pr view` 2026-11-29) |
|---|---|---|
| #42 | R18 แชร์นัดให้คนนอกกลุ่ม → v1.0.0 | MERGED (`1b07381`) → tag `v1.0.0` (`c906d09`) |
| #43 | docs post-release v1.0.0 (R18 closed) | MERGED (`29534c2`) |
| #44 | DUALTOOL (`docs/antigravity-team`) Claude Code + Antigravity | MERGED (`55469e5`) |
| #45 | `fix/post-v1-polish`: F18 `guest.goingHint` + eslint worktree ignore | MERGED (`68c181d`) → tag `v1.0.1` (`80856c2`) |
| #46 | `docs/release-1.0.1`: เอกสารหลังออกรุ่น v1.0.1 | MERGED (`e71f62c`) |
| #47 | `docs/v1.0.1-verify`: ยืนยัน deploy v1.0.1 + ปิดหมายเหตุ F18 | MERGED (`f5b23ab`) |
| #48 | `docs/ics-import-contract`: สัญญา `ICS_IMPORT_CONTRACT.md` (v1.1.0) | MERGED (`65ccfa9`) |
| #49 | `feat/ics-import`: นำเข้าไฟล์ .ics เป็นเวลาไม่ว่าง (v1.1.0) | MERGED (`2d2b93b`) → tag `v1.1.0` (`87f7db0`) · `gh pr checks 49` ทุกรายการ pass |
| #50 | `docs/release-1.1.0`: เอกสารหลังออกรุ่น v1.1.0 (DOCS_SYNC §3) | MERGED (`b5a2c3d`) |
| #51 | `docs/handoff-1.1.0`: ปรับ HANDOFF + หัวรายงาน qa-ics-import | MERGED (`a36b9b2`) |
| #52 | `fix/post-v1.1-polish`: ปิดปุ่มเลือกเร็ว ICS + ADR 0017 (809) + ผลเครื่องจริง | MERGED (`6a18e09`) → tag `v1.1.1` (`7f4c853`) · `gh pr checks 52` 12/12 pass |
| #53 | `docs/release-1.1.1`: เอกสารหลังออกรุ่น v1.1.1 | MERGED (`fcbccd6`) · CI main pass (`45456461197`) |
| #54 | `feat/v1.2-ics-rrule`: ICS RRULE/EXDATE/RECURRENCE-ID, END:VCALENDAR, actor-first large-body guard & streamlined release flow (v1.2.0) | MERGED (`cc30571`, 2026-11-25 05:43 เวลาไทย) |
| #55 | `feat/v1.2-ics-rrule`: cap MONTHLY COUNT CPU DoS (security M1) + รายงาน qa/security v1.2 | MERGED (`9273af1`, 2026-11-25 16:35 เวลาไทย) · security re-check M1 PASS (`372839c`) |
| #56 | `chore/antigravity-agent-wrappers`: Antigravity thin wrappers (`.agents/`) + Gemini 4 model routing | MERGED (`4dea5fb`, 2026-11-26 00:42 เวลาไทย) · ไม่แตะ `.claude/` |
| #57 | `docs/sync-v1.2.0`: ซิงก์เอกสารหลัง v1.2.0 | MERGED (`bd290ca`) |
| #58 | `fix/e2e-month-boundary`: แก้ e2e `pickFormDate` ข้ามเดือน (ชนปุ่ม `cal-next`) | MERGED (`789616f`) · CI main เขียวที่ `789616f` (รายงานจาก main) |
| #59 | `fix/v1.2.1-cleanup`: เก็บงานค้างหลัง v1.2.0 ([V1_2_1_CONTRACT.md](../contracts/V1_2_1_CONTRACT.md)) | MERGED (`f22ade2`) → release `245e415` → tag `v1.2.1` · qa รอบ 2 ผ่าน · security รอบ 3 ผ่านแบบมีข้อสังเกต (L2 ตัดสินแล้ว ไม่ทำ) |
| #60 | Dependabot: `cross-spawn` 7.0.6 → 7.1.2 (dev) | MERGED (`66cfc4c`, 2026-12-01) · CI ฝั่ง PR เขียว · CI `main` run `46740891408` แดงจาก **เทสต์ไม่นิ่ง** `tests/e2e/r6e-loading.spec.ts:155` (379 ms < 385 ms) ไม่เกี่ยวกับ dependency — boss ตัดสินไม่รันซ้ำ (ประหยัดนาที) แก้ในรอบถัดไป |
| #68 | `docs/next-perf-backlog`: ย้าย backlog Perf/UX ไปเป็น Issue #61–#67 + sync PROGRESS/HANDOFF | MERGED (`ee6153f`, 2026-12-06) · branch `docs/next-perf-backlog` ลบแล้ว (local+origin) |
| #69 | Dependabot: `ws` 8.22.0 → 8.23.1 | CLOSED 2026-12-06 (ไม่ merge) เพราะซ้ำกับ branch `fix/deps-ws-minimatch` (`58a80ea` · ws 8.23.1 + override minimatch 11.0.10) · branch `dependabot/npm_and_yarn/ws-8.23.1` ถูกลบแล้ว (ตรวจ `gh api …/branches/…` = 404) |
| #70 | `fix/deps-ws-minimatch`: Dependabot security auto-merge + ปิด alert ws #9 / minimatch #7·#8 + แก้เทสต์ไม่นิ่ง #64 | MERGED (`3ab17eb`, 2026-12-06 00:40:57 UTC) · issue #64 CLOSED · alert open = 0 (ตรวจ 2026-12-07) |
| #71 | `feat/perf-ux`: Perf/UX (หน้าโหลดเป็นแมว · ลด DB round-trip · แก้ React #419) + research Web Push | MERGED (`e4f1a4e`, 2026-12-07 09:18 UTC) → อยู่ใน v1.3.0 (`79437e0`) · `gh pr view 71` ตรวจ 2026-12-08 |

- **backlog รอบ Perf/UX ย้ายไปเป็น GitHub Issue #61–#67** (2026-12-06) · #67 = ใบหลัก · [NEXT_PERF_BACKLOG.md](NEXT_PERF_BACKLOG.md) เป็นหน้าชี้ทางเท่านั้น
- **release commit `0c96d98` `chore(release): v1.2.0`** (2026-11-25 21:31 +0700) → tag `v1.2.0` ชี้ที่ `0c96d98` (ไม่มี PR แยก)
- **งานค้างหลักยึด `docs/team/PROGRESS.md` ส่วน "เหลือ"** (ถ้าขัดกันให้ยึด PROGRESS)
- **ล้าง branch เก่าแล้ว (2026-11-25):** ลบ local 53 + remote 53 branch ที่ merge เข้า `main` แล้ว
- **ลบ branch ที่ merge แล้วเพิ่ม (2026-11-29):** `docs/sync-v1.2.0`, `fix/e2e-month-boundary`, `chore/antigravity-agent-wrappers`, `feat/v1.2-ics-rrule` (local+origin) และ `docs/public-scan` (local · รายงาน `security-public-scan.md` อยู่บน main อยู่แล้ว ไม่มีอะไรเข้า PR นี้) · origin เหลือแค่ `main`

## 3. สถานะรายการ R18 / หลัง 1.0 (ตรวจกับ git)
| ข้อ | งาน | สถานะ |
|---|---|---|
| 1 | G1 แบนเนอร์ติดตั้ง iOS + V5 UI polish (`V1_UI_AUDIT.md`) | เสร็จครบ F01–F20 (F18 ใน v1.0.1) ✔ · ยืนยันเครื่องจริงแล้ว ✔ |
| 2 | G2 Lighthouse มือถือ | qa วัดบน local prod build ผ่านทั้ง 3 หน้า (`qa-r18.md`, calendar 87) · preview จริงติด SSO |
| 3 | V2 qa + V3 security + ops release docs | qa `qa-r18.md` ผ่านแบบมีข้อสังเกต · security `security-v1.md` ผ่าน (`3c7d8c2`) ✔ |
| 4 | migration 0007 (`appointment_share_link` + `appointment_guest`) | อยู่บน main ✔ · boss รันแล้วทั้ง preview (2026-11-22) และ prod (2026-11-23 ก่อน merge #42) ✔ |
| 5 | PR #42–#60 + tag `v1.0.0`, `v1.0.1`, `v1.1.0`, `v1.1.1`, `v1.2.0`, `v1.2.1` | เสร็จครบตาม git ✔ |
| 6 | นำเข้าไฟล์ .ics (v1.1.0 + patch v1.1.1 · ไม่มี migration) | ออกรุ่นแล้ว (PR #49 `v1.1.0` · PR #52 `v1.1.1`) ✔ · boss ยืนยัน `/api/health` + `.ics` จริงบน prod ที่ v1.1.0 แล้ว ✔ |
| 7 | `.ics` RRULE/EXDATE/RECURRENCE-ID + `END:VCALENDAR` (v1.2.0 · ไม่มี migration) | ออกรุ่นแล้ว (PR #54 + #55 · release `0c96d98` · tag `v1.2.0`) ✔ · qa `qa-v1.2.md` · security `security-v1.2.md` (รอบ 2 PASS) ✔ · **prod ยืนยันแล้ว** (boss 2026-11-29) ✔ |
| 8 | รอบ v1.2.1 เก็บงานค้าง (ICS เพดาน/tz · เทสต์ W1–W3 · เอกสาร) | ออกรุ่นแล้ว (PR #59 · release `245e415` · tag `v1.2.1`) ✔ · `/api/health = 1.2.1` บน prod ยังไม่ได้ยืนยันในเอกสารนี้ (keepalive ตรวจสุขภาพอัตโนมัติ) |

## 4. งานต้องให้ boss ทำเอง
- ติดตั้ง **Node 24** และ **Python** บนเครื่อง (เทสต์ `tests/ops/health.test.ts` และ `tests/calendar/free-time.test.ts` ต้องใช้)
- **repo เป็น Public แล้ว** (`gh repo view` = `PUBLIC`, 2026-12-06) — ไม่ต้องเปลี่ยน visibility อีก
- **นโยบาย Dependabot (boss ตัดสิน 2026-12-06): security updates อัตโนมัติ + auto-merge patch/minor** — เปิด PR เฉพาะ security updates (`.github/dependabot.yml` · version updates ปิด) และ `.github/workflows/dependabot-auto-merge.yml` merge เอง (patch/minor) เมื่อ required checks ผ่านครบ · major ไม่ merge เอง (main รวบตอนต้นรอบงาน) · รายละเอียด `docs/OPERATIONS.md`
- **สถานะ (ตรวจ `gh api` 2026-12-07):** `automated-security-fixes` = `enabled: true` (เปิดคืนแล้ว) · `allow_auto_merge` / `delete_branch_on_merge` ตรวจล่าสุด 2026-12-06 · ยังไม่ได้ยืนยันว่า Vercel deploy จาก commit ของ bot — ต้องดูหลัง Dependabot PR แรกถูก merge
- **Dependabot alerts open = 0** (ตรวจ 2026-12-07 · หลัง PR #70 merged) — alert เดิม 3 รายการ (ws #9 · minimatch #7/#8) ปิดแล้ว
- **alert ใหม่ในอนาคต:** main รวบไปทำตอนต้นรอบงานที่วางแผน (ไม่เปิดรอบแยก) · ไม่ขอให้ boss ตรวจ PR ของ bot
- workflow `ci` และ `keepalive` ยังเปิดอยู่ทั้งคู่ (keepalive ใช้ ~60 นาที/เดือน · `ci` รันเฉพาะเมื่อมี PR หรือ push `main`)
- **เทสต์ไม่นิ่ง #64** (`r6e-loading.spec.ts:155`) — issue CLOSED แก้ใน PR #70 · ผล CI ของ `3ab17eb` ยังไม่ได้ตรวจในรอบนี้

## 5. รอบปัจจุบัน
- **รอบที่กำลังทำ: Web Push** (branch `feat/web-push` จาก `main` `79437e0` · ผ่าน `qa` + `security` ทั้งรอบเต็มและรอบตรวจซ้ำ `599870f`/`a8aad74` แล้ว · boss รัน migration `0008` บน preview แล้ว 2026-12-19 และตัดสินใจข้ามการทดสอบมือ preview ไปทดสอบบน production หลัง merge) · เหลือ: CI PR เขียว → boss ตั้ง env VAPID Production + รัน migration `0008` บน prod → boss merge → ออกรุ่น **v1.4.0** → ทดสอบบนมือถือจริงบน production · รายละเอียดดู [PROGRESS.md](PROGRESS.md) หัวข้อ "เหลือ"
- โปรเจกต์ยังอยู่ในโหมดดูแล (maintenance mode) · v1.3.0 เป็นรุ่นล่าสุดที่ออกแล้ว
- **งานถัดไปที่ boss จดไว้:** ลื่นขึ้น/เร็วขึ้นทั้งหน้าบ้านและหลังบ้าน โดยความถูกต้องและความปลอดภัยเท่าเดิม → **[GitHub Issue #67](https://github.com/ieatbaozi-stack/maewmeet/issues/67)** (ใบหลัก) · รายการย่อย #61–#66 · หน้าชี้ทาง [NEXT_PERF_BACKLOG.md](NEXT_PERF_BACKLOG.md) (ยังไม่มี contract · รายการที่ต้องให้ boss ตัดสินอยู่ที่ #66) · รวมแก้เทสต์ไม่นิ่ง `r6e-loading.spec.ts:155` (#64) ไว้ในรอบเดียวกัน
- งานอื่นนอกจากนี้เกิดจากบั๊ก/security หรือที่ boss เห็นชอบแล้วเท่านั้น
- **บทเรียนที่ยึดใช้:** PR จาก Antigravity ต้องตรวจว่าไม่ค้าง Draft ก่อนให้ boss merge · บน Windows รอ CI บน `main` เขียวแล้วค่อยออกรุ่น (ไม่ใช้ `--skip-gates` ถ้าไม่จำเป็น) · หลังรัน `scripts/release.ts` ต้อง `git push origin main` และ `git push origin vX.Y.Z` ครบทั้งสองคำสั่ง · ไม่เปิด PR เอกสารตามหลัง release และไม่เปิด PR จด `/api/health`

## 6. วิธีเริ่มงานถัดไป (มาตรฐานทีม v2)
- **ก่อนแตะโค้ดทุกครั้งเมื่อสลับ Harness หรือรับไม้ต่อ (4-Step Takeover Protocol):** (1) รัน `git status`, `git diff`, `git log -n 5 --stat` → (2) อ่าน Contract ที่เปิดอยู่และไฟล์นี้ (`HANDOFF.md`) → (3) รัน Targeted Test/Gate ตรวจสถานะจริง → (4) สรุปหน้างาน + แผนจัดการไฟล์ค้าง + ขั้นถัดไปให้ `boss` แล้วทำต่อจาก Task `[ ]` แรก
- **Claude Code:** อ่าน `CLAUDE.md` → `docs/team/TEAM.md` → `docs/team/PROCESS.md` → contract ของรอบ → ไฟล์นี้
- **Antigravity:** อ่าน `AGENTS.md` ก่อน (หรือ `.agent/rules/maewmeet.md`) แล้วต่อที่ `CLAUDE.md` · `.agents/MODEL_ROUTING.md` · `docs/team/PROGRESS.md` (มี thin wrappers ครบ 10 บทบาทใน `.agents/agents/`)
- **Speed Tracks (S / M / L):** ระบุ `Track` ที่หัว Contract ทุกครั้ง · Track L (Schema/Auth/RBAC/API/ข้อมูลคน/ความลับ) ต้องผ่าน `tech-lead` + `qa` ∥ `security` (STRICT Read-Only รายงานส่วนตัวในแชท ไม่เขียนช่องโหว่ลง public repo · ฝั่ง Antigravity ต้องผ่าน Claude Code `security` ก่อน merge เว้นแต่ `boss` ยกเว้น)
- **Crash-Safe Micro-Commits:** จบ 1 Task ย่อย = `git commit` + ติ๊ก `[x]` ใน Contract ทันที · จบเฟสอัปเดต Commit SHA ใน `## Execution Log & Checkpoint`
- ทุกงานมี contract (Track S ใช้ Micro-Contract 5 บรรทัดได้) → branch → PR → **หยุด** · ห้าม push `main` · ห้าม merge · ห้าม tag/release
- ประตูสุดท้ายเป็นของ boss: merge และรัน `npx tsx scripts/release.ts <เลข>` แล้ว push tag เอง

## 7. กติกาที่ไม่เปลี่ยน
- อีเมล commit ต้องเป็น noreply `309017158+ieatbaozi-stack@users.noreply.github.com` (อีเมลปลอมทำให้ Vercel ไม่ deploy)
- ห้ามใส่ค่าลับ (token, pepper, secret) ในไฟล์นี้หรือในแชท
