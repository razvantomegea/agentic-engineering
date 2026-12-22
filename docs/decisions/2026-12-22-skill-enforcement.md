# Decisions: skills win over host plan features

Date: 2026-12-22 · Baseline: `499ebe3` · Requested by the user

**Problem:** agents answered plan requests with a summary. Claude Code 2.1.355 injects "a title and about 25 short lines ... or more if other instructions need it" and "reply in one sentence". Nothing here claimed precedence. Of 8 recent plan sessions, 7 never loaded `plan-change`; the eighth loaded it and still wrote a 36-line summary.

- **D-01 `AGENTS.md` makes skills mandatory.** Host features set only where output goes and when to stop.
  - *Cost:* the file is at its 700-word cap, so text that skills already carry was removed: the `retro` line, the distill-then-delete sentence (still in the L2 flow) and "Missing runtime evidence is a limitation". Three other rules were shortened without changing their meaning.
- **D-02 `plan-change` keeps its rounds and shape in a host plan file.** The file is copied to the repo's plan location on acceptance. "Start" does not accept a plan that is not READY.
- **D-03 Other escape routes closed:** a summary counted as the plan (`implement-change`), picture approval counted as plan approval (`architecture-picture`), a map or diagnosis replaced the plan (`explore-system`, `diagnose-bug`), an L2 plan could stay inline (`guided-implementation`), child skills ran from memory (`ship-change`), self-review passed as independent (`review-change`).
- **D-04 Unsure between two levels: take the higher; risk domains are at least L2.** Accepted by the user.
  - *Why:* L0–L3 have no written criteria, so an agent could call work L1 and skip the saved plan.
  - *Cost:* more process on borderline work. To fit the cap, the reuse-first pointer and "never speculative edit loops" left `AGENTS.md`; `implement-change` and `diagnose-bug` still carry them.

**Limit:** this is prose. It raises compliance; it cannot guarantee it.
