# Decisions: model guidance for Opus 5.6, Codex and Gemini

Date: 2026-12-22 · Baseline: `2a144f9` · Accepted by the user's "Start the plan", which took the recommendation on each question

- **D-01 Caveman voice:** keep the skill's name and activation, but require grammatical sentences.
  - *Why:* the Opus 5.6 guide says rules like "sacrifice grammar" make replies hard to read.
  - *Cost:* slightly longer chat replies.
- **D-02 Testing cap in `AGENTS.md`:** affected tests once per edit, the full check after the last edit, including review fixes. Hard bugs and risk domains are exempt.
  - *Why:* Opus 5.6 runs more checks by default. In `implement-change` alone, small and ad hoc work would miss the rule.
  - *Cost:* `AGENTS.md` is at its word cap, so Output economy and the evidence section were trimmed. "Batch independent reads" and the triage line "Never ask 'any edge cases?'" were removed; the second survives in `plan-change/QUESTION-BANK.md`. The definition of done is unchanged.
- **D-03 Host-specific tips in `README.md` only.**
  - *Why:* skills stay vendor-neutral (`test/skills.test.mjs` rejects Claude model names in them).
  - *Cost:* agents don't load the tips; they are for the human.
- **D-04 Two review rounds, then ask the human.** Findings are checked against the code before they are fixed.
  - *Why:* the guide suggests capping rounds and warns against obeying other agents blindly.
  - *Cost:* an occasional interruption, also when the agent wants to reject a BLOCKING finding. Open BLOCKING or IMPORTANT findings never count as a pass.

Not adopted: "ask for exhaustive audit records because output is more concise" and "trim thinking boilerplate". Neither is in the Opus 5.6 guide.

Sources: [Opus 5.6](https://claude.dev/blog/getting-the-most-out-of-opus-5-6/), [Codex best practices](https://learn.chatgpt.com/guides/best-practices), [Codex skills](https://learn.chatgpt.com/docs/build-skills), [Codex AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md), [Codex models](https://learn.chatgpt.com/codex/models), [Gemini prompting](https://aistudio.google.com/docs/prompting-strategies), [Gemini 4 Neon](https://aistudio.google.com/docs/whats-new-gemini-4-neon), [Google thinking guide](https://docs.cloud.google.com/gemini/platform/models/capabilities/thinking/prompting-guide), [Gemini CLI](https://geminicli.com/docs/cli/gemini-md/), [Antigravity skills](https://antigravity.google/docs/skills).
