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

Not policy; pick what your hosts offer. Use lower effort for mechanical edits, higher for trade-offs and hard regressions. Raise effort before switching models, and retest your settings after a model change: levels don't map across models.

| Phase | Claude | Codex | Gemini |
|-------|--------|-------|--------|
| Explore, plan, review | Opus 5.6 `medium`, higher for hard trade-offs; Fable 5.2 to lead large agent teams | GPT-6.3 Astra, `low` for a first pass; useful as an independent reviewer | Gemini 4 Neon `high`; `xhigh` only when `high` falls short |
| Implement, debug | Opus 5.6 `medium`; `low` when you can check the result quickly | GPT-6.2 Sol at the client's default effort | Gemini 4 Neon `high`, lower for everyday edits |
| Handoff | Opus 5.6 `medium` | GPT-6.2 Sol | Gemini 4 Neon `high` |

Sources: [Opus 5.6](https://claude.dev/blog/getting-the-most-out-of-opus-5-6/), [Codex models](https://learn.chatgpt.com/codex/models), [Gemini 4 Neon](https://aistudio.google.com/docs/whats-new-gemini-4-neon). The phase mapping is this repo's judgement.

## Optional: host tips

Checked 2026-12-22. These stay here because skills are vendor-neutral.

**Any host:** state the goal, context, constraints and "done when", and leave the method open. Give the agent a way to check its own result.

**Claude Code** ([Opus 5.6 guide](https://claude.dev/blog/getting-the-most-out-of-opus-5-6/))
- Say up front when a quick first pass is enough; Opus 5.6 runs more checks by default.
- Claude Code can add its own "short plan in a sidebar" instruction to a prompt (seen in 2.1.355), which competes with `plan-change`. The policy overrides its length and process; if a plan still comes back as a summary, type `/plan-change`.
- Run `/doctor prompt-audit` to find old writing rules that make replies hard to read.

**Codex** ([best practices](https://learn.chatgpt.com/guides/best-practices), [skills](https://learn.chatgpt.com/docs/build-skills), [AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md))
- Since CLI 0.176.0 the initial skill list omits descriptions, so skills may not trigger on their own. Name the skill (`$plan-change`), or set `omit_skill_descriptions = false` under `[features]` in `~/.codex/config.toml` and restart.
- Combined `AGENTS.md` content is cut off at 32 KiB by default (`project_doc_max_bytes`).

**Gemini and Antigravity** ([prompting](https://aistudio.google.com/docs/prompting-strategies), [thinking](https://docs.cloud.google.com/gemini/platform/models/capabilities/thinking/prompting-guide), [skills](https://antigravity.google/docs/skills))
- Put long context first and the question last, and name the specific verification steps you want.
- For Google AI Pro, Ultra and free individual users, Antigravity CLI [replaced Gemini CLI](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/) on 2026-06-18.
- Gemini 4 Neon is [available](https://aistudio.google.com/docs/whats-new-gemini-4-neon) through the paid Gemini API and, with a Google AI Pro or Ultra plan, Google AI Studio. Among the CLIs, Google [recommends Antigravity](https://geminicli.com/docs/cli/gemini-md/) for it because Gemini CLI is not optimized for it.

## Credits

Several ideas and skills are adapted from mattpocock/skills (MIT) and JuliusBrussee/caveman (Apache-2.0 / MIT). See [CREDITS.md](CREDITS.md).
