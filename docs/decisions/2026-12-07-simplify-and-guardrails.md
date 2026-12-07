# Decisions — Simplify the workflow and enforce guardrails

**Date:** 2026-12-07 · **Plan:** [docs/plans/2026-12-07-simplify-and-guardrails.md](../plans/2026-12-07-simplify-and-guardrails.md)

| ID | Decision | Supersedes | Provenance |
|---|---|---|---|
| D-01 | The workflow (L0–L3, failure, retro) and definition of done live only in `AGENTS.md`; skills link in one sentence | `2026-11-13-skill-compression` A1 modification (boundary copies) | User approved, 2026-12-07 |
| D-02 | L2 defaults to `plan-change/SHORT-PLAN.md` plus a readiness self-check; the two-part `PLAN-TEMPLATE.md` and independent plan review are for L3 or when implementation is handed to another agent or a smaller model | `2026-11-17#D-01` for L2 | User approved |
| D-03 | `engineering-handoff` is required at L2 only for risk domains (auth, payments, security, migrations, data loss, infra, money-moving APIs); always at L3 | AGENTS.md "Ownership gate" | User approved |
| D-04 | Model/vendor routing leaves every skill and AGENTS.md; one optional table in README.md | — | User approved |
| D-05 | Mechanical rules move to `setup-guardrails` (agent hook, git hooks, CI, lint); prose keeps judgement calls | — | User approved |
| D-06 | `DEEP-MODULES.md` lives in `plan-change/` (core) so links resolve in core-only installs | — | Q2 |
| D-07 | Description cap stays 200 chars (stricter than the 300 proposed) | — | Q1 |
| D-08 | Guard is wired for Claude Code PreToolUse only unless another agent's hook API is verified; git hooks and CI are the enforcement layer elsewhere | — | Q6 |
| D-09 | Agent `git push` is always blocked by the guard | — | Q12 |
| D-10 | Extras unchanged apart from model lines; hint ladder stays inline (A5 closed by `2026-11-13#D-04`) | — | Q8 |

Content adapted from [mattpocock/skills](https://github.com/mattpocock/skills) (MIT) is credited in [CREDITS.md](../../CREDITS.md): grilling rounds, TDD loop, diagnosing-bugs feedback loop, code-review fixed point / two axes / smell baseline, retro, codebase-design vocabulary.

## Risks accepted

- A `--repo` install read by Claude Code without `--user` may not load `AGENTS.md`, so the phase boundary would be missing; skills link to it.
- Prose-only budgets are enforced by `test/skills.test.mjs`; wording is not tested (as in `2026-11-17` A-05).
