# Decisions — Integrate Caveman Skill

Date: 2026-12-10 · Baseline: `05c592f` · Plan: `docs/plans/2026-12-10-integrate-caveman.md`

## Round 1 (2026-12-10)

- **D-01 Behavioral home:** Add `.agents/skills/caveman/SKILL.md` as a standalone skill in `CORE_SKILLS` (`bin/install.mjs`) and have each included skill link to `../caveman/SKILL.md`.
  - *Why:* One canonical home for the caveman rules; avoids duplicating rules across 11 `SKILL.md` files; keeps `AGENTS.md` within its 60-line / 700-word cap (`test/skills.test.mjs`); makes `/caveman` invocable standalone.
  - *Cost:* Adds one skill directory and one `CORE_SKILLS` entry.
- **D-02 Skill inclusion / exclusion list:** Exclude the 5 human-explanation / guided / practice skills (`guided-implementation`, `engineering-handoff`, `tutor-me`, `frontend-manual-practice`, `frontend-interview-drill`). Include the remaining 11 skills (`architecture-picture`, `audit-agent-setup`, `diagnose-bug`, `engineering-copilot`, `explore-system`, `implement-change`, `plan-change`, `retro`, `review-change`, `setup-guardrails`, `ship-change`).
  - *Why:* Teaching/guided skills need full explanatory prose; caveman's built-in "when to break the rules" already mandates full sentences for user questions/options, risks, security, and all persisted artifacts (code, tests, plans, HTML, commits, PRs).
  - *Cost:* 11 `SKILL.md` files get a one-line communication pointer (plus `implement-change/SKILL.md` §4 updated in place).
- **D-03 Activation mode:** Default-on for routine chat inside the 11 included skills, with caveman's full-prose exceptions always active.
  - *Why:* Extends `implement-change/SKILL.md` §4's existing terse-progress convention consistently across non-teaching skills without requiring manual `/caveman` activation every session.
  - *Cost:* Users who want verbose chat during an included skill must say `"stop caveman"` or `"normal mode"`.
- **D-04 Attribution:** Add `JuliusBrussee/caveman` to `CREDITS.md` matching the existing `mattpocock/skills` format.
  - *Why:* Proper upstream attribution and license clarity.
  - *Cost:* Minor doc addition in `CREDITS.md`.
