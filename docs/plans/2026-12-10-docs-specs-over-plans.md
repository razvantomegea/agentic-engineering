# Rely on Durable `docs/` Specs/PRDs Over Inline Comments and Finished Plans

Baseline: `05c592f` (branch `feature/docs-specs`, current branch) · Level: L2 · Status: revised after review-change (F-01..F-03 Spec, F-01..F-02 Standards); awaiting acceptance

## Outcome
Agents across the full lifecycle (`AGENTS.md`, `explore-system`, `plan-change`, `implement-change`, `review-change`, `ship-change`) rely on durable `docs/` specs/PRDs as the living source of truth for behavior, invariants, and decisions—instead of leaving spec/rationale narrative in inline code comments or accumulating finished plans in `docs/plans/`. Plans still live in `docs/plans/` while in flight (so they can carry step-by-step execution, anchors, and code-writing detail), and every L2–L3 plan ends with a durable-doc distillation step that writes the lasting ideas into the target `docs/` spec/PRD (or existing doc). The finished plan file is deleted only after fresh-context `review-change` passes, in the same final commit. All [test/skills.test.mjs](../../test/skills.test.mjs) line, word, and link budgets remain green without raising any cap.

## Preserve
- All hard rules, TDD loop, simplicity/integrity contracts, and phase boundaries in `AGENTS.md` and `implement-change/INTEGRITY.md`.
- Template filenames `.agents/skills/plan-change/SHORT-PLAN.md` and `.agents/skills/plan-change/PLAN-TEMPLATE.md` (no broken external references).
- Existing `docs/adr/` convention for hard-to-reverse architectural decisions, and existing historical `docs/plans/` and `docs/decisions/` files in this repository.
- All caps in `test/skills.test.mjs` (`AGENTS.md` ≤60 lines / 700 words; `SKILL.md` ≤120 lines / 1200 words, 1400 for `review-change`).

## Decisions
- **D-01 (Q1 + user revision):** Plans live in `docs/plans/<YYYY-MM-DD>-<slug>.md` during planning and implementation (holding step-by-step execution, anchors, and code-writing detail). Every L2–L3 plan specifies a final durable-doc step naming the target `docs/` spec/PRD/doc and the lasting ideas (behavior, contracts, invariants, behavioral home, key decisions) to distill there—not the full step-by-step plan. *(human, 2026-12-10)*
- **D-02 (Q2 = A):** Move spec, behavior, rationale, and plan notes out of inline code comments into `docs/` specs/PRDs; allow inline comments only for brief local traps/safety invariants code cannot express or a 1-line pointer to the `docs/` spec. *(human, 2026-12-10)*
- **D-03 (Q3 = A):** Enforce across the full lifecycle (`AGENTS.md`, `explore-system`, `plan-change`, `implement-change` + `SIMPLICITY.md`, `review-change`, `ship-change`, plus `README.md` sync) within existing `test/skills.test.mjs` caps. *(human, 2026-12-10)*
- **D-04 (superseded by human, 2026-12-10):** No worktree. Work directly on the current branch `feature/docs-specs`.
- **D-05 (Q5 = A):** Keep `SHORT-PLAN.md` and `PLAN-TEMPLATE.md` filenames; add a required durable-doc distillation section/step targeting the repo's existing `docs/` spec/PRD/doc path, else `docs/specs/<slug>.md`. *(human, 2026-12-10)*
- **D-06 (Q6 = A):** Distill L2–L3 key decisions into the target `docs/` spec/PRD (keep `docs/adr/` for hard-to-reverse architectural decisions) instead of accumulating separate `docs/decisions/` files (the `plan-change` skill and templates stop instructing agents to create `docs/decisions/` files; decisions live in the active plan until distilled); leave historical `docs/plans/` and `docs/decisions/` in this repo untouched. *(human, 2026-12-10)*
- **D-07 (Q7 = A):** `review-change` flags missing/drifted `docs/` spec updates or un-distilled finished plans other than the plan under review (Spec axis) and inline spec/plan/rationale comments (Standards axis, SIMPLICITY rules 4 & 12) as **IMPORTANT** by default. The plan under review is exempt so the reviewer always has it. *(human, 2026-12-10)*
- **D-08 (human revision, 2026-12-10):** Commit and push on the current branch `feature/docs-specs`; no worktree, no temporary branch, no merge.
- **D-09 (Q9 = A, order clarified):** `implement-change` distills the lasting ideas into the target `docs/` spec/PRD before `review-change`; the finished plan file stays until review passes, then is deleted (in the final commit) so `docs/plans/` only holds active/in-flight plans.

## Behavioral home
- **Policy home:** `AGENTS.md` — owns the always-on rule that durable `docs/` specs/PRDs are the behavioral source of truth over inline code comments and finished plans.
- **Plan-to-spec home:** `.agents/skills/plan-change/SKILL.md` (with `SHORT-PLAN.md` and `PLAN-TEMPLATE.md`) — owns keeping active execution plans in `docs/plans/` and requiring a final distillation step into the target `docs/` spec/PRD/doc (then deleting the finished plan).
- **Other files touched:**
  - `.agents/skills/implement-change/SIMPLICITY.md` — tightens rules 4 & 12 to route spec/rationale/plan notes to `docs/` specs/PRDs.
  - `.agents/skills/implement-change/SKILL.md` — reads `docs/` specs + active plan; executes the plan's distillation step before review; deletes the finished plan after review passes, before done; checks against inline spec/plan comments.
  - `.agents/skills/review-change/SKILL.md` — checks against `docs/` specs/PRDs and marks missing/drifted spec updates (Spec) and inline spec/plan comments (Standards) IMPORTANT.
  - `.agents/skills/explore-system/SKILL.md` — inspects `docs/` specs/PRDs first alongside code.
  - `.agents/skills/guided-implementation/SKILL.md` — also builds from accepted plans, so it gets the same one-line distill-then-delete hook.
  - `.agents/skills/ship-change/SKILL.md` — notes: distill before review; delete the finished plan after review passes.
  - `README.md` — keeps workflow and skill summary in sync with `AGENTS.md`.
- **Duplication rule:** full rule text lives only in `AGENTS.md` (durable docs over plans/comments) and `SIMPLICITY.md` rules 4 & 12 (comments). Other skills add only a phase-specific one-line hook that cites them.

## Test seams
- `npm test` (`test/skills.test.mjs`, `test/install.test.mjs`, `test/shebang.test.mjs`, `test/guard.test.mjs`, existing) — catches line/word budget regressions, broken relative links, invalid frontmatter, unknown skill names, and installer/guard regressions; misses prose consistency across skills (covered by fresh-context `review-change`).

## Durable doc target (distill at end, then delete this plan)
- **Target:** `AGENTS.md` and `README.md` (already the durable policy/overview docs for this repo; no separate `docs/specs/` file needed).
- **Keep:** Durable `docs/` specs/PRDs own behavior, invariants, and decisions (not inline comments or finished plans); active L2–L3 plans live in `docs/plans/` and are distilled into `docs/` then deleted when done.

## Steps
1. **Confirm base:** Work on current branch `feature/docs-specs` at `05c592f` (no worktree) — check: `git branch --show-current` prints `feature/docs-specs`.
2. **Update `AGENTS.md` and `README.md`:** Add the durable `docs/` spec/PRD rule (over inline comments and finished plans) and sync workflow wording (README is a short sync, not restated policy) while keeping `AGENTS.md` ≤60 lines / ≤700 words — check: `npm test`.
3. **Update `plan-change` (`SKILL.md`, `SHORT-PLAN.md`, `PLAN-TEMPLATE.md`):** Inspect `docs/` specs/PRDs first; keep active plans in `docs/plans/<YYYY-MM-DD>-<slug>.md`; require a `Durable doc target` section + final step specifying which `docs/` spec/PRD/doc receives the lasting ideas (behavior, contracts, invariants, behavioral home, key decisions—not execution steps) and deletes the finished plan after review passes; remove the `docs/decisions/<YYYY-MM-DD>-<slug>.md` decision-log instructions from `SKILL.md` (line ~50), `SHORT-PLAN.md` (line ~9) and `PLAN-TEMPLATE.md` (lines ~16, ~41) so decisions live in the active plan, keeping `docs/adr/` for hard-to-reverse ones — check: `npm test` and `git grep "docs/decisions" .agents/skills/plan-change/` returns 0 matches.
4. **Update `implement-change` (`SKILL.md`, `SIMPLICITY.md`):** Read `docs/` specs + active plan; run the plan's durable-doc distillation step before review and delete the finished plan after review passes, before done; tighten SIMPLICITY rules 4 & 12 against inline spec/plan/narrative comments — check: `npm test`.
5. **Update `review-change/SKILL.md`, `explore-system/SKILL.md`, `ship-change/SKILL.md`, `guided-implementation/SKILL.md`:** Inspect `docs/` specs first; enforce missing/drifted `docs/` doc updates and leftover finished plans other than the plan under review (Spec, IMPORTANT) and inline spec/plan comments (Standards, IMPORTANT); sync `ship-change`; each file gets only a one-line phase hook citing `AGENTS.md`/`SIMPLICITY.md` — check: `npm test`.
6. **Distill, review & verify:** Verify `AGENTS.md` + `README.md` capture the durable ideas, run `npm test`, run fresh-context `review-change` (plan still present), fix any BLOCKING/IMPORTANT findings, then delete `docs/plans/2026-12-10-docs-specs-over-plans.md` and re-run `npm test` — check: `npm test` passes with 0 failures.
7. **Commit & push:** Commit on `feature/docs-specs` and push it — check: `git status` is clean and the branch is up to date with its remote.

## Open questions
- None.
