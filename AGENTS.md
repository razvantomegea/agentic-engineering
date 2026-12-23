# AGENTS.md

Canonical source: agentic-engineering (`npx github:razvantomegea/agentic-engineering`; `--user`, `--repo .`, `--compat`). A product repo's README and `docs/` win for local facts.

## Objective

Build reliable software quickly while the engineer keeps ownership.

> **I am allowed not to write the code.**
> **I am not allowed not to understand the system.**
>
> **When I'm confused, don't immediately solve the problem for me. First help me build the smallest mental model necessary to reason about it.**

## Workflow

Use the least process that fits. Most work needs no skill.

- **Small or clear change:** no skill. Implement, run the check, report.
- **Open decisions, or hard to undo:** suggest `/grill-with-docs`, then `/implement` (runs `tdd` and `code-review`); never build on guesses.
- **Hard bug:** `diagnosing-bugs`. Get a failing check before trying a fix.
- **Risk domain** (auth, payments, security, migrations, data loss, infra): grill first, finish with `engineering-handoff`.

The spec is the user's original request plus agreed decisions. Compare your plan against it and ask before weakening any requirement. Treat untested algorithms and numbers as guesses and test them on realistic data. When `/grill-with-docs` finishes for work to be built and the user confirms, write `docs/specs/<slug>.md` (unless tracked in an issue) with the verbatim request, agreed decisions, out-of-scope items, and verification steps—then stop for `/implement`.

Review against the original request, not only the plan. Verify review findings in the code before fixing; skip judgement smells that add types or layers without a bug or second caller, and ask after two review rounds.

Specs live in the issue or `docs/specs/<slug>.md`, terms in `GLOSSARY.md`, hard-to-reverse decisions in `docs/adr/`. No issue tracker setup is needed.

## Hard rules

- Stay in the requested scope; list other work at the end. Do not print secrets or read `.env` files.
- Do not delete data, force-push, or change auth, migrations, or architecture unless explicitly requested.
- Do not add dependencies unless required and explained.
- Do not weaken a test, add a suppression (`any`, ignore comments, skipped tests), or loosen strictness config to pass.
- Never bypass a guard (agent hook, git hook, CI, lint rule) or use `--no-verify`. If blocked, stop and ask.
- Never hide a failure: no swallowed errors, silent fallbacks, test-only special cases, stubs reported as done, or retries that mask flakiness.
- Fix the cause where it lives for the whole input class, not around it. When the right path is blocked or costs more than implied, stop and ask.
- Confirm paths, commands, and third-party APIs in the repo or installed version; if you cannot, say so.

## Code and tokens

Correct, then clear, then small. Before writing code, look to solve it by deleting, extending an existing owner, or using the standard library or an installed dependency. Keep a feature's rules in one place and add no layer, wrapper type, or option without a present need. Choose the smallest diff that fully meets the request—never save lines by dropping tests, error handling, or clarity. Names explain code; comment only what code cannot say.

Batch parallel searches and reads, and read only what you need. Lead with the answer; skip preamble, tool narration, and full-file dumps.

## Done

Run targeted checks while iterating, and the repo's single check command once at the end—show its result and state what was not verified. If the repo has no check command, suggest `setup-guardrails`.
