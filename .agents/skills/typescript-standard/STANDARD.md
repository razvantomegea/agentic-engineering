# TypeScript Standard

The conventions every TypeScript repo follows. IDs match `scripts/ts-standard.mjs audit`. "Why" explains the value for agents: fewer places to look, earlier and louder errors, no silent escape hatches.

Existing repository conventions win only where they meet the same intent. A framework that dictates otherwise (Next.js route files, Angular/Nest naming) gets the narrow exemption listed in [PROFILES.md](PROFILES.md), not a blanket opt-out.

## 1. Runtime and packaging

| ID | Rule | Why |
|---|---|---|
| TS-03 | pnpm, pinned with `packageManager`; exactly one lockfile. In a monorepo, use `catalog:` for shared versions. | One install command, reproducible CI, one version per tool. |
| TS-04 | Node pinned to the current Active LTS in `.nvmrc` and `engines.node`. | The agent, CI and humans run the same runtime. |
| TS-05 | ESM only: `"type": "module"`. | One module system; avoids TS1295/CJS interop errors that agents loop on. |
| TS-20 | `.gitignore` excludes `node_modules`, build output and caches. | Biome (`vcs.useIgnoreFile`), fallow and editors skip what git ignores. |

## 2. Compiler

| ID | Rule | Why |
|---|---|---|
| TS-08 | TypeScript 7 (the native compiler). TS 6 only while a required tool still needs the TS 6 API; see [GUARDRAILS.md](GUARDRAILS.md). | Typechecks about 10× faster, so the feedback loop stays inside the agent's patience. |
| TS-09 | `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`: required. `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`, `verbatimModuleSyntax`, `erasableSyntaxOnly`: expected unless the profile exempts them. | The compiler catches the undefined access, missing branch and wrong import that an agent would otherwise ship. |
| TS-10 | `types` listed explicitly (for example `["node"]`). | Since TS 6 nothing is auto-loaded; explicit globals stop phantom types. |
| — | `erasableSyntaxOnly`: no `enum`, no runtime `namespace`, no parameter properties. Use `as const` objects and unions instead. | Plain TypeScript that Node and every bundler run without a transform step. |

## 3. Code shape

| ID | Rule | Why |
|---|---|---|
| TS-15 | Code is organised by feature: `src/features/<name>/` with one public `index.ts`. Other features import only that `index.ts`; fallow's `deep-modules` preset enforces it. | One obvious home per behaviour. An agent reads a feature's `index.ts` to learn its API instead of grepping internals. |
| — | `src/shared/` holds small generic helpers with no feature knowledge. No `utils/` dumping grounds, and no barrel files apart from a feature's `index.ts`. | Stops "helper" sprawl and duplicate helpers. |
| TS-23 | Named exports only. Framework files that need a default export are exempt (listed in PROFILES.md). | Grep and rename find every use, and one symbol has one name. |
| — | Files are kebab-case (`invoice-total.ts`); dotted suffixes such as `user.service.ts` are fine. | No casing bugs on case-insensitive filesystems (Windows, macOS). |
| — | Biome warns above a cognitive complexity of 15; `fallow health` flags oversized files and hotspots. Split along behaviour, not into helper layers. | Each unit fits in one read. |
| TS-21 | Only `src/env.ts` reads `process.env`. It validates with zod and exports a typed `env`. | Configuration fails at startup, not at 3 a.m. |
| — | External data (HTTP, env, files, queues, third-party APIs, `JSON.parse`) is parsed with a zod schema at the boundary, and types are derived with `z.infer`. Inside the boundary, trust the types. | One source of truth per shape; no `as` casts on untrusted data. |
| TS-24 | `src/types/reset.d.ts` makes `JSON.parse` and `.json()` return `unknown` instead of `any`. | The compiler then refuses to use parsed data until a schema validates it. This closes the biggest `any` leak, which Biome has no `no-unsafe-*` rules for. |
| TS-22 | No `any`, no `as any` / `as unknown as`, no non-null `!`, no `@ts-ignore`. `@ts-expect-error` and lint disables need a reason (`-- why`). The single allowed `as` is a brand constructor or type guard, with a reasoned disable. | Agents copy the escape hatches they see. Zero of them means zero copies. |
| — | Expected failures are returned as discriminated unions (`{ kind: "ok" } \| { kind: "not-found" }`), and every `switch` is exhaustive. Throw only for bugs and broken invariants, using `Error` with `cause`. | The compiler lists every case the caller must handle. |
| — | Every promise is awaited or explicitly `void`ed; `catch (error: unknown)`. | No silently lost errors. |
| — | `import type` for type-only imports. | Clean ESM output; required by `verbatimModuleSyntax`. |

## 4. Tests

- Vitest. Tests sit next to the code as `*.test.ts` and go through the feature's public `index.ts` (its seam), not internals.
- Test names state behaviour (`"returns empty for no lines"`). Expected values come from the spec or worked examples, never recomputed the way the code computes them.
- No `.only`, `.skip` or `.todo` in committed code. Tests are deterministic: fake timers, no real network, seeded randomness.
- Write the failing test first for bugs (red → green) at the highest seam that reproduces the bug.

## 5. Agent context

| ID | Rule | Why |
|---|---|---|
| TS-01 | `AGENTS.md` under about 60 lines: commands, layout, conventions tools can't catch, gotchas. Template: [templates/AGENTS.md](templates/AGENTS.md). | Loaded into every session; each line costs tokens on every task. |
| TS-02 | `CLAUDE.md` contains only `@AGENTS.md`. | One file for every agent. |
| — | `GLOSSARY.md` for domain terms (created lazily); `docs/adr/` for hard-to-reverse decisions. | Names in code match the domain, and decisions don't get relitigated. |

## 6. Enforcement and done

| ID | Rule |
|---|---|
| TS-06/07 | Scripts `lint` (`biome check`: format + lint + imports), `fix`, `typecheck`, `arch`, `audit:code`, `test`, and `check`, which chains them. |
| TS-11/12 | Biome with its type-aware rules and the `no-async-foreach` plugin (see `templates/biome.json`). |
| TS-13 | One formatter: Biome (`pnpm lint` checks it, `pnpm fix` applies it). |
| TS-14 | Dead-code and architecture analysis (fallow). |
| TS-16/25 | Git hooks: pre-commit runs Biome and `fallow audit` on staged files; pre-push runs `check`. Hooks are installed in every clone. |
| TS-17/18 | CI runs `check` after a frozen-lockfile install. |
| TS-19 | The agent guard hook is installed (see [GUARDRAILS.md](GUARDRAILS.md)). |

**Definition of done:** `pnpm check` passes, and its output was shown.
