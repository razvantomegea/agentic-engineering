# Decisions — Correct first, no shortcuts, and the engineering canon

**Date:** 2026-12-08 · **Plan:** [docs/plans/2026-12-08-correctness-first-integrity.md](../plans/2026-12-08-correctness-first-integrity.md)

Source: "The Software Engineering Canon" (shared Google Doc, read 2026-12-08). Round 1 asked for the source (Gemini link needed sign-in); round 2 answered "yes to all" by the user.

| ID | Decision | Supersedes | Provenance |
|---|---|---|---|
| D-01 | Precedence correct > clear > small (hard rules never traded off; plan review F-04) in `AGENTS.md` and the SIMPLICITY north star; "least code" bounds shape, never verification | SIMPLICITY north star sentence 1 ("Prefer not writing code") as the lead | Round 2 Q1, user |
| D-02 | `implement-change/INTEGRITY.md` (I1…I14) is the single home of forbidden shortcuts; `AGENTS.md` gets one hard rule: stop, say so, ask; never an easier substitute | — | Q2 |
| D-03 | Enforcement in prose: `review-change` BLOCKING for I-items; `Shortcuts:` line in implement/diagnose completion; pointer line in guided, ship, copilot. No new guard/hook rules now | — | Q3 |
| D-04 | SIMPLICITY rules 11–15 appended (contracts/boundaries, true comments, structure vs behavior, Hyrum, inline wrong abstraction); characterization/property/coverage practices in `implement-change` §2 | — | Q4 |
| D-05 | Rule 10: shared business knowledge gets one home at its second instance; incidental look-alike code waits for a third | `2026-11-13-simplicity-reuse-bugfix` rule 10 "real second instance" for incidental code | Q5 |
| D-06 | `plan-change` restates the real problem first; `review-change` IMPORTANT for unflagged observable change and diffs >~400 lines or mixing structure/behavior (review-change owns the threshold; ship-change only points to it, plan review F-06) | — | Q6 |
| D-07 | Stay within all budgets in `test/skills.test.mjs`; compress, never raise caps | — | Q7 |
| D-08 | L2 short plan plus an independent plan review because the always-on policy changes | `2026-12-07#D-02` (plan review only at L3) for this change | Q7 |
| D-09 | Review follow-up: skills defer to `INTEGRITY.md`'s Deviations rule instead of restating it (I3 `any`, I7, I10 are never approvable); `implement-change` §2 says to use real collaborators or fakes and mock only boundaries the process doesn't own; review assigns I8, I11, I12 to Spec and the rest to Standards, with INTEGRITY.md as a Standards source | Restated "without recorded human approval" wording in review-change, FINDING-TEMPLATE, implement-change, diagnose-bug | Second review F-01/S-01, F-02, F-03, S-02; user, 2026-12-08 |

## Out of scope (recorded)

Book reading list; product discovery (Cagan's four risks); DORA, Team Topologies, Conway; SRE error budgets and observability; STRIDE beyond the existing `QUESTION-BANK.md` trust-boundary questions. They describe organizations and products, not agent code behavior.

## Follow-up (not in this change)

Hook or lint candidates for `setup-guardrails`: empty `catch {}`, `.skip`/`.only` (already a suppression rule), `as any` / `as unknown as`, test-environment detection in production code.

## Risks accepted

- Integrity is enforced by review and self-report, not mechanically; an agent can still violate it until the follow-up hooks exist.
- Wording quality is not tested (as in `2026-12-07` risks).
