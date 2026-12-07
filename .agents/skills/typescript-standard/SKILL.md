---
name: typescript-standard
description: >-
  Use when creating a TypeScript repo or auditing/aligning one with the shared standard: stack, strict config,
  module boundaries, agent guardrails. Adapts to the project type.
metadata:
  version: "1.2.0"
  tags: typescript, standards, guardrails, tooling
---

# TypeScript Standard

## Purpose

Every TypeScript repo gets the same conventions, the same commands and the same guardrails, so that humans and agents move between repos without relearning them. Mechanical rules are enforced by tools rather than by instructions. The standard adapts to the project type (profile) and to tools a repo already uses, and it is applied in two gated phases.

- [STANDARD.md](STANDARD.md): the rules (IDs `TS-xx`), each with why it matters for agents.
- [PROFILES.md](PROFILES.md): the per-project-type stack and the exemptions.
- [GUARDRAILS.md](GUARDRAILS.md): which tool enforces what, keep/replace decisions for existing tools, the ratchet for legacy debt, and verified gotchas.
- `templates/`: the starting configs. `scripts/`: `ts-standard.mjs` (detect/audit), `guard.mjs` (agent hook), `check-guard.mjs` (its tests).

## Phase 1: detect and audit (read-only, then STOP)

Write nothing. You may run only `node <this-skill>/scripts/ts-standard.mjs`, version and info commands (`--version`, `tsc --showConfig`, `npm view`), and the repo's existing check scripts to measure debt.

1. Run `node <this-skill>/scripts/ts-standard.mjs detect` and `... audit`.
2. Read `package.json`, the tsconfig files, the lint/format/test configs, CI, `README`, `AGENTS.md` and a representative feature. Confirm the profile from [PROFILES.md](PROFILES.md).
3. Look up the current stable versions of the default toolchain with `npm view`. When a major version differs from the "Last verified" list, read that tool's release notes before planning.
4. Measure debt: run the existing typecheck, lint and tests and count the errors that the target config would add. Estimate them where you can't run them, and say so.
5. Output this report and nothing else:
   1. **Snapshot:** the profile, frameworks, current tools and versions, and the audit table (FAIL/WARN only).
   2. **Decisions:** for each tool, *keep*, *add* or *replace*, with the reason ([GUARDRAILS.md](GUARDRAILS.md) table). Replace a tool only when it can't enforce a required rule.
   3. **Change list:** numbered `P-01…` items in the Phase 2 order, each with exact files (create/modify) and its expected effect on `check`.
   4. **Ratchet plan:** debt counts, baselines, folder overrides and flags deferred, with counts.
   5. **Risks:** behaviour changes, CI time, reformat diffs, framework conflicts.
   6. **Questions:** numbered, each with your recommended answer, worded so that "yes" accepts it.
   7. Ask for `APPROVE ALL`, `APPROVE P-01 P-03 …`, or `REVISE: …`.

## Phase 2: apply the approved items, in this order

Make one commit per step. Never push. Never edit managed agent policy or MCP server configuration.

1. **Runtime and packaging:** `packageManager`, `.nvmrc` + `engines`, `"type": "module"`, `.gitignore` (TS-03/04/05/20).
2. **Compiler:** merge [templates/tsconfig.json](templates/tsconfig.json) with the profile deltas. Verify with `tsc --showConfig`. Apply the ratchet for flags that would flood errors.
3. **Lint and format (Biome):** [templates/biome.json](templates/biome.json), the `templates/biome-plugins/` folder, and `src/types/reset.d.ts` from `templates/reset.d.ts.template`, plus the profile's domains and exemptions. Pin Biome exactly. Check every rule name with `biome explain <rule>`, and run `biome migrate --write` if Biome reports deprecated keys. Make the format-only commit (`pnpm fix`) separately.
4. **Boundaries and dead code:** [templates/fallowrc.json](templates/fallowrc.json), with custom zones where the profile needs them. Save baselines for legacy findings.
5. **Scripts:** merge the `scripts` from [templates/package.template.json](templates/package.template.json) and install the latest stable devDependencies.
6. **Agent context:** `AGENTS.md` from [templates/AGENTS.md](templates/AGENTS.md), filled from the real repo (≤60 lines); `CLAUDE.md` = `@AGENTS.md`; `src/env.ts` from `templates/env.ts.template`.
7. **Git hooks and CI:** [templates/lefthook.yml](templates/lefthook.yml) (`pnpm exec lefthook validate`, then `pnpm exec lefthook install`; pnpm may skip the `prepare` script, so confirm `.git/hooks/pre-commit` exists) and [templates/github-ci.yml](templates/github-ci.yml), translated if the repo uses another CI.
8. **Agent guard, last:** copy `scripts/guard.mjs` and `scripts/guard.config.json` to `.claude/hooks/`, and merge [templates/claude-settings.json](templates/claude-settings.json) into `.claude/settings.json`. After this commit, agents can no longer edit guardrail files.
9. **Verify:** `pnpm check` passes; `ts-standard.mjs audit` shows 0 FAIL; every WARN and exemption is recorded in `docs/guardrails.md` with its count; a deliberate violation (a floating promise, or a deep cross-feature import) is blocked at commit. Report with the labels TESTED / STATICALLY SUPPORTED / UNKNOWN.

## Rules while applying

- **Verify, don't guess:** confirm every version, flag, rule name and CLI option against the installed tool (`--help`, its JSON schema, `biome explain <rule>`). The templates were verified on 2026-12-07; tools move on.
- **Fix the intent, not the symptom:** never loosen a rule, add a suppression or skip a test to get to green. Legacy findings go to a baseline or a recorded override (the ratchet).
- **Don't mix work:** config, reformatting and code fixes go in separate commits; behaviour changes are out of scope.
- **Exemptions are narrow:** limited to the paths a framework needs, and recorded.

## Ongoing use

- **Drift check:** run `ts-standard.mjs audit` (optionally in CI, or across all repos). Any FAIL means the repo has drifted.
- **Upgrades:** bump Biome exactly, run `biome migrate --write` (its type-aware rules are still nursery and can change in minor releases), re-run `check`, and update "Last verified" in [PROFILES.md](PROFILES.md).
- **New mistakes:** when an agent makes a mechanical mistake, add a lint rule or a guard rule, not another line in `AGENTS.md`.

## Prerequisites

- Node ≥ the current Active LTS, git, and network access to the npm registry.
- Claude Code v2.1.295 or later for the guard's `onFailure: "block"` (older versions let the action through if the hook fails).
- The human is available to approve Phase 1.

## Limitations

- Typed for Claude Code hooks. For Cursor and Codex, wire their hooks only after verifying their current APIs.
- Only the `node-service` profile was tested end to end; check the other profiles' framework settings in the repo.
- Judgement rules (naming, behavioural home, test seams) stay with review (`review-change`).

## Troubleshooting

| Failure | Action |
|---|---|
| Commits with lint errors go through | Hooks not installed in this clone: `pnpm exec lefthook install` (TS-25) |
| Biome warns that a config key is deprecated | `pnpm exec biome migrate --write`, then re-run `check` |
| `useLiteralKeys` fights `noPropertyAccessFromIndexSignature` | Keep `useLiteralKeys` off (the template does) |
| TS1295 / TS1287 errors | Add `"type": "module"` |
| A tool needs the TS 6 API (angular-eslint, webpack loaders) | Use the TS 6 alias described in [GUARDRAILS.md](GUARDRAILS.md), or replace the tool |
| fallow audit fails with "bad revision" in CI | Checkout with `fetch-depth: 0` |
| fallow reports config or scripts as unused files | Add them to `entry` or `ignorePatterns` in `.fallowrc.json`, with a reason |
| The guard blocks a legitimate action | A human edits `.claude/hooks/guard.config.json` |

## Examples

- **Use:** "Align `billing-api` with our TypeScript standard." / "Set up a new TS library the standard way." / "Audit all our TS repos for drift."
- **Do not use:** "Fix this failing test" → `diagnose-bug`; "Plan the invoice export feature" → `plan-change`.
