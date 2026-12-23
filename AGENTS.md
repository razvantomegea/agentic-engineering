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
- **Open decisions, or a change that is hard to undo:** the user types `/grill-with-docs`, then `/implement`, which runs `tdd` and `code-review` itself. Suggest this when you see it is needed; do not start building on guesses.
- **Hard bug:** `diagnosing-bugs`. Get a failing check before trying a fix.
- **Risk domain** (auth, payments, security, migrations, data loss, infra): grill first, and finish with `engineering-handoff`.

The user's original request is the spec, together with the decisions agreed afterwards. Before building, compare your plan with it and ask about any choice of yours that weakens a requirement. Treat untested algorithms and numbers as guesses, and try them on realistic data. Review the result against the request, not only the plan.

When a `/grill-with-docs` session for work that will be built ends and the user confirms, write `docs/specs/<slug>.md`, unless the spec will live in an issue. Include the original request word for word, the agreed decisions, what is out of scope, and how to check it is done. Then stop, so the user can read it and start `/implement`.

Specs live in the issue or `docs/specs/<slug>.md`, terms in `GLOSSARY.md`, and hard-to-reverse decisions in `docs/adr/`. No issue tracker setup is needed.

## Hard rules

- Stay in the requested scope; list other work at the end. Do not print secrets or read `.env` files.
- Do not delete data, force-push, or change auth, migrations, or architecture unless the request explicitly includes that.
- Do not add dependencies unless required and explained.
- Do not weaken a test, add a suppression (`any`, ignore comments, skipped tests), or loosen a strictness config to make something pass.
- Never bypass a guard (agent hook, git hook, CI, lint rule) or use `--no-verify`. If blocked, stop and ask.
- Never hide a failure: no swallowed errors, silent fallbacks, test-only special cases, stubs reported as done, or retries that mask flakiness.
- Fix the cause where it lives, not around it. When the correct path is blocked or costs more than the request implies, stop and ask.
- Confirm paths, commands and third-party APIs in the repository or the installed version. If you cannot, say so.

## Code

Correct, then clear, then small. Reuse or extend before creating, and keep a feature's rules in one obvious place. Add no layer or option without a present need. Names explain the code; comment only what code cannot say.

Before writing code, look for a way to do it by deleting, reusing, or using the standard library or an installed dependency. Choose the smallest diff that fully meets the request, and never save lines by dropping tests, error handling or clarity. Read only the files you need, and keep reports short.

## Done

The repo's single check command passes and you show its result. Say what you did not verify. If a repo has no check command, suggest `setup-guardrails`.
