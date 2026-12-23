# Decisions: smallest everyday skill set

Date: 2026-12-23 · Baseline: 56fab49 · Decided by the user

**Problem:** the repo shipped 17 skills and required one for every plan. In the [Agent Smith benchmark](../benchmarks/2026-12-23-agent-smith.md) the skills run took longer, cost more and had more bugs than one plain prompt. That was one run with a smaller implementation model, so it is a signal, not proof.

- **D-01 No skill by default.** Skills are for open decisions, hard bugs and risky changes. This replaces "skills are mandatory" (2026-12-22) and the L0–L3 levels.
  - *Cost:* the agent has more freedom, and there is less written process to point to when it goes wrong.
- **D-02 Use mattpocock/skills for grilling, implementing, reviewing and debugging.** Our versions were largely adapted from them.
  - *Cost:* we depend on upstream changes. The README command installs the latest version.
- **D-03 Keep `setup-guardrails` and `engineering-handoff`.** Upstream has no equivalent for either. The other 15 are deleted and remain in git history.
- **D-04 The installer prints the download command and does not run it,** so people see what third-party code they install.
- **D-05 The installer deletes retired skills, including local edits.** It deletes only copies with this repo's author line, because names such as `retro` also exist upstream.
- **D-06 `--with-extras` is removed,** since there are no extras left. Old re-install commands that use it now fail with a usage message.
- **D-07 `AGENTS.md` keeps the essential integrity and simplicity rules** and adds three from the benchmark: compare the plan with the original request, treat untested algorithms and numbers as guesses, and review against the request.

**Not proven:** the new set has not been benchmarked. The next check is the same Agent Smith prompt with these skills and the same model as the plain run.
