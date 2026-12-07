# AGENTS.md

<!-- Keep under 60 lines. Pointers, commands and gotchas only. Rules that a tool enforces do not belong here. -->

## Project

<One sentence: what this is and who uses it.> Profile: <node-service | library | cli | web-spa | nextjs | nestjs | angular | monorepo>.

## Commands

- `pnpm check`: the definition of done. Run it before saying a task is finished, and show its result.
- `pnpm vitest run <path>`: one test file or folder (fast loop).
- `pnpm fix`: format, sort imports and apply safe lint fixes (Biome). `pnpm lint` / `pnpm typecheck`: individual steps.
- `pnpm exec fallow guard <files>`: the boundary rules for files before you edit them.
- `pnpm dev`: <how to run locally>.

## Layout

- `src/features/<name>/`: one folder per feature. `index.ts` is the only public entry; import other features only through it.
- `src/shared/`: small, generic helpers with no feature knowledge.
- `src/env.ts`: the only place that reads `process.env`.
- Tests sit next to the code as `*.test.ts` and test through the feature's public `index.ts`.
- <Other folders worth knowing.>

## Conventions that tools don't catch

- Validate every external input (HTTP, env, files, queues, third-party APIs) with a zod schema at the boundary; derive types from the schemas.
- Expected failures are returned as discriminated unions; throw only for bugs and broken invariants (`Error` with `cause`).
- Use the domain words in `GLOSSARY.md` for names. Hard-to-reverse decisions go in `docs/adr/`.

## Guardrails

Hooks, git hooks and CI block unsafe commands, secrets, suppressions and config loosening. If one blocks you, fix the cause or ask the human. Never bypass a guardrail.

## Gotchas

- <Things that surprised an agent before. Add them via a retro, not ad hoc.>
