# 0002. Where homework lives

- Status: Accepted
- Date: 2026-12-21
- Deciders: Roland
- Related: [0003 data model](0003-homework-data-model.md), [0006 code execution](0006-homework-code-execution.md), [homework vision](../homework-vision.md)

## Context and problem statement

Homework means bigger, harness-free assignments with deliverables and a rubric,
graded by the agent. It touches the agents (assigning and grading), the UI (brief,
upload, grade), storage (submissions) and code execution. Should it be a plugin
(new, or an extension of `coding-questions`) or core app code?

Relevant facts:

- Plugins are trusted local code that can add tools and instructions to the prober,
  teacher and practice agents, register problem types, run background workers and
  own views and data ([`docs/plugin-architecture.md`](../plugin-architecture.md),
  [`docs/plugin-authoring.md`](../plugin-authoring.md#choose-the-extension-point)).
  "No special Flashcards, Coding Questions or Drawing Pad domain logic belongs in host
  infrastructure" ([`docs/plugin-architecture.md`](../plugin-architecture.md#boundaries-and-ownership)).
- Core plugins ship with the app, are listed in [`core-plugins.json`](../../core-plugins.json)
  and keep data in `core-plugin-data/<id>/`; community plugins live in
  `<learning data>/plugins/<id>/`.
- [`plugins/coding-questions/`](../../plugins/coding-questions/README.md) provides code
  questions and problems with agent-written tests, but it is code-only, runs tests
  in-process ("not sandboxed"), stores answers as strings in the chat record, and
  closes a problem only through `conclude`.
- Homework needs capabilities the plugin API lacks today: file-set submissions stored
  outside `chats/*.json`, and conversion of DOCX, PPTX and XLSX
  ([`docs/plugin-session-extension-contract.md`](../plugin-session-extension-contract.md) §2,
  [`docs/plugin-authoring.md`](../plugin-authoring.md#uploaded-documents)).

## Decision drivers

- Upstream-ready (Roland, 2026-12-21): developed in the fork, shaped like the official
  core plugins so it could be offered upstream later, without interfering with upstream work.
- Multi-format deliverables (code, Typst/LaTeX, documents).
- A lifecycle longer than one practice problem (days, re-submissions).
- Minimal host changes, each one generic and justifiable on its own.

## Considered options

1. **New `homework` core plugin**
2. **Extend `coding-questions`** with a homework problem type
3. **Core app code**: a native homework stage beside teaching and practice

## Pros and cons of the options

### 1. New plugin

- Good, because it owns its own records, view, grading and runner client, and follows the host rule that domain logic stays out of the host.
- Good, because it can borrow `coding-questions`' runner ideas (fresh work directory, no shell, output caps, timeout) without inheriting its in-process execution.
- Bad, because the missing generic capabilities (file uploads into plugin storage, office document conversion) still need host API proposals.

### 2. Extend coding-questions

- Good, because the editor, diagnostics and test runner already exist.
- Bad, because Typst, LaTeX and office documents don't fit a code question, two products get mixed in one package, and homework's lifecycle doesn't match the one-active-problem practice gate.

### 3. Core app code

- Good, because it would be the most integrated.
- Bad, because it is the largest host change, against the host's stated boundary, and the hardest to offer upstream.

## Decision outcome

Chosen option: **1, a new `homework` core plugin** (Roland, 2026-12-21), because
homework spans many file types and a lifecycle longer than one practice problem,
and a dedicated plugin keeps `coding-questions` focused and host changes small.

## Consequences

- New package `plugins/homework/`, added to `core-plugins.json`, data under
  `core-plugin-data/homework/`.
- Generic host API proposals are tracked in the
  [implementation plan](../homework-implementation-plan.md): plugin file uploads,
  office document conversion, and (per [0006](0006-homework-code-execution.md)) a
  pluggable code runner.
- `coding-questions` is unchanged.
