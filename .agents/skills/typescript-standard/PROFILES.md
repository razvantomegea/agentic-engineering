# Profiles

`ts-standard.mjs detect` guesses the profile; confirm it with the human. A profile changes only what is listed here. Everything else in [STANDARD.md](STANDARD.md) applies unchanged.

**Default toolchain (all profiles):** pnpm · Node Active LTS · TypeScript 7 · Biome (format + lint + imports, one config) · fallow · Vitest · zod · lefthook.
Install the latest stable at setup time (`npm view <pkg> version`). Pin Biome exactly.

<details><summary>Last verified (2026-12-07)</summary>

typescript 7.0.2 · @biomejs/biome 2.6.10 (type-aware rules still nursery) · fallow 3.54 · vitest 5.1 · zod 4.6 · lefthook 2.3 · pnpm 12.26 · Node 26 (Active LTS since Oct 2026) · vite 8.4 · react 19.3 · next 16.5 · @nestjs/core 12.6 · @angular/core 22.3 · typescript-eslint 8.74 (peer `typescript <6.1`).
</details>

## node-service (API, worker, script)

- New service: Hono for HTTP. Keep Fastify or Express if they are already there.
- Dev: `node --watch src/main.ts` (Node runs erasable TypeScript directly; verify for your Node version). Build: tsdown when you ship `dist/`.
- The base `templates/tsconfig.json` applies as is.

## library

- Build with tsdown; publish ESM with an `exports` map and `"files"`.
- Add `"isolatedDeclarations": true` and `"declaration": true` (drop `noEmit` for the build tsconfig). Exported functions get explicit types, so the public API reads without the bodies.
- Extend `check` with `pnpm build && publint && attw --pack`.
- Runtime dependencies only when unavoidable; frameworks as `peerDependencies`.

## cli

- The library rules plus `bin`, a `#!/usr/bin/env node` entry, and `node:util` `parseArgs` before adding an argument-parsing dependency.

## web-spa (Vite + React, or Vue/Svelte)

- tsconfig deltas: `"module": "preserve"`, `"moduleResolution": "bundler"`, `"lib": ["es2025", "dom", "dom.iterable"]`, `"types": ["vite/client"]`, `"jsx": "react-jsx"`. Drop `rewriteRelativeImportExtensions` and use extensionless imports.
- Biome: `"domains": { "react": "recommended" }` (Vue/Svelte: their domains).
- Components can stay PascalCase only if the repo already uses it (`useFilenamingConvention` `filenameCases: ["kebab-case", "PascalCase"]`); new repos use kebab-case.
- Tests: Vitest + Testing Library; Playwright for end-to-end flows.

## nextjs (App Router)

- Keep the keys Next writes into tsconfig (`plugins`, `jsx`, `paths`, `include`), add the strict flags on top, and run `next typegen` before `tsc`. Enable `typedRoutes`.
- Exempt route files from `style/noDefaultExport` (a Biome override): `src/app/**/{page,layout,loading,error,not-found,template,default,route}.tsx?`, `middleware.ts`/`proxy.ts`, and `*.config.*`.
- Per feature: `queries.ts` (`import "server-only"`, does the auth check, returns narrow DTOs), `actions.ts` (`"use server"`, every action built with the safe-action wrapper, e.g. next-safe-action's `authActionClient`), `components/`, `index.ts`. Route files under `app/` stay thin and never touch the database.
- `"use client"` only on leaf components. Env: `src/env.ts` with `@t3-oss/env-nextjs` (separate server and client schemas, `NEXT_PUBLIC_` prefix enforced).
- Biome: `"domains": { "next": "recommended", "react": "recommended" }`, plus the tested plugins in `templates/biome-plugins/`:
  - `no-sql-raw.grit` in the top-level `plugins` (Drizzle `sql.raw()` bypasses parameters).
  - Server Actions, enforced through two path-scoped overrides:
    `{ "includes": ["**/actions.ts"], "plugins": ["./biome-plugins/server-action-wrapper.grit"] }` (no raw `export async function` in `actions.ts`) and
    `{ "includes": ["**/*.ts", "**/*.tsx", "!**/actions.ts"], "plugins": ["./biome-plugins/use-server-only-in-actions.grit"] }` (`"use server"` only in `actions.ts`, inline directives included).
- Generated, committed folders (Drizzle `drizzle/` or `src/db/migrations/`, other codegen): exclude them from Biome (`"!**/src/db/migrations"` in `files.includes`) and fallow (`ignorePatterns`). Add the folder to the guard's `protectedPaths` so agents regenerate with `drizzle-kit generate` instead of hand-editing.
- CI: add `--config p/react --config p/nextjs` to the semgrep step.
- Add to `AGENTS.md` → "Conventions that tools don't catch": `React.cache()` for per-request session and data-access reads; with Cache Components, `'use cache'` + `cacheLife()`/`cacheTag()` for shared reads and `revalidateTag()` in mutations; `after()` for post-response work; `Promise.all` + `<Suspense>` instead of request waterfalls; no N+1 or `SELECT *`, index foreign keys, cursor pagination.

## nestjs

- Nest's DI needs decorator metadata: keep `experimentalDecorators` and `emitDecoratorMetadata`, and turn **off** `erasableSyntaxOnly` and `verbatimModuleSyntax`. In Biome, set `style/useImportType` to `off` (type-only imports of injected classes break DI) and `javascript.parser.unsafeParameterDecoratorsEnabled` to `true`.
- Keep Nest naming (`billing.module.ts`, `billing.service.ts`). A feature is a Nest module folder; fallow `deep-modules` still applies through the module's `index.ts`.
- Validate at the edge with a zod pipe, use one exception filter with one error shape, keep controllers thin, and put transactions in services.

## angular

- The Angular CLI owns the build and the tsconfig. Add the strict flags plus `strictTemplates`, `strictInjectionParameters` and `strictInputAccessModifiers`. Turn off `erasableSyntaxOnly`.
- Biome for `*.ts` (with `unsafeParameterDecoratorsEnabled` if constructors use parameter decorators). Keep ESLint with angular-eslint **only** for templates (`*.html`); it then needs the TS 6 API alias (see [GUARDRAILS.md](GUARDRAILS.md)).
- Keep Angular naming (`user-list.component.ts`), standalone components and signals; one HTTP interceptor handles errors.

## monorepo (pnpm workspaces)

- `pnpm-workspace.yaml` with `catalog:` for every shared tool version. Root configs (`tsconfig.base.json`, `biome.json`, `.fallowrc.json`, `lefthook.yml`). Packages extend them; a nested `biome.json` extends the root (verify the syntax with your Biome version).
- Each package follows its own profile. Root `check` runs every package (`pnpm -r --parallel run typecheck`, then the root lint, arch and tests).
- Boundaries (fallow zones): `apps/*` never import other `apps/*`; `packages/*` never import `apps/*`; shared packages contain no framework code.
- Add Turborepo only when `check` is slow enough to justify task caching.
