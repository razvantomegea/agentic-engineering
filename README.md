# Agentic Engineering

A small agent setup: one policy file, three commands for everyday work, and two skills of its own. Principle:

> **Agents may do the work, but the engineer retains ownership of the mental model.**

## Install

**1. Policy and local skills, from this repo**

```bash
npx github:razvantomegea/agentic-engineering --user --compat
```

This also deletes the skills this repo used to ship, including any edits you made to those copies. Skills from other authors are kept, even if they share a name.

**2. Everyday skills, downloaded from [mattpocock/skills](https://github.com/mattpocock/skills)**

```bash
npx skills@latest add mattpocock/skills --global --skill grill-with-docs grilling domain-modeling implement tdd codebase-design code-review diagnosing-bugs
```

Pick your agents when it asks. Do not also install his Claude Code plugin: it adds all 27 of his skills and duplicates these. Update later with `npx skills@latest update --global`.

## Which skill when

| Situation | What you type |
|---|---|
| Small or clear change | Nothing, just ask |
| Open decisions, or hard to undo | `/grill-with-docs`, then `/implement` |
| Hard bug | `/diagnosing-bugs` |
| Risky change: auth, payments, security, migrations, data loss, infra | The second row, then `/engineering-handoff` |
| New product repo without automated checks | `/setup-guardrails`, once |

You type these commands. The other downloaded skills are called for you:

| Skill | Source | Called by |
|---|---|---|
| `grill-with-docs` | download | you |
| `grilling`, `domain-modeling` | download | `grill-with-docs` |
| `implement` | download | you |
| `tdd`, `code-review` | download | `implement` |
| `codebase-design` | download | `tdd` |
| `diagnosing-bugs` | download | you, or the agent |
| `engineering-handoff` | this repo | you, or the agent for risky changes |
| `setup-guardrails` | this repo | you |

`/implement` commits its work to the current branch, so create a branch first. `code-review` compares the change with the original request, so keep the request in an issue or `docs/specs/<slug>.md`.

For work that spans several sessions, his [/to-spec and /to-tickets](https://github.com/mattpocock/skills#reference) fit between grilling and implementing. Add them only when you need them.

## Code review

| Situation | Use |
|---|---|
| Small change | Nothing extra, or "review this diff for bugs" |
| Built with `/implement` | Nothing: it runs `code-review` at the end |
| Built without it, or someone else's branch | `/code-review main`, plus the issue or spec path |
| Risky change | `/code-review main`, then the prompt below in a fresh session |

`code-review` checks the repo's standards and the spec; it is not a dedicated bug hunt. For risky changes, add:

> Review the changes on this branch against main. The original request is: \<paste it>. Look only for real bugs and unmet requirements. Try to break it with realistic inputs, and reproduce each problem before reporting it. Ignore style. Don't change any code.

Paste the original request, not the plan: a review against the plan cannot catch a mistake in the plan.

Claude Code has a built-in command with the same name. The downloaded skill's report has "Standards" and "Spec" sections.

## Policy

[AGENTS.md](AGENTS.md) is always loaded and holds the workflow, the hard rules and the definition of done. Product facts stay in each repo's README and `docs/`. Mechanical rules are enforced, not written: `setup-guardrails` installs an agent hook, git hooks, CI and language packs (TypeScript, Python, Rust, C++).

Why so few skills: see the [decision](docs/decisions/2026-12-23-minimal-skill-set.md) and the [benchmark](docs/benchmarks/2026-12-23-agent-smith.md) behind it.

## Installer options

| Flag | Effect |
|------|--------|
| `--user` | Local skills → `~/.agents/skills`; policy → `~/.agents/AGENTS.md`, `~/.codex/AGENTS.md`, `~/.gemini/GEMINI.md`; `~/.claude/CLAUDE.md` imports it |
| `--repo <path>` | Local skills → `<path>/.agents/skills`; policy → `<path>/AGENTS.md` |
| `--compat` | Also copy the local skills for Claude Code, Cursor and Antigravity, and write Gemini CLI commands |

For a `--repo` install, run the download command inside that repo without `--global`. From a local clone, use `node bin/install.mjs --user --compat`.

## Optional: model choice

Not policy; pick what your hosts offer. Use lower effort for mechanical edits, higher for trade-offs and hard regressions. Raise effort before switching models, and retest your settings after a model change: levels don't map across models.

| Phase | Claude | Codex | Gemini |
|-------|--------|-------|--------|
| Explore, plan, review | Opus 5.6 `medium`, higher for hard trade-offs; Fable 5.2 to lead large agent teams | GPT-6.3 Astra, `low` for a first pass; useful as an independent reviewer | Gemini 4 Neon `high`; `xhigh` only when `high` falls short |
| Implement, debug | Opus 5.6 `medium`; `low` when you can check the result quickly | GPT-6.2 Sol at the client's default effort | Gemini 4 Neon `high`, lower for everyday edits |
| Handoff | Opus 5.6 `medium` | GPT-6.2 Sol | Gemini 4 Neon `high` |

Sources: [Opus 5.6](https://claude.dev/blog/getting-the-most-out-of-opus-5-6/), [Codex models](https://learn.chatgpt.com/codex/models), [Gemini 4 Neon](https://aistudio.google.com/docs/whats-new-gemini-4-neon). The phase mapping is this repo's judgement.

## Optional: host tips

Checked 2026-12-22. These stay here because skills are vendor-neutral.

**Any host:** state the goal, context, constraints and "done when", and leave the method open. Give the agent a way to check its own result.

**Claude Code** ([Opus 5.6 guide](https://claude.dev/blog/getting-the-most-out-of-opus-5-6/))
- Say up front when a quick first pass is enough; Opus 5.6 runs more checks by default.
- Run `/doctor prompt-audit` to find old writing rules that make replies hard to read.

**Codex** ([best practices](https://learn.chatgpt.com/guides/best-practices), [skills](https://learn.chatgpt.com/docs/build-skills), [AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md))
- Since CLI 0.176.0 the initial skill list omits descriptions, so skills may not trigger on their own. Name the skill (`$implement`), or set `omit_skill_descriptions = false` under `[features]` in `~/.codex/config.toml` and restart.
- Combined `AGENTS.md` content is cut off at 32 KiB by default (`project_doc_max_bytes`).

**Gemini and Antigravity** ([prompting](https://aistudio.google.com/docs/prompting-strategies), [thinking](https://docs.cloud.google.com/gemini/platform/models/capabilities/thinking/prompting-guide), [skills](https://antigravity.google/docs/skills))
- Put long context first and the question last, and name the specific verification steps you want.
- For Google AI Pro, Ultra and free individual users, Antigravity CLI [replaced Gemini CLI](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/) on 2026-06-18.
- Gemini 4 Neon is [available](https://aistudio.google.com/docs/whats-new-gemini-4-neon) through the paid Gemini API and, with a Google AI Pro or Ultra plan, Google AI Studio. Among the CLIs, Google [recommends Antigravity](https://geminicli.com/docs/cli/gemini-md/) for it because Gemini CLI is not optimized for it.

## Credits

The everyday skills are [mattpocock/skills](https://github.com/mattpocock/skills) (MIT), downloaded from the source and not copied here. See [CREDITS.md](CREDITS.md).
