# Benchmark: Agent Smith duel, skills workflow vs one plain model

Date: 2026-12-23. Game baseline: `matrix-sandbox` 67be890. Skills: 56fab49. One task, one run per side.

## Result
Both builds work, and the engineer found no difference when playing them. The plain run was faster, cheaper and had fewer bugs. This does not isolate the effect of the skills, because the skills side implemented with a smaller model.

- **Plain:** one prompt, Opus 5.6 at medium, safe mode.
- **Skills:** `/plan-change` with Opus 5.6 at medium, then `/implement-change` with Sonnet 5.6 at medium, including one fresh-context review. `/ship-change` was not used.

## Measurements
Times run from the first prompt to the final report. Costs are API list-price equivalents computed from the transcripts, not a bill.

- **Time:** plain 13 min; skills 29 min (10.5 planning, 17.5 implementing).
- **Cost:** plain $3.75; skills $5.91 (planning $3.00, implementing and review $2.91).
- **Questions to the engineer:** plain 0; skills 4.
- **Gate:** both pass `pnpm check`, `pnpm build`, `pnpm test:e2e` and all 277 original unit tests. Neither removed a line from an existing test. Plain set Playwright to one worker.
- **New unit tests:** plain 35; skills 30.
- **Blind code review, average of two with the order swapped (bugs, clarity, tests, each out of 10):** plain 8, 7.5, 8.5 = 24 of 30; skills 4.5, 7.5, 6.5 = 18.5 of 30. The reviewer was the same model that wrote the plain build.
- **Behaviour and feel:** the engineer reported "they work the same". The per-item scores were not filled in and play was not blind, so there is no total out of 100.

## Reproduced differences
The same simulation was run on both builds, in the real city layout, with a player who stands still.

- **Smith flies at a player who is on foot,** against the prompt: skills 10 of 30 starts, plain 1 of 30.
- **Smith never reaches a player near a roof edge within 40 s:** 0.5 m from the edge, skills 12 of 20, plain 0 of 20; 1.5 m, skills 3 of 20, plain 0 of 20; from 3 m, none in either.
- **Air combat:** both land a similar number of strikes on a hovering or cruising player.

## Why the skills build has these bugs
Both come from the Opus plan, not from Sonnet's coding.

- Plan decision D-10 made Smith fly after being blocked on foot for 2 s. This contradicts the prompt. The planner mentioned D-10 to the engineer, but only for its rooftop part.
- The plan prescribed the landing rule that causes the roof-edge loop, down to the line that sets the speed. Its roof test did not cover edges.
- The fresh-context review found and fixed another real bug, a dash that never ended, but missed these two.
- The plain run tried its pathfinding in the real city before finishing. The skills plan's tests used small hand-made worlds.

## Ideas for the skills
These skills were retired afterwards; the ideas moved to `AGENTS.md` ([decision](../decisions/2026-12-23-minimal-skill-set.md)).

- `plan-change`: compare every decision the planner makes alone with the original request, and ask when one weakens a requirement.
- `plan-change`: mark untested algorithms and tuning numbers as hypotheses, with a check in realistic data, instead of prescribing exact code.
- `review-change`: review against the original request as well as the plan.

## Limits
- One task and one run per side; run-to-run variation is unknown.
- Different implementation models, so skills and model choice cannot be separated.
- Both runs noticed they were in a benchmark. Both said they left the answer sheet unread.
- A fair repeat uses Opus 5.6 at medium for the whole skills run.

## Shared prompt
```text
Add an Agent Smith duel to this game.

- Pressing L removes the regular Agents and spawns only Agent Smith. Pressing L again removes him and brings the regular Agents back.
- Smith never uses weapons. He fights only with martial arts.
- He mirrors the player: he fights on foot while the player is on the ground, takes off when the player flies, chases in 3D around buildings, and lands when the player lands.
- Air combat has punch and kick combos the player can parry, a dash attack with a visible warning, and hits that send him flying. Crashing into a building or the ground does extra damage.
- He is a boss: about 5 times a regular Agent's health, with his own health bar. A few seconds after defeat he returns.

The existing game must keep working when the duel is off. Add tests for the new behavior and update the project docs. Done when pnpm check, pnpm build and pnpm test:e2e pass. Commit locally; do not push.
```

## Answer sheet
- Smith appears 35–70 m away at street level, like Agents do, and returns 3 s after defeat with full health.
- If you die during the duel, you restart in the duel against a fresh Smith.
- Toggling `L` always starts the new mode fresh: full health for the opponents, no leftover bullets.
- In flight he is faster than your normal 40 m/s, but slower than your 220 m/s sprint. If you get far away he keeps chasing and does not teleport.
- If you leave flight in mid-air, he comes down and lands too.
- Parrying his dash staggers him. Bullet Time slows him like the Agents.
- `B` (guns) and `T` (debug burst) do nothing to him. He does not take over civilians.
- Defeating him adds to the existing DEFEATED counter.
- He looks like an Agent; no new model or sound files.
- Anything else: "Your call, choose what fits the game."
