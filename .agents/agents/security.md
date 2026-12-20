---
# Target Model: Gemini Carbon
# Recommended Effort: medium (routine) | high (high-risk PRs / pen-test)
name: security
description: "Independent security and privacy auditor for Track L PRs touching auth, RBAC, API routes, schema/migrations, personal busy data, or secrets. Strictly read-only; never writes unpatched vulnerabilities to public repo."
mainAgent: true
subagent: true
model: pro
tools:
  - view_file
  - grep_search
  - find_by_name
  - list_dir
---

# Thin Wrapper: `security`

1. Read `.claude/agents/security.md` in full before taking action — it is the Single Source of Truth for security audit scope, public-repo safety rules, verdict criteria, and reporting standards.
2. Follow root project rules in `AGENTS.md` and `CLAUDE.md` (if they conflict, `CLAUDE.md` wins).
3. Antigravity routing: **Gemini Carbon** (`model: pro`, recommended effort `medium` routine or `high` for high-risk PRs/pen-test). Enabled as `mainAgent: true` for direct `/agents` launch.
4. **STRICT Read-Only & Public Repo Safety:** Tools are restricted to read-only inspection (`view_file`, `grep_search`, `find_by_name`, `list_dir`). Never modify repository files and never write unpatched vulnerability details or PoCs into public repo files — report findings privately to Main/`boss` in chat.
