# Security review — Dependabot auto-merge + ws/minimatch + flaky #64

- ผู้ตรวจ: Security (อิสระ ไม่ได้เขียนงานนี้) · 2026-12-06 · branch `fix/deps-ws-minimatch` HEAD `7f2b5af` · ช่วง `git diff main...HEAD` (7 commit) · เทียบ [DEPENDABOT_AUTOMERGE_CONTRACT](../contracts/DEPENDABOT_AUTOMERGE_CONTRACT.md) §0–§5 + กฎเหล็ก CLAUDE.md ข้อ 5, 7, 10
- วิธี: อ่าน workflow/config ทุกบรรทัด · อ่านซอร์สของ `dependabot/fetch-metadata` ที่ SHA ที่ pin จริง (ผ่าน `gh api`) · ดึงการตั้งค่า repo/ruleset จริง · เทียบ integrity ใน lockfile กับ registry · ไม่แก้ `src/`/`tests/`/config
- ✅ = ยืนยันด้วยการรันจริง · 📖 = ยืนยันจากการอ่านโค้ด/เอกสาร · ❓ = ยืนยันไม่ได้

## สรุป
| ระดับ | จำนวน |
|---|---|
| 🔴 ต้องแก้ (Critical/High) | 0 |
| 🟡 ควรแก้ก่อน merge (Medium) | 1 |
| 🟢 ข้อสังเกต (Low/Info) | 4 |

**Verdict: ผ่านแบบมีข้อสังเกต (PASS with findings)** — workflow ใช้ `pull_request` ไม่ใช่ `pull_request_target` · ไม่ checkout/รันโค้ด PR · สิทธิ์ระดับ workflow `{}` ระดับ job แค่ `contents`+`pull-requests: write` · action pin SHA ตรงกับ tag v3.1.0 จริง · ไม่มี script injection · fork PR สั่ง merge ไม่ได้ · auto-merge ต้องรอ required checks 9 ตัวของ ruleset (GITHUB_TOKEN ไม่อยู่ใน bypass) · lockfile มาจาก registry.npmjs.org และ integrity ตรง · `npm audit` 0
**ข้อเดียวที่ควรแก้ (🟡 M1):** ถ้า PR แบบกลุ่มถูก Dependabot อัปเดตภายหลังจน update-type กลายเป็น major ระบบจะ*ไม่ปิด* auto-merge ที่เปิดไว้แล้ว → major merge เองได้ ซึ่งขัด contract §1 A2

## ผลต่อเกต (contract §5 security)
| เกต | ผล | หลักฐาน |
|---|---|---|
| ไม่ใช้ `pull_request_target` | **PASS** | 📖 `.github/workflows/dependabot-auto-merge.yml:13` `on: pull_request` |
| least privilege | **PASS** | 📖 `:15` `permissions: {}` · `:22-24` job ได้แค่ `contents: write` + `pull-requests: write` (ขั้นต่ำที่ `gh pr merge --auto` ต้องใช้) · ✅ `gh api …/actions/permissions/workflow` → `default_workflow_permissions: read`, `can_approve_pull_request_reviews: false` · ไม่มี secret อื่นนอก `GITHUB_TOKEN` |
| ไม่ checkout/รันโค้ด PR ในงานที่มีสิทธิ์เขียน | **PASS** | 📖 ไม่มี `actions/checkout` · step มีแค่ fetch-metadata (อ่านผ่าน API) + `gh pr merge`/`gh pr comment` |
| action pin SHA | **PASS** | ✅ `gh api repos/dependabot/fetch-metadata/git/ref/tags/v3.1.0` → `object.sha = 25dd0e34f4fe68f24cc83900b1fe3fe149efef98`, `type: commit` ตรงกับ `:28` |
| script injection | **PASS** | 📖 ไม่มี `${{ }}` ใน `run:` เลย · URL และ update-type ส่งผ่าน `env` (`PR_URL`, `UPDATE_TYPE`) แล้วใช้แบบมี quote · title/branch/body ไม่ถูกนำมาใช้ใน shell |
| คนนอก/actor ปลอมสั่ง merge ไม่ได้ | **PASS (🟢 L1)** | 📖 เงื่อนไข `:21` ใช้ `pull_request.user.login` (ผู้เปิด PR) ไม่ใช่ `github.actor` · ชื่อ `dependabot[bot]` มีวงเล็บ บัญชีผู้ใช้ทั่วไปตั้งไม่ได้ · fork PR: ผู้เปิดเป็นเจ้าของ fork + token ของ fork เป็นอ่านอย่างเดียวเสมอ แม้แก้ไฟล์ workflow ใน fork ให้ตัด `if` ก็ merge ไม่ได้ · `github.repository == 'ieatbaozi-stack/maewmeet'` กันรันใน fork · fetch-metadata ตรวจซ้ำ: `pr.user.login`, ผู้เขียน commit แรก = `dependabot[bot]` และลายเซ็น verified (`src/dependabot/verified_commits.ts` ที่ SHA นี้) — ถ้าไม่ผ่าน step ล้ม → step ถัดไปไม่รัน (default `success()`) |
| major ไม่ merge เอง | **PASS ตอนเปิด PR / 🟡 M1 ตอนอัปเดต PR** | 📖 fetch-metadata `output.ts` `maxSemver()` คืนระดับสูงสุดตามลำดับ `major > minor > patch` → PR กลุ่มที่มี major ปน = `semver-major` → ไม่เปิด auto-merge · update-type ว่าง/ไม่รู้จัก → ไปทางคอมเมนต์ (fail-safe) · แต่ดู M1 |
| auto-merge ข้าม required checks ไม่ได้ | **PASS** | ✅ ruleset `main` (id 26803908, `active`, `~DEFAULT_BRANCH`): `required_status_checks` 9 ตัว = lint · typecheck · test + migration · build · contrast · e2e (Playwright) (1..4) (integration 15368 = GitHub Actions) · `bypass_actors` = RepositoryRole 5 (Admin) เท่านั้น — `github-actions[bot]` ไม่ใช่ admin จึงข้ามไม่ได้ · 📖 Dependabot PR แตะ package/workflow เสมอ → `changed-code.sh` ให้ `code=true` → build/e2e รันจริง ไม่ถูก "ข้าม" |
| repo settings | **PASS** | ✅ `{"allow_auto_merge":true,"delete_branch_on_merge":true}` (repo public) · ไม่มี branch protection แบบเก่าซ้อน (404 `Branch not protected`) |
| `dependabot.yml` เฉพาะ security | **PASS** | 📖 `.github/dependabot.yml` ทั้ง `npm`/`github-actions` ตั้ง `open-pull-requests-limit: 0` (ปิด version updates) · `groups` ใช้ `applies-to: security-updates` + `patterns: ['*']` · prefix `fix(deps)`/`chore(deps)` |
| dependency ที่ขยับ | **PASS** | ✅ `npm view ws@8.23.1` integrity `sha512-1rzWDSN0…OI9pj9PU7yCgY37auqdd4OyLofZDbkeuZmPA==` tarball `registry.npmjs.org` = lockfile · `npm view minimatch@11.0.10` integrity `sha512-L3/cjhQ5…5OdI0nu5PpuA0/WQs9Tw==` = lockfile · dep ใหม่ `@isaacs/nonrecursive-glob-match ^1.1.0` → lockfile มี 1.1.0 จาก registry อยู่แล้ว (ไม่เปลี่ยน) · `npm ls` → `ws@8.23.1` (ใต้ `@libsql/isomorphic-ws`) · `minimatch@11.0.10 overridden` · `npm audit` / `npm audit --omit=dev` → `found 0 vulnerabilities` ทั้งคู่ |
| ไม่มีความลับ/อีเมลส่วนตัวใน diff | **PASS** | ✅ grep บรรทัดที่เพิ่มหา email/token/secret/key/`ghp_`/`github_pat` → ไม่พบ (มีแต่คำว่า `GITHUB_TOKEN` และข้อความเอกสาร) · ผู้เขียน 7 commit ใช้อีเมล noreply ของ boss ทั้งหมด |
| กฎข้อ 10 ที่เพิ่ม | **PASS** | 📖 `CLAUDE.md`, `AGENTS.md`, `docs/team/PROCESS.md` ข้อยกเว้นจำกัดที่ "PR ของ Dependabot · security · patch/minor · merge โดย workflow เมื่อ checks ผ่าน" และย้ำ "agent ยังห้าม merge PR ของตัวเอง" + งานของ boss เหมือนเดิม → ไม่เปิดช่องให้ agent merge เอง |
| เทสต์ #64 | **PASS (🟢 I3)** | 📖 `tests/e2e/r6e-loading.spec.ts:142-162` เป็นเทสต์ UX ไม่ใช่การป้องกันด้านความปลอดภัย · ยังล้มถ้าขั้นต่ำ skeleton ลดลงมาก (ดู I3) · การพิสูจน์ด้วยการทำให้ skeleton สั้นลงเป็นงานของ qa |

## ข้อพบ

### 🟡 M1 — PR กลุ่มที่ถูกอัปเดตเป็น major ภายหลัง ยังคง auto-merge ที่เปิดไว้
- ที่: `.github/workflows/dependabot-auto-merge.yml:36-42` (step "Leave major for the coordinator" แค่คอมเมนต์ ไม่ปิด auto-merge)
- เหตุ: `on: pull_request` รันซ้ำทุก `synchronize` · auto-merge ของ GitHub คงอยู่หลัง push ใหม่ ถ้าผู้ push มีสิทธิ์เขียน (Dependabot มี) — ถูกปิดอัตโนมัติเฉพาะเมื่อคนไม่มีสิทธิ์เขียน push (📖 เอกสาร GitHub "Automatically merging a pull request")
- ทำซ้ำ: (1) Dependabot เปิด PR กลุ่ม `npm-security` มีแค่ patch → workflow เปิด `--auto --squash` (2) ก่อน CI จบ/ระหว่าง PR ค้าง มี advisory ใหม่ที่ต้องขยับ major ใน ecosystem เดียวกัน → Dependabot อัปเดต PR กลุ่มเดิม (force-push) (3) workflow รันซ้ำ ได้ `semver-major` → แค่คอมเมนต์ (4) auto-merge ยังเปิดอยู่ → เมื่อ checks เขียว major ถูก merge เอง ขัด contract §1 A2 "major → ไม่ merge เอง"
- ❓ ทดลองจริงไม่ได้ (ต้องมี Dependabot PR จริง)
- แนะนำ (ops): ใน step major ปิด auto-merge ก่อนคอมเมนต์ เช่น
  ```yaml
  run: |
    gh pr merge --disable-auto "$PR_URL" || true
    gh pr comment "$PR_URL" --body "..."
  ```
  (`|| true` เพราะ `--disable-auto` error เมื่อยังไม่เคยเปิด) · ใช้สิทธิ์ `pull-requests: write` ที่มีอยู่แล้ว ไม่ต้องเพิ่มสิทธิ์

### 🟢 L1 — fetch-metadata ตรวจเฉพาะ commit แรกของ PR
- ที่: `dependabot/fetch-metadata` `src/dependabot/verified_commits.ts` (`commits[0]` เท่านั้น)
- ผลกระทบ: คนที่มีสิทธิ์เขียน repo push commit เพิ่มทับ branch ของ Dependabot หลังเปิด auto-merge แล้ว → commit นั้นถูก merge ตามโดยไม่มีคนดู (checks ยังต้องผ่าน) · ความเสี่ยงต่ำ: ผู้มีสิทธิ์เขียนมีแค่ boss (Admin ซึ่ง bypass ruleset ได้อยู่แล้ว) และ agent ที่ใช้ credential ของ boss ซึ่งกฎข้อ 2/10 ห้าม push branch อื่นนอกที่ main กำหนด · ไม่ต้องแก้ในรอบนี้ (ถ้าต้องการเข้มขึ้น: ตรวจว่าผู้เขียนทุก commit ใน PR เป็น `dependabot[bot]` ก่อนเปิด auto-merge)

### 🟢 I1 — ruleset ไม่บังคับ "up to date with base"
- `strict_required_status_checks_policy: false` → PR ที่ checks ผ่านบน base เก่าอาจ merge โดยไม่รันซ้ำบน `main` ล่าสุด · เท่ากับมาตรฐานเดิมของ PR ที่ boss merge (contract ห้ามแก้ ruleset รอบนี้) · ผลข้างเคียงที่ OPERATIONS บันทึกแล้ว: merge ด้วย GITHUB_TOKEN ไม่ trigger `ci` บน push `main` จึงไม่มี run หลัง merge ตรวจซ้ำ

### 🟢 I2 — action อื่นใน `ci.yml` ยังอ้าง tag ไม่ใช่ SHA
- `ci.yml` ใช้ `actions/checkout@v7` ฯลฯ (เดิม ไม่ใช่ diff รอบนี้) · workflow ที่มีสิทธิ์เขียนตัวใหม่ pin SHA แล้วถูกต้อง · `ci.yml` สิทธิ์ `contents: read` และ `persist-credentials: false` จึงความเสี่ยงต่ำ · บันทึกไว้เท่านั้น

### 🟢 I3 — เกณฑ์ #64 เปลี่ยนจุดเริ่มวัด
- เดิม `off - on ≥ 385` (on = เห็นใน DOM) → ใหม่ `off - click ≥ 395` (`r6e-loading.spec.ts:162`) · คลิกเกิดก่อน `since` เสมอ จึงไม่ล้มปลอมบน CI ช้า แต่ถ้าช่วง "คลิก → เริ่มโหลด" ยาว บั๊กที่ลดขั้นต่ำลงเล็กน้อย (≤ ช่วงนั้น) อาจหลุด · บั๊กระดับที่คอมเมนต์ยกตัวอย่าง (250 → 100) ยังล้ม · ไม่ใช่การป้องกันด้านความปลอดภัย ให้ qa ยืนยันด้วยการทดลอง

## ยืนยันไม่ได้ (❓)
- พฤติกรรมจริงของ Dependabot PR แรก (auto-merge เกิดจริง, Vercel deploy จาก commit ของ bot, ผลของ `require_extra_approval_for_unattributed_changes`) — ต้องดูหลัง merge ตาม contract §7
- alert #7 #8 #9 ยัง `open` (✅ `gh api …/dependabot/alerts`) — คาดว่าปิดเมื่อ merge เข้า `main` (contract §4 S2)
- ไม่ได้รัน vitest/e2e ในรอบนี้ (ไม่มีโค้ดแอปเปลี่ยน · e2e ในเครื่อง Windows ไม่นิ่ง — ดูผล CI และรายงาน qa)

## คำสั่งที่รัน + ผลจริง
```
git log --oneline main..HEAD                      → 7 commit (58a80ea..7f2b5af)
gh api repos/dependabot/fetch-metadata/git/ref/tags/v3.1.0
                                                  → sha 25dd0e34f4fe68f24cc83900b1fe3fe149efef98 (commit)
gh api repos/ieatbaozi-stack/maewmeet --jq '{allow_auto_merge,delete_branch_on_merge,...}'
                                                  → allow_auto_merge true · delete_branch_on_merge true · public
gh api repos/ieatbaozi-stack/maewmeet/rulesets/26803908
                                                  → active · 9 required checks · bypass RepositoryRole 5 (Admin) always
gh api repos/ieatbaozi-stack/maewmeet/branches/main/protection → 404 Branch not protected
gh api repos/ieatbaozi-stack/maewmeet/actions/permissions/workflow
                                                  → default_workflow_permissions read · can_approve_pull_request_reviews false
gh api repos/dependabot/fetch-metadata/contents/src/{main.ts,dependabot/verified_commits.ts,dependabot/output.ts}?ref=<SHA>
                                                  → ตรวจ user.login + commits[0] author + verified · maxSemver major>minor>patch
npm view ws@8.23.1 dist.integrity dist.tarball    → ตรงกับ lockfile · registry.npmjs.org
npm view minimatch@11.0.10 dist.integrity dist.tarball → ตรงกับ lockfile · registry.npmjs.org
npm audit                                         → found 0 vulnerabilities
npm audit --omit=dev                              → found 0 vulnerabilities
npm ls ws minimatch                               → ws@8.23.1 · minimatch@11.0.10 overridden
gh api repos/ieatbaozi-stack/maewmeet/dependabot/alerts (open)
                                                  → #9 ws high (fix 8.23.0) · #8 minimatch medium (11.0.8) · #7 minimatch high (11.0.7)
```

---

## รอบ 2 — ตรวจซ้ำ M1 (2026-12-06 · HEAD `ea84cd0`)

- ขอบเขต: `git show ea84cd0` (ops · `fix(ci): disable auto-merge when a Dependabot PR becomes major (security M1)`) + อ่าน `.github/workflows/dependabot-auto-merge.yml` ทั้งไฟล์ใหม่ + บรรทัดที่แก้ใน `docs/OPERATIONS.md`

| ข้อ | ผล | หลักฐาน |
|---|---|---|
| 🟡 M1 major ที่มาทีหลังยัง auto-merge | **ปิดแล้ว (PASS)** | 📖 `dependabot-auto-merge.yml:39` step major รัน `gh pr merge --disable-auto "$PR_URL" \|\| true` **ก่อน** `gh pr comment` · ทำงานทุกครั้งที่ update-type ไม่ใช่ patch/minor (รวม synchronize เพราะ `on: pull_request` มี `synchronize` เป็นค่าดีฟอลต์) · ✅ `gh pr merge --help` (gh 2.103.3) มี `--disable-auto  Disable auto-merge for this pull request` · ใช้ `pull-requests: write` เดิม ไม่เพิ่มสิทธิ์ · `$PR_URL` มาจาก env มี quote ไม่มี `${{ }}` ใน `run:` (ไม่มี injection ใหม่) · step patch/minor และเงื่อนไขอื่นไม่เปลี่ยน |
| race ระหว่าง push ใหม่กับการปิด | **ยอมรับได้** | 📖 push ใหม่ทำให้ required checks 9 ตัวต้องรันใหม่บน head ใหม่ (e2e หลายนาที) ส่วน step ปิด auto-merge ใช้ไม่กี่วินาที → auto-merge ไม่มีโอกาส merge head ที่เป็น major ก่อนถูกปิดในทางปฏิบัติ |
| เอกสาร | **PASS** | 📖 คอมเมนต์หัวไฟล์ workflow และ `docs/OPERATIONS.md` (หัวข้อ major ไม่ merge เอง) อธิบายพฤติกรรมใหม่ตรงกับโค้ด |

### ข้อสังเกตใหม่
- 🟢 **I4** `|| true` กลืน error ทุกชนิดของ `--disable-auto` (ไม่ใช่แค่ "ยังไม่เคยเปิด") · ถ้าปิดไม่สำเร็จจริง (เช่น API ล่ม) job ยังเขียว · และถ้า step fetch-metadata ล้มในรอบ synchronize (API error) step major จะไม่รัน → auto-merge ที่เปิดไว้ยังค้าง · ทั้งสองกรณีต้องมีความล้มเหลวของ GitHub API ร่วมกับ PR ที่เปลี่ยนเป็น major พร้อมกัน → ความเสี่ยงต่ำ ไม่ต้องแก้รอบนี้ (ถ้าต้องการเข้มขึ้น: ใช้ `if: always()` ที่ step major เมื่อ metadata ล้ม หรือเช็ก `gh pr view --json autoMergeRequest` หลังปิด)
- ❓ ยังทดลองกับ Dependabot PR จริงไม่ได้ (เหมือนรอบ 1)

### ผลรวมใหม่
| ระดับ | จำนวน |
|---|---|
| 🔴 | 0 |
| 🟡 | 0 (M1 ปิดแล้ว) |
| 🟢 | 5 (L1, I1–I4) |

**Verdict รอบ 2: ผ่าน (PASS)** — ไม่มีข้อที่ต้องแก้ก่อน merge · ข้อ 🟢 ทั้งหมดเป็นข้อสังเกต

คำสั่งรอบ 2:
```
git show ea84cd0                     → workflow +1 บรรทัด (disable-auto ก่อน comment) + คอมเมนต์หัวไฟล์ + OPERATIONS 1 บรรทัด · ผู้เขียน ops noreply
cat .github/workflows/dependabot-auto-merge.yml → ทั้งไฟล์ตามที่อธิบายข้างบน
gh pr merge --help | grep disable-auto → --disable-auto  Disable auto-merge for this pull request (gh 2.103.3)
```
