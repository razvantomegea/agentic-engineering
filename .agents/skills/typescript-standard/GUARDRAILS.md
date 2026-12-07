# Guardrails

Mechanical rules are enforced by tools, never by prose. Each rule sits on the earliest layer that can catch it, and CI repeats everything.

| Layer | Catches | Files |
|---|---|---|
| Compiler | Unsafe access, missing branches, wrong imports; `any` from `JSON.parse` / `.json()` (via `reset.d.ts`) | `tsconfig.json`, `src/types/reset.d.ts` |
| Biome (one tool: format, lint, imports) | `any`, floating and misused promises, non-exhaustive switches, deprecated imports, `@ts-ignore`, `!`, `process.env`, default exports, focused/skipped tests, thrown literals | `biome.json`, `biome-plugins/` |
| Architecture | Cross-feature internal imports, cycles, new dead code, duplication, complexity growth | `.fallowrc.json` |
| Agent guard (before the action) | Destructive git, publish/deploy/migrate, secrets reads, guardrail edits, config loosening (a strict flag set to `false` *or deleted*, `extends` removed), new suppressions | `.claude/hooks/guard.mjs`, `guard.config.json` |
| Git hooks | `biome check --write` + `fallow audit --staged` on commit; `check` on push | `lefthook.yml` |
| CI | `check` on a frozen lockfile with the full history; build; semgrep (OWASP + secrets) | `.github/workflows/ci.yml` |
| Review (judgement) | Domain naming, behavioural home, test seams, error policy | `review-change` skill |

## What the Biome setup catches (tested 2026-12-07, Biome 2.6.10 + TypeScript 7.0.2)

On a corpus of 20 typical agent mistakes, Biome alone caught 15. Biome plus `reset.d.ts` plus the `no-async-foreach` plugin plus `tsc` caught 19:

- **Caught:** floating promises (local, across modules, through generic interfaces), a promise in a condition, `async` arrow and `function` callbacks passed to `forEach` (plugin), `any` from `JSON.parse` and `fetch().json()` (compiler, through `reset.d.ts`), non-exhaustive switches, deprecated imports, thrown literals, objects in template strings, `await` on a non-promise, `any`, `@ts-ignore`, `!`, `process.env`, default exports, `.only`.
- **Not caught:** a needless truthiness check on a non-nullable object (`if (user)`). It is harmless noise; review catches it.
- Biome's type inference is its own, not the TypeScript compiler, so unusual generic code can slip through its promise rules. Its type-aware rules are still in the *nursery* group: pin Biome exactly and re-run `check` on upgrades.

**Optional strict add-on** for high-risk repos (payments, auth, handling untrusted data): run oxlint with `--type-aware`, enabling only `typescript/no-unsafe-assignment`, `no-unsafe-member-access`, `no-unsafe-call`, `no-unsafe-argument`, `no-unsafe-return`, `no-misused-promises` and `no-unnecessary-condition`, as an extra CI step. It uses the real TypeScript compiler. Off by default for simplicity.

## Agent guard

- Wire it with [templates/claude-settings.json](templates/claude-settings.json). The matcher includes `PowerShell`, because Claude Code on Windows without Git Bash has no `Bash` tool. `onFailure: "block"` fails closed, including on timeout; `timeout: 10` keeps a hung hook from stalling a session for the 600-second default. `onFailure` needs Claude Code v2.1.295 or later.
- Install the guard **last** in Phase 2. Once it is active, agents can no longer edit hooks, CI, `biome.json`, the plugins, `reset.d.ts`, boundary config or baselines; that is the point.
- The rules live in [scripts/guard.config.json](scripts/guard.config.json), and a human tunes them per repo (for example deleting `git-push` to let agents push feature branches). Tests: `node --test scripts/check-guard.mjs`.
- Cursor and Codex have their own hook formats. Wire them only after checking each tool's current hook docs; otherwise git hooks and CI are the enforcement layer for them. `fallow hooks install --target agent` can add fallow's own gate for Claude Code and Codex.

## Existing tools: keep, add or replace

| Repo has | Decision |
|---|---|
| ESLint (+ typescript-eslint) | `biome migrate eslint --write`, then remove ESLint. Keep ESLint only for plugins Biome lacks (angular-eslint templates, custom rules). typescript-eslint supports TypeScript `<6.1`, so a kept ESLint needs the TS 6 API through a package alias, following the TypeScript 7 release notes (`"typescript": "npm:@typescript/typescript6@^6"` for tools, `"@typescript/native": "npm:typescript@^7"` for `tsc`). Verify before applying. |
| Prettier | `biome migrate prettier --write`, then remove Prettier. Keep `lineWidth` and quote style to avoid a reformat diff. |
| oxlint / oxfmt | Replace with Biome, porting custom rules by hand (`biome explain <rule>` lists each rule's ESLint source). Or keep oxlint only as the strict add-on above. |
| knip / dependency-cruiser | Replace with fallow (one tool covers dead code, cycles, boundaries, duplication and complexity, and it has `audit` for changed files). Port custom boundary rules to fallow zones. |
| Jest | Vitest (Jest-compatible API). Migrate when the suite is touched anyway, or as its own approved step. |
| husky | Keep it if it already runs the same steps; otherwise lefthook. |
| npm / yarn / bun | pnpm, as a separate approved step (`pnpm import` converts the lockfile). |

## Ratchet for existing repos

Never mass-fix legacy code in the same change as the config. Make new code strict immediately and burn down old debt in small, separate PRs.

1. **Dead code, boundaries, duplication:** `fallow audit` (already in `check`) gates only findings that a change *introduces*. Record the inherited totals with `fallow dead-code --save-baseline` and `fallow health --save-baseline`.
2. **Lint:** if `biome check` reports more than about 50 errors, add an `overrides` entry for the legacy folders that downgrades the noisy rules to `warn`, and remove one folder per PR. Pre-commit already checks only staged files at full strictness. Do not use `biome lint --suppress`: agents copy whatever suppressions they see.
3. **Compiler flags:** turn on one flag per PR. A flag that would produce hundreds of errors stays off and is recorded with its count. Do not flood the code with `@ts-expect-error`.
4. **Record** every exemption and its current count in `docs/guardrails.md`, and update the counts in each ratchet PR. The audit's WARN lines must each have an entry there.

## Gotchas (verified)

- Biome 2.6 deprecates `"recommended": true` in favour of `"preset": "recommended"`; run `biome migrate --write` after upgrades.
- Biome domains set to `"recommended"` exclude nursery rules, so the template enables each type-aware rule explicitly.
- `complexity/useLiteralKeys` conflicts with `noPropertyAccessFromIndexSignature` (one wants `env.PORT`, the other `env["PORT"]`); the template turns it off.
- Biome formats with tabs by default; the template sets 2 spaces and a line width of 100.
- Biome shows at most 20 diagnostics by default; use `--max-diagnostics=none` when counting findings.
- Biome's GritQL can't scope a rule to files containing a directive (such as `"use server"`); scope plugins by path with `overrides[].plugins` instead.
- pnpm may not run the `prepare` script, so hooks stay uninstalled and bad commits pass. Run `pnpm exec lefthook install`; the audit warns (TS-25).
- `"type": "module"` missing makes TS 7 report TS1295/TS1287 under `verbatimModuleSyntax`.
- fallow `audit` needs git history: in CI use `fetch-depth: 0`. A new local repo with no base compares nothing and passes.
- pnpm blocks dependency build scripts ("Ignored build scripts"); approve them only for packages that need them (`pnpm approve-builds`).
- Agent folders (`.claude/`, `.agents/`, `.codex/`, `.cursor/`) are excluded from Biome and fallow in the templates.
