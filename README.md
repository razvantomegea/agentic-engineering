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
| Open decisions, or hard to undo | `/grill-with-docs`, then `/implement docs/specs/<slug>.md` |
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

From open decisions to code:

1. Create a branch, because `/implement` commits to the current one.
2. Run `/grill-with-docs <your request>` in normal mode, not plan mode, which blocks writing the docs. Answer the questions until nothing is open.
3. Confirm the shared understanding. The agent then writes `docs/specs/<slug>.md` with your original request and the decisions, unless the spec will live in an issue; `AGENTS.md` tells it to.
4. Read the spec, then run `/implement docs/specs/<slug>.md`, in a fresh session if the grilling was long. `code-review` checks the result against that spec.

For work that spans several sessions, his [/to-spec and /to-tickets](https://github.com/mattpocock/skills#reference) fit between grilling and implementing. Add them only when you need them.

## Which model and effort

Recommendations, not policy. They apply to any model, hosted or open source.

| Situation | Model level | Effort |
|---|---|---|
| Mechanical bulk work: renames, extraction, formatting | 1 | `low` |
| Small or clear change you can check quickly | 2 or 3 | `low` |
| Grilling, planning, design | 3 | `medium`, or `high` for hard trade-offs |
| Implementing an agreed plan | 3 | `medium` |
| Hard bug | 3 | `high` |
| Separate code review | 3, ideally a different model from the author | `medium` |
| Handling review comments, from bots or colleagues | 3 | `medium`, or `high` for unclear bugs and design objections |
| Risky change, every step: plan, implement, review, comments | 4 | `high` |
| Handoff | 3 | `medium` |
| Large agent team, or days of unattended work | 4 | `high` |

If the vendor recommends starting at `high`, use `high` where the table says `medium`. `/implement` runs its own review in the same session, so it uses the model you started it with.

If the result falls short, raise effort one step first, then the model level. Keep `xhigh` for when `high` falls short. If the result is good, try one step lower next time.

**Model levels** describe what you can trust a model with:

| Level | You can trust it to |
|---|---|
| 1 | Follow exact instructions on simple, repetitive work |
| 2 | Make small, well-described changes that you check |
| 3 | Plan, implement and debug a normal feature in a real codebase |
| 4 | Handle the hardest problems and long unattended work |

To place a model, open source or not, give it a task from your own repo that you already know the answer to. A model that cannot reliably use tools is not suitable for agent work at any level, whatever its benchmark scores. For a model you host yourself, test the exact size and quantization you run.

**Effort** is `low`, `medium`, `high` or `xhigh`. Hosts may use other names or offer fewer steps: use the nearest one. If a model has no effort setting, choose by model level only. The same name does not mean the same amount of thinking on every model, so retest after switching.

**Examples, for reference only** (checked 2026-12-23):

| Level | Claude | Codex | Gemini |
|---|---|---|---|
| 1 | Haiku 5.5 (`medium`) | GPT-6 Luna | Gemini 3.5 Flash-Lite |
| 2 | Sonnet 5.6 (`medium`) | GPT-6.1 Terra | Gemini Helium (`high`), successor to Hydrogen |
| 3 | Opus 5.6 (`medium`) | GPT-6.2 Sol (`medium`) | Gemini 4 Neon (`high`) |
| 4 | Fable 5.2 (`high`) | GPT-6.3 Astra | Gemini 4 Carbon (`medium`, stops at `high`) |

In brackets: the vendor's default or suggested starting effort, where we could confirm one.

The placements and the situation table are this repo's judgement, not benchmarked, and the same level does not mean equal quality. Vendors describe what their models are for, but we found no full ranking. Level 2 is the least certain: Google also recommends Helium at `high` for complex coding, so it may do level 3 work for you.

Sources: [Claude models](https://platform.claude.com/docs/en/about-claude/models/overview), [Claude effort](https://platform.claude.com/docs/en/build-with-claude/effort), [OpenAI model selection](https://learn.chatgpt.com/docs/model-selection), [choosing a Gemini model](https://aistudio.google.com/docs/choosing-a-model), [Gemini thinking](https://aistudio.google.com/docs/thinking), [Gemini 4 Neon](https://aistudio.google.com/docs/whats-new-gemini-4-neon).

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

### Handling review comments

For comments on your pull request, from bots such as Greptile and CodeRabbit or from colleagues, start a fresh session, give it the spec, and use:

> Go through the review comments on this PR. Check each one against the code and the original request before changing anything. Sort them into: valid, wrong, or needs my decision, with a short reason. For claimed bugs, reproduce the problem first. Then stop and show me the list.

Once you agree with the list, have the agent fix the valid ones, run the full check and draft the replies. Read replies before they are posted under your name.

- **Bots** can be wrong or miss context, so treat each comment as a claim to check. As a rule of thumb, stop after two rounds unless a real bug is still open.
- **Colleagues** often know things that are not in the code. If you disagree or a comment is unclear, ask them.
- After substantial fixes, run `/code-review main` again.

## Policy

[AGENTS.md](AGENTS.md) is always loaded and holds the workflow, the hard rules and the definition of done. Product facts stay in each repo's README and `docs/`. Mechanical rules are enforced, not written: `setup-guardrails` installs an agent hook, git hooks, CI and language packs (TypeScript, Python, Rust, C++).

Why so few skills: in a side-by-side benchmark on a real game feature, 17 mandatory skills took longer, cost more, and added plan-drift bugs compared to one plain prompt—so everyday workflow uses upstream [mattpocock/skills](https://github.com/mattpocock/skills) only when needed, and this repo keeps only policy, guardrails, and handoff.

## Installer options

| Flag | Effect |
|------|--------|
| `--user` | Local skills → `~/.agents/skills`; policy → `~/.agents/AGENTS.md`, `~/.codex/AGENTS.md`, `~/.gemini/GEMINI.md`; `~/.claude/CLAUDE.md` imports it |
| `--repo <path>` | Local skills → `<path>/.agents/skills`; policy → `<path>/AGENTS.md` |
| `--compat` | Also copy the local skills for Claude Code, Cursor and Antigravity, and write Gemini CLI commands |

For a `--repo` install, run the download command inside that repo without `--global`. From a local clone, use `node bin/install.mjs --user --compat`.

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
