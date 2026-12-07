# Plan — Simplify the workflow and enforce guardrails

**Date:** 2026-12-07 · **Status:** ACCEPTED (APPROVE ALL; Q1–Q13 recommendations accepted) · **Branch:** `improve/simplify-guardrails`
**Decisions:** [docs/decisions/2026-12-07-simplify-and-guardrails.md](../decisions/2026-12-07-simplify-and-guardrails.md)
**Prior audit:** [agentic-engineering-skills-audit.md](../../agentic-engineering-skills-audit.md)

Goals in priority order: (1) a workflow one person can remember without a router; (2) fewer tokens, each rule said once; (3) mechanical rules enforced by hooks, git hooks, lint and CI, prose kept for judgement; (4) port the strongest ideas from mattpocock/skills (MIT); (5) language rule packs for TypeScript, Python, Rust, C++ and their boundaries.

## 1. Inventory (baseline `611199e`)

| File | Lines | Words | Desc chars | Tier |
|---|---|---|---|---|
| AGENTS.md | 63 | 799 | — | policy |
| engineering-copilot | 100 | 854 | 176 | core |
| explore-system | 92 | 348 | 192 | core |
| plan-change (+ PLAN-TEMPLATE 108/1,250, QUESTION-BANK 115/1,304, UI-SPEC 30/466) | 120 | 1,386 | 190 | core |
| implement-change (+ SIMPLICITY 16/504) | 134 | 1,362 | 196 | core |
| guided-implementation | 103 | 700 | 186 | core |
| diagnose-bug | 90 | 565 | 192 | core |
| review-change | 166 | 1,624 | 173 | core |
| engineering-handoff | 78 | 604 | 193 | core |
| ship-change | 108 | 853 | 184 | core |
| audit-agent-setup | 153 | 781 | 191 | core |
| architecture-picture (+ HTML-PAGE 142/647) | 80 | 516 | 181 | extra |
| frontend-interview-drill | 96 | 586 | 187 | extra |
| frontend-manual-practice (+ CURRICULUM 188/613) | 108 | 723 | 189 | extra |
| tutor-me | 71 | 607 | 189 | extra |

## 2. Audit status (Part F and material items)

| Item | Status | Evidence |
|---|---|---|
| F1 C1 triage | DONE (modified) | `AGENTS.md#Request triage`; `2026-11-13-skill-compression#D-02` |
| F2 A1 boundary once | PARTIAL by decision | copies in `plan-change#Documentation-only boundary`, `review-change#0`; rationale obsolete since `2026-11-17#D-04` |
| F3 A2 + E4 copilot | PARTIAL | 854 words, model ladder line 17, "What should I do?" not first |
| F4 B3 ledger | DONE | `review-change#2C`, `#7` item 4 |
| F5 A4 + E1 | PARTIAL / REJECTED | template folded into `review-change#6`; `_shared/` rejected |
| F6 B2 simplicity | DONE | `implement-change/SIMPLICITY.md` |
| F7 B3 reuse | DONE | SIMPLICITY rules 9–10 |
| F8 B4 bug class | DONE | `diagnose-bug#Fix the class, not the case` |
| A5 hint ladder | CLOSED by decision | `2026-11-13-skill-compression#D-04` |
| A6 descriptions | DONE | all ≤196 chars, tested |
| A7 one complexity table | PARTIAL | `ship-change#Complexity`, copilot rows A–D |
| A8 README roles | OPEN | `README.md#Roles` |
| B5 stop gate | DONE | `diagnose-bug#Stop gate` |
| B6 `disable-model-invocation` | PARTIAL | kept, other vendors unverified |
| B7 `codebase-design` reference | DONE | no references remain in `.agents/` |
| Model routing in skills | OPEN | 11 skills + AGENTS.md + README |
| N-6 `npm test` skips `shebang.test.mjs` | OPEN | `package.json#scripts.test` |
| N-7 this repo has no guardrail of its own | REPORT ONLY | no `.github/`, git hooks or `.claude/` |

## 3. Change list

| ID | Change | Files: lines before → after (estimated) |
|---|---|---|
| P-01 | This plan + decision record | new docs |
| P-02 | AGENTS.md: workflow, definition of done, 3 hard rules, risk-domain ownership rule; drop Roles | 63/799 → ≤60/≤700 |
| P-03 | engineering-copilot: "what next" first, one routing table | 100 → ~55 |
| P-04 | ship-change: one line per workflow step; delete tool diagram | 108 → ~50 |
| P-05 | plan-change: grilling rounds, SHORT-PLAN default | 120 → ~110; QUESTION-BANK ~110; new SHORT-PLAN |
| P-06 | implement-change: TDD loop | 134 → ~115; SIMPLICITY unchanged numbering |
| P-07 | diagnose-bug: feedback-loop gate | 90 → ~88 |
| P-08 | review-change: fixed point, parallel axes, smells, packs, strictness BLOCKING | 166 → ~120, ≤1,400 words; new FINDING-TEMPLATE |
| P-09 | engineering-handoff: trigger only | 78 → ~76 |
| P-10 | DEEP-MODULES.md in `plan-change/` (Q2) | new ≤40 |
| P-11 | audit-agent-setup: guardrail check; drop model roles | 153 → ~145 |
| P-12 | Remove model routing from remaining skills | −1 line each |
| P-13 | New `retro` skill | ≤50 |
| P-14 | New `setup-guardrails` skill + language packs + guard | new |
| P-15 | Guard tests | new `test/guard.test.mjs` |
| P-16 | Installer CORE_SKILLS; test script includes shebang + guard tests | +2 lines |
| P-17 | skills.test.mjs budgets, links, names, frontmatter | ~165 → ~230 |
| P-18 | README + CREDITS.md | 97 → ~85 |

## 4. Removals and new homes

| Removed / moved | Now lives |
|---|---|
| Model ladder, blog baseline, vendor roles | README.md optional table |
| ship-change tool diagram, L0/L1/solo paths | AGENTS.md workflow |
| AGENTS.md EXPLORE→…→EXPLAIN line, solo line, ownership gate | AGENTS.md workflow + risk-domain list; trigger in engineering-handoff |
| ADR for hard-to-reverse decisions | AGENTS.md workflow (one clause) |
| Boundary copies in plan-change / review-change | AGENTS.md#Phase boundary (one-sentence link) |
| copilot rows K–O | QUESTION-BANK §5–7 (already covered there; deleted from copilot) |
| copilot rows H–J, P, Q, stances | compressed copilot |
| review-change §6 finding format | review-change/FINDING-TEMPLATE.md |
| L2 mandatory plan-mode review | plan-change readiness self-check; still required at L3 |

## 5. Accepted answers (Q1–Q13)

1. Description cap stays at 200 chars. 2. DEEP-MODULES lives in `plan-change/`. 3. Boundary copies become one link sentence (risk: a `--repo` Claude Code install without `--user` may not load AGENTS.md). 4. Workflow conflicts accepted. 5. `disable-model-invocation` verified per vendor; descriptions also say "use only when the user asks". 6. Guard wired for Claude Code only unless other hook APIs verified. 7. Shallow clone of mattpocock/skills allowed. 8. Extras untouched except model lines. 9. `npm test` includes shebang + guard tests. 10. N-7 reported only. 11. Guard self-protection wired last. 12. Agent `git push` blocked outright. 13. AGENTS.md budget: trim triage wording before dropping a rule.
