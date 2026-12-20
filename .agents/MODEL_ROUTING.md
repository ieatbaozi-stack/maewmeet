# Antigravity Model Routing & Thin Wrapper Guide (v2)

This folder (`.agents/`) is a **thin Antigravity wrapper layer** over `.claude/agents/*.md` (**Single Source of Truth**) and root rules (`AGENTS.md`, `CLAUDE.md`). Never duplicate full role checklists here — update `.claude/agents/*.md` instead.

## 1. Dual-Harness Model & Effort Routing (v2 Parity)

Antigravity YAML frontmatter supports `model: inherit | flash | pro` and does not yet expose a per-subagent `effort` key. Target models (`Gemini Neon`, `Gemini Carbon`, `Gemini Helium`) and recommended `/effort` levels are documented below and as YAML comments in each wrapper.

| # | Agent | Primary Role | Claude Model | Antigravity Target & Effort | YAML `model` | `mainAgent` | Tool Policy | Source of Truth |
| :---: | :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| 0 | *(Main / Lead)* | Orchestration, contracts, relay/hot-swap (no feature code) | `opus` | **Gemini Neon** (`high`–`xhigh`) | *(UI manual)* | — | Full workspace (owns `docs/contracts/**`, `docs/prd/**`) | `AGENTS.md`, `CLAUDE.md` |
| 1 | `platform` | Backend API, Drizzle schema/migrations, Auth/RBAC (merged from `auth`), `src/lib/calendar`, integrations | `sonnet` *(escalate `opus` on Auth/RBAC/Schema/Migration/Transaction/Calendar or 2 strikes)* | **Gemini Neon** (`high`; escalate `xhigh` on same triggers) | `inherit` | `false` | Edit in scope + run tests | `.claude/agents/platform.md` |
| 2 | `frontend` | Next.js UI, forms, responsive layouts, i18n/theme plumbing | `sonnet` | **Gemini Neon** (`medium` general UI/i18n · `high` complex state) | `inherit` | `false` | Edit in scope + run tests | `.claude/agents/frontend.md` |
| 3 | `ux` | UX flows, light/dark design tokens, brand, TH/EN copy | `sonnet` | **Gemini Neon** (`medium` copy/tokens · `high` new flows/layouts) | `inherit` | `false` | Edit in design/tokens/brand/messages scope | `.claude/agents/ux.md` |
| 4 | `tech-lead` | Independent deep diff review, Single-Gate SHA verification, Two-Strike escalation | `opus` | **Gemini Carbon** (`medium`–`high`) | `pro` | `true` | **No Edit/Write** (`view_file`, `grep_search`, `find_by_name`, `list_dir`, `run_command`) | `.claude/agents/tech-lead.md` |
| 5 | `qa` | Independent QA & E2E (375/390/768, TH/EN, light/dark, a11y, Anti-slop) | `sonnet` | **Gemini Helium** (`high`) | `flash` | `false` | Read + E2E + small obvious fix only (`qa:`) · 1-shot limit | `.claude/agents/qa.md` |
| 6 | `test` | Automated Vitest, Playwright E2E, role×action test suites | `sonnet` | **Gemini Helium** (`high`) | `flash` | `false` | Test files & test-run only (no prod code edits) | `.claude/agents/test.md` |
| 7 | `security` | Independent security & privacy audit (public repo safe) | `opus` | **Gemini Carbon** (`medium` routine · `high` high-risk/pen-test) | `pro` | `true` | **STRICT Read-Only** (`view_file`, `grep_search`, `find_by_name`, `list_dir`) | `.claude/agents/security.md` |
| 8 | `secretary` | `docs/team/PROGRESS.md`, `HANDOFF.md`, `TEAM.md`, daily/round reports | `haiku` | **Gemini Helium** (`medium`) | `flash` | `false` | Docs-only (`docs/team/**`, `docs/reports/**`, DOCS_SYNC docs) | `.claude/agents/secretary.md` |
| 9 | `architect` | Architecture, data model, ADRs, cited research | `opus` | **Gemini Carbon** (`high`) | `pro` | `false` | Docs + web research (no app code or migrations) | `.claude/agents/architect.md` |
| 10 | `ops` | CI/CD, headers, health API, `.env.example`, release docs/scripts | `sonnet` | **Gemini Helium** (`high`) | `flash` | `false` | CI/config/docs (dry-run only; never merge/tag/release) | `.claude/agents/ops.md` |

## 2. Speed Tracks & Lean Dispatch Matrix

Declare `Track` at the top of every contract and invoke only required agents:

- **Track S (Express):** ≤ 3 files, no Schema/Auth/RBAC/Core API → Micro-Contract (5 lines) → Dev (1 agent) → `tech-lead` (quick diff review) → PR *(skip `qa`/`security`; Docs-only skips `tech-lead` too)*
- **Track M (Standard):** Normal features → Full Contract → Dev (`platform`/`frontend`/`ux`/`test`/`ops` in parallel where scopes do not collide) → `tech-lead` → `qa` → `secretary` → PR
- **Track L (Heavy):** Touches Schema/Migration, Auth/RBAC, API routes, personal data (busy, share link, guest), secrets, or major refactor/ADR → `architect` (if ADR needed) → Full Contract (`boss` approval) → Dev (`platform` escalates to `opus` / `Gemini Neon xhigh`) → `tech-lead` → `qa` ∥ `security` → `secretary` → PR *(migration run with `boss` on preview before PR and prod before merge)*

## 3. Efficiency, Escalation & Cross-Model Review

- **Single-Gate SHA Verification:** Dev runs full relevant gates on the latest commit and logs Commit SHA + real output in Handoff & Contract. `tech-lead` checks `git rev-parse HEAD` against that SHA: if matching and green, focus on deep diff review + targeted tests; if mismatched or suspect, run full gates immediately. Main runs a final full gate before PR push only if edits occurred after `tech-lead`/`qa`.
- **Two-Strike Escalation:** After 2 consecutive `REQUEST CHANGES`/`FAIL` rejections on the same issue, `tech-lead`/`qa` emits `[ESCALATION REQUIRED]` — never loop a 3rd round on the same model/effort. Escalate immediately (`sonnet`→`opus` or `Gemini Helium`→`Gemini Neon high`→`Gemini Neon xhigh`/`Gemini Carbon high`) or stop and ask `boss`.
- **Cross-Model Review:** Makers run on **Gemini Neon** (`inherit`); `tech-lead` and `security` run on **Gemini Carbon** (`pro`, `mainAgent: true` for direct `/agents` invocation); `qa` runs on **Gemini Helium** (`flash`). Track L PRs touching Auth/RBAC/API/Schema/personal data still require independent Claude Code `security` review before merge unless `boss` grants an explicit exception.

## 4. Strict Sequential Relay & Hot-Swap (Crash-Safe)

Run **one harness at a time** (Claude Code OR Antigravity — never concurrently on the same branch/worktree):
1. **Crash-Safe Micro-Commits:** After each sub-task in the contract, immediately `git commit` and mark `[x]` in the contract; update Commit SHA & phase status in `## Execution Log & Checkpoint (Hot-Swap State)` at the bottom of the contract.
2. **4-Step Takeover Protocol (on handoff or usage-limit takeover):** Before touching code, always (1) run `git status`, `git diff`, `git log -n 5 --stat`, (2) read the active `docs/contracts/*_CONTRACT.md` and `docs/team/HANDOFF.md`, (3) run targeted tests/gates to verify green/red baseline, and (4) summarize live status + dirty-file plan + next step to `boss`, then resume from the first `[ ]` task.
