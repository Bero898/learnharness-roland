# Homework: implementation plan

**Not authorized.** This plan is for review. Implementation starts only after the human
accepts the relevant ADRs ([`docs/adr/`](adr/README.md)) and approves this plan.
Execution should then be mechanical (see [`AGENTS.md`](../AGENTS.md)).

## Package and host boundary

- Source in `plugins/homework/`, with its own manifest, lockfile, build script and tests,
  modelled on [`plugins/flashcards/`](../plugins/flashcards/) and
  [`plugins/coding-questions/`](../plugins/coding-questions/README.md). Added to
  [`core-plugins.json`](../core-plugins.json), disabled by default. Data under
  `core-plugin-data/homework/`.
- Runner: a separate image and service ([ADR-0006](adr/0006-homework-code-execution.md)),
  in a new top-level folder (proposed `runner/`), plus an optional compose service
  documented for the sandbox kit. `sandbox/` itself is changed only in a separate,
  explicitly approved change.

## What is reused

| Need | Reuse | Reference |
| --- | --- | --- |
| Propose and request homework | `registerTools` and `registerInstructions` for the practice and teacher agents | [`plugin-authoring.md`](plugin-authoring.md#existing-agents-and-content-renderers) |
| Assignment conversation (clarifying the brief) | `ctx.agents` managed conversations with `kind: "input"` tools | [`plugin-authoring.md`](plugin-authoring.md#managed-conversational-agents), `examples/plugins/managed-agent` |
| Grading | `ctx.workers` with a strict `resultSchema`, shared admission pool | [`plugin-authoring.md`](plugin-authoring.md#result-oriented-workers-and-background-tools) |
| Settings (defaults the learner can change) | `registerSettings` rows; the plugin saves the values itself | [`plugin-authoring.md`](plugin-authoring.md#dedicated-settings) |
| Homework page, list, upload, grade view | `registerView`, `mountMarkdown`, host dialogs, `mountTree` for file lists | [`plugin-authoring.md`](plugin-authoring.md#controlled-host-ui), [`plugin-tree-contract.md`](plugin-tree-contract.md) |
| Counting finished plan nodes, linking to the lesson | Read-only `ctx.learning` (`getSession`, `graph()`) | [`plugin-authoring.md`](plugin-authoring.md#backend-and-data) |
| Runner job design | coding-questions' runner pattern: fresh directory, no shell, output caps, process-group kill | [`plugins/coding-questions/src/runner.ts`](../plugins/coding-questions/src/runner.ts) |
| PDF text and page images | pdfjs conversion and rendering | [`src/agent/tools/pdf-read.ts`](../src/agent/tools/pdf-read.ts), [`pdf-figure.ts`](../src/agent/tools/pdf-figure.ts) |

## Changes to the app itself

Roland agreed (2026-12-29) to plan for these small additions. They are built in the fork,
kept generic, and written so they can be offered upstream later. Each is its own change.

| Change | Used by | Reference |
| --- | --- | --- |
| **File uploads for plugins**: a bounded route that streams files into the plugin's data folder | Homework, lecture notes | [ADR-0008](adr/0008-homework-submission-storage.md) |
| **Protected plugin folder** that the agents' file tools refuse | Homework | [ADR-0005](adr/0005-homework-grading.md) |
| **Plan progress for plugins**: `derivePlanStatuses` in the plugin API | Homework | [ADR-0004](adr/0004-homework-assignment-and-harness-free-mode.md) |
| **Start a teaching session with a prepared goal** | Lecture notes | [ADR-0012](adr/0012-notes-transcript-gap-analysis.md) |
| **Web search for plugins**, using the search service set up in the app | Lecture notes | [ADR-0011](adr/0011-transcript-acquisition.md) |

DOCX reading in `ctx.documents.toMarkdown` is only needed if lecture notes import Word files
later. It is not part of v1.

## Before starting

- **Sync the fork.** Its `main` is at 0.8.0, and these docs were checked against upstream
  0.9.3. `plugins/session-notes/`, which lecture notes build on, exists only upstream.
- **Settle the details** in the last section.
- **Add the backup exclusions** ([ADR-0008](adr/0008-homework-submission-storage.md)), by hand
  or through the separate `sandbox/sync.sh` change.

## Phases

0. **App changes for homework**: uploads, protected folder, plan progress.
1. **Records and view, no execution.** Assignment, submission and grade records with atomic
   writes; settings with per-assignment overrides; Homework page; manual "Request homework"
   that creates an assignment from a session; upload;
   agent grading of text-based deliverables (Markdown, source code read as text).
2. **Proposals and harness-free conversation.** Per-session node counter; `propose_homework`
   tool for the teacher and practice agents; accept, decline and later; final project offers;
   the assignment conversation for clarifying the brief (honour system, no enforcement).
3. **Runner.** Runner image and job server; app-side client with a shared secret;
   compile and test for Python and C, with Rust, Java and R as opt-in image layers; hidden
   tests and reference solution written at the first grading, with the "Show solution and
   tests" button; checks feed grading; limits per ADR-0006.
4. **Documents.** Typst and LaTeX compilation in the runner; office conversion
   (MarkItDown and openpyxl in the runner); page images for `needsVisual` criteria.
5. **Polish.** Grade discussions with logged changes, grade history for the teacher and
   prober.

## Risks

- **Prompt quality**: when to propose and how to write a fair rubric. Mitigation: committed rubric, versioned prompts, the learner accepts every proposal.
- **Grading drift and cost**: big submissions are expensive. Mitigation: text-first, page-image caps, token estimates shown before grading, a limit on resubmissions by default.
- **Runner security**: misconfiguration (network left on, data volume mounted) defeats the purpose. Mitigation: a self-check endpoint that reports its own network reachability and mounts, shown in plugin settings.
- **Image size**: toolchains can reach several GB. Mitigation: layered Dockerfiles; choose languages deliberately.
- **Upstream divergence**: the app changes may be declined upstream, and then the fork carries them. Mitigation: keep each one small, generic and separate.
- **Backup bloat**: every attempt is kept, and an existing data repo does not pick up new ignore lines by itself. Mitigation: excluded folders, caps, and the `.gitignore` lines in ADR-0008.
- **Leaked solutions**: agents can read ordinary plugin data. Mitigation: protected storage, and nothing written before the first submission.

## Testing approach

- Unit tests (Node test runner, as existing plugins): record validation, atomic writes,
  rubric scoring arithmetic, node counting (re-plans, revisited nodes, the last node of a
  plan), rubric and test visibility, upload caps and path-traversal refusal,
  ZIP extraction limits.
- Runner tests: per-language fixtures (pass, fail, compile error, timeout, output flood,
  fork bomb, network attempt, attempt to read outside the job directory), run against the
  built image in CI or locally.
- Grading tests with a faux model transport: schema validation, correction turns,
  idempotent grade writes. No paid providers and no real learner data
  ([`plugin-architecture.md`](plugin-architecture.md#testing)).
- Browser fixture like `plugins/coding-questions/tests/browser.mjs` for the homework view.
- Manual end-to-end in a disposable data directory in the sandbox.

## Details to confirm before building

These came up while writing the docs and have not been put to Roland as questions. Each has a
suggestion, and none is decided.

1. **Default difficulty** in settings. Suggested: medium.
2. **Attempts after "Show solution and tests".** Suggested: still allowed, and marked as made
   with the solution known.
3. **Nodes dropped by a re-plan.** Suggested: they stop counting towards the next homework.
4. **ZIP upload** for multi-file projects, and at most 500 files per submission. Suggested: yes to both.
5. **TeX packages.** Suggested: `texlive-latex-extra` and `texlive-science`, with the
   available packages listed in the brief.
6. **Turning on Rust, Java or R.** Suggested: a build argument in the sandbox kit.
7. **Runner container settings** in [ADR-0006](adr/0006-homework-code-execution.md), and where its
   source lives. Suggested: as written there, in a top-level `runner/` folder.
8. **Tool and folder names**: `propose_homework`, `homework_history`, `cache/`, `local/`, `protected/`.
