# Integrate Caveman Skill

Baseline: `05c592f` · Level: L2 · Status: READY
Decisions record: `docs/decisions/2026-12-10-integrate-caveman.md`

## Outcome
- `.agents/skills/caveman/SKILL.md` is installed as a core skill (`CORE_SKILLS` in `bin/install.mjs`) and listed in `README.md`.
- All 11 non-teaching skills (including `implement-change`) default to caveman terse chat for routine progress by linking to `../caveman/SKILL.md`, while preserving full prose for user questions/options, risks, irreversible actions, security, and all persisted artifacts.
- `CREDITS.md` attributes `JuliusBrussee/caveman`, and `npm test` passes.

## Preserve
- The 5 teaching/guided skills (`guided-implementation`, `engineering-handoff`, `tutor-me`, `frontend-manual-practice`, `frontend-interview-drill`) remain unchanged and in full prose.
- `AGENTS.md` stays within `test/skills.test.mjs` caps (`<= 60` lines, `<= 700` words).
- Every `SKILL.md` stays within `test/skills.test.mjs` caps (`<= 120` lines, `<= 1200` words; `review-change` `<= 1400` words), with trigger-first `description` starting with `"Use "` (`<= 200` chars) and valid relative links.
- All persisted outputs (code, tests, comments, plans, docs, HTML, commits, PRs) remain full readable prose (`implement-change/SIMPLICITY.md` rule 7).

## Constraints (if touched)
- Skill & policy budgets (`test/skills.test.mjs`): `SKILL.md` `<= 120` lines / `<= 1200` words; `AGENTS.md` `<= 60` lines / `<= 700` words → `npm test` must pass with 0 budget violations; traded off: rules live once in `caveman/SKILL.md` rather than inlined into each skill.

## Decisions
- D-01 Standalone `.agents/skills/caveman/SKILL.md` in `CORE_SKILLS`, linked by included skills — one behavioral home, no duplication, keeps `AGENTS.md` under cap; adds one skill dir (answered by human, 2026-12-10).
- D-02 Exclude the 5 teaching/guided skills; include the other 11 (`architecture-picture`, `audit-agent-setup`, `diagnose-bug`, `engineering-copilot`, `explore-system`, `implement-change`, `plan-change`, `retro`, `review-change`, `setup-guardrails`, `ship-change`) — caveman's built-in exceptions cover questions and persisted docs (answered by human, 2026-12-10).
- D-03 Default-on for routine chat inside the 11 included skills — extends `implement-change/SKILL.md` §4 consistently; user can say `"stop caveman"` / `"normal mode"` to opt out (answered by human, 2026-12-10).
- D-04 Add `JuliusBrussee/caveman` attribution to `CREDITS.md` — matches existing `mattpocock/skills` credit format (answered by human, 2026-12-10).

## Behavioral home
`.agents/skills/caveman/SKILL.md` (`new`) — owns the caveman terse-chat rules, persistence/opt-out behavior, and "when to break the rules" exceptions; does not own code style (`SIMPLICITY.md`) or workflow routing (`AGENTS.md`).

Other files touched:
- `bin/install.mjs#CORE_SKILLS` — register `'caveman'` so `--user` and `--repo` install it.
- `.agents/skills/implement-change/SKILL.md#4. Communication` — link directly to `../caveman/SKILL.md` as the default terse-chat contract while keeping its terse/full example table.
- 10 included `SKILL.md` files (`architecture-picture`, `audit-agent-setup`, `diagnose-bug`, `engineering-copilot`, `explore-system`, `plan-change`, `retro`, `review-change`, `setup-guardrails`, `ship-change`) — add one concise line linking to `../caveman/SKILL.md` for routine chat (full prose for questions, risks, security, and persisted artifacts).
- `README.md#Skills` — add `caveman` row to the skills table.
- `CREDITS.md` — add `JuliusBrussee/caveman` attribution section.

## Test seams
- `test/skills.test.mjs` (existing) — catches frontmatter errors, `description` not starting with `"Use "` or `> 200` chars, broken relative links (`../caveman/SKILL.md`), skill directories missing from the union of `CORE_SKILLS` and `EXTRA_SKILLS` (does not ensure `caveman` is core-registered in `CORE_SKILLS`), line/word budget overruns, and unknown skill names in `README.md`; misses semantic quality of caveman wording.
- `test/install.test.mjs` (existing) — checks whether the default `--repo` install includes `caveman` as a core skill, and catches installer/packaging regressions when distributing `caveman` (including its `LICENSE` and `CREDITS.md`) across `--repo`, `--user`, and `--compat` modes; misses runtime agent adherence to caveman style.

## Steps
1. Create `.agents/skills/caveman/SKILL.md` adapted from `/home/user/.agents/skills/caveman/SKILL.md` (`JuliusBrussee/caveman`) with repo-compliant frontmatter (`name: caveman`, `description` starting with `"Use "` and `<= 200` chars, scalar `metadata.tags`), `<= 120` lines / `<= 1200` words, and add `'caveman'` to `CORE_SKILLS` in `bin/install.mjs` — check: `node --test test/skills.test.mjs` passes.
2. Update `.agents/skills/implement-change/SKILL.md` §4 (`## 4. Communication`) to reference `../caveman/SKILL.md` as the default chat style while preserving its full-prose exceptions and example table — check: `node --test test/skills.test.mjs` passes.
3. Add a one-line communication pointer to `../caveman/SKILL.md` in each of the other 10 included `SKILL.md` files (`architecture-picture`, `audit-agent-setup`, `diagnose-bug`, `engineering-copilot`, `explore-system`, `plan-change`, `retro`, `review-change`, `setup-guardrails`, `ship-change`), leaving the 5 teaching/guided skills untouched — check: `node --test test/skills.test.mjs` passes.
4. Update `README.md` (`## Skills` table) and `CREDITS.md` (`JuliusBrussee/caveman` attribution) — check: `npm test` passes in full.

## Open questions
- (none)
