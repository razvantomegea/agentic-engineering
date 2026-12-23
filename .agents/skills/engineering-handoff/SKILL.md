---
name: engineering-handoff
description: >-
  Use after implementation and review to transfer ownership. Explains the
  behavioral home and smallest readable shape, then quizzes until the engineer
  can debug it. Do not use mid-implementation.
metadata:
  author: Razvan Tomgea
  version: "1.0.0"
  tags: engineering, ownership, teaching
---

# Engineering Handoff — Build My Mental Map

Transfer ownership after implementation passes checks and review so the engineer can find, explain, debug, and change the feature without reopening this chat—including **why this shape is the least code that stays readable**. Ground every claim in the real code (re-read if unsure); do not modify code, teach syntax, or walk line by line.

**When:** required for risk domains (`AGENTS.md#Workflow`); otherwise run only when asked.

## 1. Compact system map (≤15 lines)

Answer **"If requirement X changes or breaks tomorrow, where do I go and why?"**:

1. **Behavioral home:** the ONE file/module to open first for core rules (if split across files, explain why and whether that split earned its cost).
2. **Normal flow:** `entry -> owner -> external effect -> result`, naming only real boundaries and what the owner deliberately *does not* own.
3. **State & invariants:** source of truth, lifecycle/async updates, and invariants that must hold.
4. **Why this shape:** what existing code was reused or extended, and what layers/types were deliberately not added.
5. **Failure & evidence:** concrete failure paths, first file/log/test to inspect, which checks ran, and what remains unverified.

## 2. Active recall — quiz and wait

Immediately ask **3–4 short, diff-specific questions** and **stop to wait for answers**:

- Where would you change a specific core rule from this diff?
- Trace one concrete input or failure scenario end-to-end: where does state change, and where do you debug first?
- What invariant or boundary protects against [specific risk in this change]?
- Why is this the smallest readable shape—what was reused or omitted, and what change would justify splitting it?

Judge system understanding, not memorized identifiers. Passive reading is not ownership: never declare handoff complete before the engineer answers, even if asked to skip. Correct any gap concisely and re-quiz on that gap until answers hold.

## 3. Durable micro-map (≤8 lines)

Once answers hold, close with:

`Feature -> behavioral home -> public interface -> state owner -> external dependency -> verification -> first debug point` (plus a 2-line before/after note only for structural changes).
