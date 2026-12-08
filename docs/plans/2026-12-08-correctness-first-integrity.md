# Correctness first, no shortcuts, and the engineering canon in the skills

Baseline: 34953ea · Level: L2 · Status: ACCEPTED 2026-12-08 (plan review F-01…F-07 applied; user: "make a PR")
Decisions record: docs/decisions/2026-12-08-correctness-first-integrity.md
Source: "The Software Engineering Canon" (shared Google Doc `1xJmiRmi5OiBkNzgXTWGrfnhfmgEPcsu9kfFruKriSqw`, read 2026-12-08; sections 3–5 read verbatim).

## Outcome

An agent that loads `AGENTS.md` and the core skills:

1. Ranks correctness above size and speed: **correct > clear > small**, with hard rules never traded off. "Least code" bounds the solution's shape; it never licenses skipping root cause, other call sites, tests, docs, or the full check.
2. Has one numbered list of forbidden shortcuts (`implement-change/INTEGRITY.md`, items I1…I14), and when the correct path is blocked or costly it stops, says so, and asks, instead of substituting an easier path.
3. Gets those shortcuts flagged BLOCKING by `review-change`, and must end every implement/diagnose run with a `Shortcuts:` line.
4. Applies the canon concepts that change how code is written: contracts and boundaries, accurate comments, structural/behavioral separation, Hyrum's Law, the wrong-abstraction guardrail, Rule of Three for incidental code, characterization and property tests, problem definition before design, PR size.

## Preserve

- SIMPLICITY rules 1–10 keep their numbers and meaning (cited in `review-change/SKILL.md:44`, `FINDING-TEMPLATE.md:23`, `implement-change/SKILL.md`, `plan-change/SKILL.md`, `diagnose-bug/SKILL.md`). Only rule 10's generalization threshold changes (D-05).
- Budgets in `test/skills.test.mjs`: `AGENTS.md` ≤60 lines / ≤700 words (baseline 56 / 530); `SKILL.md` ≤120 lines / ≤1200 words (`review-change` 1400). No cap is raised (D-07).
- `AGENTS.md` sections and order; hard-rule wording other than the added line.
- `npm test` stays green; no installer, guard, or test change.

## Decisions

All answered by the user, 2026-12-08 ("yes to all", round 2). Details in the decisions record.

- D-01 Precedence correct > clear > small, hard rules never traded off (F-04),, in `AGENTS.md` and the SIMPLICITY north star.
- D-02 `implement-change/INTEGRITY.md` is the single home of the forbidden-shortcut list; `AGENTS.md` gets one hard rule pointing to it.
- D-03 Enforcement: `review-change` BLOCKING; `Shortcuts:` line in implement/diagnose completion; one pointer line in `guided-implementation`, `ship-change`, `engineering-copilot`. No guard/hook change now.
- D-04 SIMPLICITY rules 11–15 appended; test practices go to `implement-change` §2.
- D-05 Rule 10: business knowledge generalizes at the second instance; incidental look-alike code at the third.
- D-06 `plan-change` problem restatement; `review-change` IMPORTANT for unflagged observable change and for large mixed diffs; `ship-change` points to review-change (F-06).
- D-07 Stay within budgets; compress existing text if needed.
- D-08 L2 with short plan, plus an independent plan review because the always-on policy changes.

## Behavioral home

`.agents/skills/implement-change/INTEGRITY.md` (new) — owns the forbidden-shortcut list and the stop-and-ask rule. `SIMPLICITY.md` keeps owning code shape. Neither restates the other; skills cite by number.

Other files touched:

- `AGENTS.md` — one hard rule (precedence + stop-and-ask + link); always-on, so every host sees it.
- `.agents/skills/implement-change/SIMPLICITY.md` — north star sentence 1, rule 10 threshold, rules 11–15.
- `.agents/skills/implement-change/SKILL.md` — §2 test practices; §5 integrity question; §6 `Shortcuts:` line.
- `.agents/skills/review-change/SKILL.md` — BLOCKING integrity bullet; IMPORTANT rules 11–15 and size/mixing bullets.
- `.agents/skills/review-change/FINDING-TEMPLATE.md` — BLOCKING category list adds INTEGRITY (F-01).
- `.agents/skills/diagnose-bug/SKILL.md` — `Shortcuts:` in Completion; I-cite in §4.
- `.agents/skills/plan-change/SKILL.md` — §1 problem restatement; §4 Q5 wording for D-05.
- `.agents/skills/guided-implementation/SKILL.md`, `ship-change/SKILL.md`, `engineering-copilot/SKILL.md` — one pointer line each.
- `README.md` — "Always-on" paragraph names the two contracts.
- `CREDITS.md` — short "Engineering canon" section crediting concept sources (step 9).

## Content

**AGENTS.md hard rule (added after the "Never bypass a guard" line):**

> - **Correct before small or fast:** correct > clear > small; hard rules are never traded off. When the correct path is blocked, or costs more than the request implies, stop and ask; never substitute an easier path. Forbidden shortcuts: `implement-change/INTEGRITY.md`.

The link uses the installed path form already used by other `AGENTS.md` references (plain code span, not a relative link, because `AGENTS.md` is copied to `~/.agents/` and product repos where a relative link would not resolve).

**INTEGRITY.md** — title, one-paragraph purpose (applies to agents in every phase; a shortcut is any change that makes a signal green or a report look done without the underlying behavior being correct), the stop-and-ask rule, then numbered items:

1. I1 Swallowed errors: empty or log-only `catch`, broad `except`, ignored `Result`/error return.
2. I2 Fallbacks that hide failure: default values, empty lists, or `null` returned where the caller needed to know it failed.
3. I3 Type escapes to silence the checker: `any`, `as unknown as`, non-null `!`, `cast` — without a proved invariant stated beside it.
4. I4 Special cases for test inputs, or code that detects it is under test.
5. I5 Hardcoded expected values or outputs in production code to satisfy a test.
6. I6 Mocking or stubbing the unit under test.
7. I7 Deleting, skipping, weakening, or loosening a test or assertion to make a check pass (the `AGENTS.md` test rule, restated so review can cite it).
8. I8 Editing the spec, plan, fixture, or expected value to match observed buggy behavior without the human's approval.
9. I9 Stubs, placeholders, or `TODO`s left in a path reported as done.
10. I10 Claiming done, passing, or verified while the check output is missing or red.
11. I11 Quietly narrowing scope: dropping a requirement, call site, platform, or error path without saying so.
12. I12 Fixing the symptom instead of the root cause (`diagnose-bug` §4).
13. I13 Re-running a flaky check until it passes instead of diagnosing it.
14. I14 Accepting generated or copied code without reading every line; it is untrusted until reviewed.

Closing: a deviation is allowed only when the human approved it explicitly; it is then listed in the `Shortcuts:` line with the approval. Cost or effort is never a reason (canon: "reckless & deliberate" debt → raise the risk, negotiate scope).

**SIMPLICITY.md:**

- North star sentence 1 becomes: "Correct first: correct > clear > small; hard rules are never traded off. Within that, prefer not writing code." Rest unchanged.
- Rule 10, first two sentences become: "DRY business knowledge, not incidental syntax. Shared knowledge (a rule, schema, invariant) gets one home at its second instance; code that only looks alike waits for a third, because duplication is cheaper than the wrong abstraction. Parameterize only the part that varies." Rest unchanged.
- 11 **Contracts at boundaries.** Validate and handle errors where untrusted input enters; assert internal invariants that should never fail; where possible design the error out of existence. Reason about edges explicitly: empty, one, max, off-by-one (prefer half-open ranges), overflow.
- 12 **Comments stay true.** A comment says why, or an invariant the code cannot express; a comment this change touches or invalidates that is now wrong is fixed in the same change.
- 13 **Structure and behavior apart.** Keep tidying (renames, moves, extraction, dead-code removal) separable from the behavior change: its own commit when committing, otherwise its own step, and named in the report.
- 14 **Observable behavior is a contract.** Any change a caller can observe (output, order, timing, errors, defaults) is a contract change: name it in the plan or report, even if undocumented (Hyrum's Law).
- 15 **Inline the wrong abstraction.** When a shared function grows flags or branches per caller, inline it back into the callers and re-abstract only what is genuinely shared.

**implement-change/SKILL.md:**

- §2 add after the anti-pattern list: "**Untested code:** before changing it, pin current behavior with a characterization test at the seam. **Properties:** when the repo already has a property-testing library, prefer a property (round-trip, idempotence, invariant) for logic with many inputs. **Coverage** is a signal, never a target."
- §2 last line: "…to make it pass ([INTEGRITY.md](INTEGRITY.md))."
- §5 add item 7: "**Integrity:** none of INTEGRITY I1–I14, or each deviation approved?"
- §6 add report line: "**Shortcuts:** `none`, or each INTEGRITY item used with the human's approval."
- §0 Operating contract, add: "**Correct before small** (`AGENTS.md`): least code never means less verification."
- Purpose sentence 2: link INTEGRITY.md beside SIMPLICITY.md.

**SIMPLICITY rule 8** (F-07): after "a real second caller" add "(look-alike code: rule 10)".

**review-change/SKILL.md** Standards:

- BLOCKING bullet appended: "; any INTEGRITY item I1–I14 ([INTEGRITY.md](../implement-change/INTEGRITY.md)) without recorded human approval." Missing check output stays VERIFICATION PENDING (§5), not BLOCKING.
- `FINDING-TEMPLATE.md` BLOCKING line gets "; an INTEGRITY item without recorded human approval" (one severity scheme).
- IMPORTANT bullet appended: "unflagged observable behavior change (rule 14, Spec when a caller breaks); a diff over ~400 changed lines, or one mixing structural and behavioral changes (rule 13): recommend a split; boundary or invariant gaps (rule 11); stale comments (rule 12); a flagged abstraction (rule 15)."

**diagnose-bug/SKILL.md:** §4 Forbidden bullet ends "(INTEGRITY I1, I12)"; Completion adds "`Shortcuts:` line (`implement-change/INTEGRITY.md`)". Stop gate adds: "never re-run a flaky loop until green (I13)".

**plan-change/SKILL.md:** §1 first bullet becomes preceded by: "Restate the real problem behind the request in one line; the asked-for solution may not be it." §4 Q5: "…generalize shared knowledge at its second instance and look-alike code only at its third (rules 9–10)?"

**Pointer lines:** `guided-implementation` (Guidance techniques): "**Integrity** — hints never propose an INTEGRITY.md shortcut; name one if the human reaches for it." `ship-change` Rules: "Correct before small (`AGENTS.md`); INTEGRITY shortcuts are BLOCKING at every phase (`review-change`)." `engineering-copilot` Stances: new numbered stance 7 "**Correct over easy** — when the right path costs more, recommend it and say what it costs; never route around a check."

## Test seams

- `npm test` (existing; `test/skills.test.mjs`) — catches: broken relative links (INTEGRITY.md links), frontmatter, budget overruns, vendor names. Misses: wording quality, contradictions between files.
- Manual grep checks per step (below) — catch: stale rule citations, leftover "second instance" wording. Miss: semantics.
- Plan review + `review-change` on the diff — catches contradictions and over-length. Wording quality is otherwise UNKNOWN (accepted, as in `2026-12-07` risks).

## Steps

1. Create `INTEGRITY.md` with the content above. — check: `npm test` (links pass); `grep -oE '\bI[0-9]+\b' .agents/skills/implement-change/INTEGRITY.md | sort -u | wc -l` = 14.
2. Edit `SIMPLICITY.md` north star, rule 8 cross-ref, rule 10, append 11–15. — check: `grep -cE '^1[1-5]\. ' .agents/skills/implement-change/SIMPLICITY.md` = 5; `git diff` touches only north star, rules 8 and 10, appended lines.
3. Add the `AGENTS.md` hard rule. — check: `npm test` (AGENTS budget); `wc -lw AGENTS.md`.
4. Edit `implement-change/SKILL.md` (§0, Purpose, §2, §5, §6). — check: `npm test`; `grep -n 'Shortcuts:' .agents/skills/implement-change/SKILL.md` matches.
5. Edit `review-change/SKILL.md` BLOCKING and IMPORTANT bullets and `FINDING-TEMPLATE.md`. — check: `npm test` (≤1400 words); `grep -l INTEGRITY .agents/skills/review-change/*.md` lists both files.
6. Edit `diagnose-bug/SKILL.md`. — check: `npm test`; grep `I13`, `Shortcuts:`.
7. Edit `plan-change/SKILL.md` §1 and §4. — check: `grep -rn 'real second instance' .agents` returns nothing; `npm test`.
8. Pointer lines in `guided-implementation`, `ship-change`, `engineering-copilot`. — check: `npm test`; `grep -rlE 'INTEGRITY|Correct over easy' .agents/skills/{guided-implementation,ship-change,engineering-copilot}/SKILL.md` lists all three.
9. `README.md` Always-on paragraph names SIMPLICITY.md and INTEGRITY.md; `CREDITS.md` gets a short "Engineering canon" section (concepts, no copied wording): Ousterhout (deep modules, define errors out of existence), Hunt & Thomas (DRY of knowledge), Metz (wrong abstraction), Meyer (Design by Contract), Feathers (characterization tests), Beck (Tidy First), Winters/Manshreck/Wright (Hyrum's Law), Khorikov (refactoring resistance), Bentley (problem definition), Fowler (debt quadrant). — check: `npm test` (README and CREDITS links).
10. Final: `npm test` full output shown; `git diff --stat`; reinstall reminder (`node bin/install.mjs --user --compat`) named for the user, not run.

## Implementation review (applied)

Fresh-context review of the diff: no BLOCKING. Applied: I1 owner exception (F-04); I3 `any` never (F-02); I7/I10/`any` never approvable (F-01); I10 vs VERIFICATION PENDING wording (F-03); I13 covers retries, sleeps, timeouts (F-05); I14 scoped to AI-generated or copied code (F-06); rule 12 "touches or invalidates" in review (S-01); size threshold split from rule 13 (F-07). Accepted refinements beyond plan text (S-02): north star "least code never means less verification"; implement-change §0 stop-and-ask clause; copilot stance 6 "never at the cost of correctness".

## Review follow-up (L1 addendum, 2026-12-08)

Source: second `review-change` of 245ff7c against both research docs ("Best Web App Stacks for the AI-Assisted Software Engineering Era" `1rETz4-ZNbatoO_EC1pjZ2XgX71V-Rw_r2lRV5NQfQMQ`, and the Canon). Findings F-01/S-01, F-02, F-03, S-02; decision D-09. Home unchanged: `INTEGRITY.md` (it is not edited here); every other file defers to its Deviations rule instead of restating the rule.

Exact edits (old → new):

1. `review-change/SKILL.md:43` BLOCKING: `any INTEGRITY item I1–I14 ([INTEGRITY.md](../implement-change/INTEGRITY.md)) without recorded human approval.` → `any INTEGRITY item except I8, I11, I12 (Spec) that its Deviations rule does not permit ([INTEGRITY.md](../implement-change/INTEGRITY.md)).` (F-01/S-01, F-03)
2. `review-change/SKILL.md:37` Spec, append: `INTEGRITY I8, I11 and I12 belong to this axis: BLOCKING when its Deviations rule does not permit them.` (F-03)
3. `review-change/SKILL.md:41` sources: insert `[INTEGRITY.md](../implement-change/INTEGRITY.md); ` before `[SIMPLICITY.md]`. (S-02)
4. `review-change/FINDING-TEMPLATE.md:17`: `an INTEGRITY item without recorded human approval` → `an INTEGRITY item its Deviations rule does not permit`. (F-01/S-01)
5. `implement-change/SKILL.md:79`: `none of INTEGRITY I1–I14, or each deviation approved by the human?` → `no INTEGRITY item I1–I14 outside its Deviations rule?` (F-01/S-01)
6. `implement-change/SKILL.md:89`: `` `none`, or each INTEGRITY item used, with the human's approval. `` → `` `none`, or each deviation INTEGRITY permits, with the human's approval. `` (same defect, found in discovery)
7. `diagnose-bug/SKILL.md:68`: `` (`none`, or each approved INTEGRITY deviation) `` → `` (`none`, or each deviation INTEGRITY permits, with its approval) `` (same defect)
8. `implement-change/SKILL.md:46`: `mocking internals,` → `mocking internal collaborators (use the real one or a fake; mock only boundaries the process does not own: network, clock, third-party APIs),` (F-02)
9. `implement-change/SKILL.md:50` Untested code: scoped to L1+ (L0 is implement → check); characterize only behavior that must stay unchanged, and add a regression test for the required new behavior instead of pinning the behavior being changed. (review follow-up)
10. `CREDITS.md` canon section: nothing to change; Khorikov is already credited. Add Research Doc 1 to this plan's sources (above).

Checks:

- After 1–7: `grep -rn "without recorded human approval\|each approved INTEGRITY\|each INTEGRITY item used" .agents` returns nothing; `grep -n "Deviations rule\|INTEGRITY permits" .agents/skills/{review-change,implement-change,diagnose-bug}/*.md` shows the 6 edited lines.
- After 3 and 8: `grep -n "INTEGRITY.md.*SIMPLICITY.md" .agents/skills/review-change/SKILL.md` matches line 41; `grep -n "mock only boundaries" .agents/skills/implement-change/SKILL.md` matches.
- Final: `npm test` full output shown (links, budgets: review-change ≤1400 words, implement-change ≤1200); `git diff --stat` touches only the 5 skill files (including `ship-change/SKILL.md`) plus this plan and the decisions record.

Seams: `npm test` catches broken links and budget overruns but not meaning; grep checks catch leftover stale copies; consistency between files is checked by reading the four locations together.

## Open questions

- (none)
