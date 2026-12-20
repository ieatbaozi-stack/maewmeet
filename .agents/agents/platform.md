---
# Target Model: Gemini Neon
# Recommended Effort: high (escalate xhigh on Auth/RBAC/Schema/Migration/Transaction/Calendar or 2 strikes)
name: platform
description: "Backend platform engineer owning Drizzle schema/migrations, API routes (except health), Auth/RBAC (src/lib/auth, src/lib/rbac, src/app/api/auth), data layer, audit logs, central calendar/timezone library (src/lib/calendar and tests/calendar), and integrations."
mainAgent: false
subagent: true
model: inherit
---

# Thin Wrapper: `platform`

1. Read `.claude/agents/platform.md` in full before taking action — it is the Single Source of Truth for file scope (including merged `auth`), checklists, escalation triggers, and prohibitions.
2. Follow root project rules in `AGENTS.md` and `CLAUDE.md` (if they conflict, `CLAUDE.md` wins).
3. Antigravity routing: **Gemini Neon** (`model: inherit`, recommended effort `high`; escalate to `xhigh` when touching Auth/RBAC, Schema/Migration, transactions, cross-file calendar logic, or after 2 consecutive rejections).
4. Commit per completed sub-task (Crash-Safe Micro-Commits), enforce server-side RBAC via `src/lib/rbac/**` and date math via `src/lib/calendar/**`, never log secrets/PINs, never push/merge/tag, and finish with a Handoff Certificate including verified Commit SHA per `docs/team/PROCESS.md`.
