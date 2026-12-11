# Agentic Engineering

Minimal, vendor-neutral agent setup. Principle:

> **Agents may do the work, but the engineer retains ownership of the mental model.**

## Install

```bash
npx github:razvantomegea/agentic-engineering
```

Interactive choice: **user-level** (`~/.agents/skills` + `~/.agents/AGENTS.md`) or **this repo** (`AGENTS.md` + `.agents/skills`), or both.

```bash
npx github:razvantomegea/agentic-engineering --user
npx github:razvantomegea/agentic-engineering --repo .
npx github:razvantomegea/agentic-engineering --user --repo .
npx github:razvantomegea/agentic-engineering --repo . --with-extras
npx github:razvantomegea/agentic-engineering --user --compat
```

| Flag | Effect |
|------|--------|
| `--user` | Skills → `~/.agents/skills`; policy → `~/.agents/AGENTS.md` (+ `~/.codex/AGENTS.md`, `~/.gemini/GEMINI.md`; `~/.claude/CLAUDE.md` imports it) |
| `--repo <path>` | Core skills → `<path>/.agents/skills`; policy → `<path>/AGENTS.md` |
| `--with-extras` | Also install optional skills into `--repo` (always included for `--user`) |
| `--compat` | Mirror skills for Claude Code (`.claude/skills`), Antigravity (`~/.gemini/config/skills`), and Cursor Cloud (`~/.cursor/skills`); generate Gemini CLI `/` commands (`.gemini/commands/*.toml`) and repo `GEMINI.md` |

**Why `.agents` by default?** Cursor, Codex, Gemini CLI (`SkillManager`), and workspace Antigravity load `.agents/skills` / `~/.agents/skills`. Claude Code needs `.claude/skills`, Cursor Cloud syncs `~/.cursor/skills`, Antigravity global discovery reads `~/.gemini/config/skills`, and Gemini CLI's `/` menu reads `.gemini/commands/*.toml`. Use `--compat` when you need those.

Local clone (after editing skills):

```bash
node bin/install.mjs --user
# or
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/sync-user-skills.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/sync-user-skills.ps1 -Compat
```

## Always-on

`AGENTS.md` is the permanent policy and the only home for the hard rules, request triage, workflow, phase boundary, evidence labels and definition of done. Keep it short. Product facts stay in each repo's README and `docs/`: durable specs and PRDs hold behavior and decisions, not code comments or finished plans. Plans in `docs/plans/` carry execution detail, end by distilling their lasting ideas into `docs/`, and are deleted once review passes.

Two contracts back it, both in `implement-change` and cited by number in reviews: [SIMPLICITY.md](.agents/skills/implement-change/SIMPLICITY.md) for the shape of code, and [INTEGRITY.md](.agents/skills/implement-change/INTEGRITY.md) for forbidden shortcuts. Correct beats small and fast: when the right path is blocked or costlier, the agent stops and asks.

## Workflow

```text
L0 trivial        implement → check
L1 normal         inline plan (≤10 lines) → build (small tested slices) → check → review if risky
L2 significant    plan-change (rounds + SHORT plan) → self-check → accept → implement-change
                  → distill to docs/ → check → review-change (fresh context) → fix → delete plan
                  → handoff only for risk domains
L3 architectural  as L2 + full plan template + plan review + ADR + handoff always
Any failure       diagnose-bug
Session went wrong → retro
```

Done means the product repo's single check command passes. Mechanical rules are enforced, not written: `setup-guardrails` installs an agent hook, git hooks, CI and language packs (TypeScript, Python, Rust, C++, cross-language boundaries) into a product repo.

## Skills

Canonical source: `.agents/skills/`.

| Skill | Tier | Use |
|-------|------|-----|
| `engineering-copilot` | core | Unsure what's next; routes |
| `explore-system` | core | Map unfamiliar code; no edits |
| `plan-change` | core | Question rounds + short (L2) or full (L3) plan |
| `implement-change` | core | Build the accepted plan in small tested slices |
| `guided-implementation` | core | Human writes the code; agent guides |
| `diagnose-bug` | core | Feedback loop → hypotheses → root-cause fix |
| `review-change` | core | Plan readiness or diff review, two axes |
| `engineering-handoff` | core | Teach + quiz for ownership |
| `ship-change` | core | Sequence L2/L3 to merge |
| `audit-agent-setup` | core | Slim a repo's agent config |
| `retro` | core | User-invoked session retrospective |
| `setup-guardrails` | core | User-invoked hooks, CI and lint for a product repo |
| `caveman` | core | Terse chat voice for routine progress; full prose for questions, risks and artifacts |
| `architecture-picture` | extra | HTML architecture page for large changes |
| `frontend-interview-drill` | extra | Interview practice |
| `frontend-manual-practice` | extra | Deliberate practice; human writes |
| `tutor-me` | extra | Explain only; user runs everything |

## Optional: model choice

Not policy; pick what your hosts offer. Raise effort before switching models.

| Phase | Claude | Other hosts |
|-------|--------|-------------|
| Explore, plan, review | Opus 5.5 `high`/`xhigh`; Fable 5.2 for the hardest L3 | Codex for independent review |
| Implement, debug | Sonnet 5.5 `medium`; Haiku 5.5 `low`/`medium` for single-file context | Cursor |
| Handoff | Opus 5.5 `high` | — |

## Credits

Several ideas and skills are adapted from mattpocock/skills (MIT) and JuliusBrussee/caveman (Apache-2.0 / MIT). See [CREDITS.md](CREDITS.md).
