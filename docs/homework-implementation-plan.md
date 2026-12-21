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
| Homework page, list, upload, grade view | `registerView`, `mountMarkdown`, host dialogs, `mountTree` for file lists | [`plugin-authoring.md`](plugin-authoring.md#controlled-host-ui), [`plugin-tree-contract.md`](plugin-tree-contract.md) |
| Linking to the lesson | Read-only `ctx.learning` (`getSession`, `graph()`) | [`plugin-authoring.md`](plugin-authoring.md#backend-and-data) |
| Runner job design | coding-questions' runner pattern: fresh directory, no shell, output caps, process-group kill | [`plugins/coding-questions/src/runner.ts`](../plugins/coding-questions/src/runner.ts) |
| PDF text and page images | pdfjs conversion and rendering | [`src/agent/tools/pdf-read.ts`](../src/agent/tools/pdf-read.ts), [`pdf-figure.ts`](../src/agent/tools/pdf-figure.ts) |

## Host API proposals (generic, to offer upstream)

1. **Plugin file uploads** (`ctx.uploads` or a bounded multipart route that streams into
   the plugin's data directory), per [ADR-0008](adr/0008-homework-submission-storage.md).
   Also used by lecture notes.
2. **DOCX in `ctx.documents.toMarkdown`**, per [ADR-0007](adr/0007-homework-document-deliverables.md).
   Shared with lecture notes imports.
3. Optional, later: **`ctx.cacheDirectory`**, a non-backed-up plugin directory
   ([ADR-0013](adr/0013-lecture-notes-privacy-and-backup.md)).

Each is a separate, small proposal. If one is declined, the plan falls back to the
temporary path named in the ADR.

## Phases

1. **Records and view, no execution.** Assignment, submission and grade records with atomic
   writes; homework list and page; manual "Request homework" that creates an assignment
   from a session or graph selection; upload (temporary path until host API 1 exists);
   agent grading of text-based deliverables (Markdown, source code read as text).
2. **Proposals and harness-free conversation.** `propose_homework` tool for the agreed
   agents; accept, decline and later; the assignment conversation for clarifying the brief
   (honour system, no enforcement).
3. **Runner.** Runner image and job server; app-side client with a shared secret;
   compile and test for the v1 languages; checks feed grading; limits per ADR-0006.
4. **Documents.** Typst and LaTeX compilation in the runner; office conversion
   (MarkItDown in the runner, or host DOCX support); page images for `needsVisual` criteria.
5. **Polish.** Re-submission policy, grade history, disputes (if wanted), backup ignore
   documentation.

## Risks

- **Prompt quality**: when to propose, how to write rubrics, and Mitigation: committed rubric, versioned prompts.
- **Grading drift and cost**: big submissions are expensive. Mitigation: text-first, page-image caps, token estimates shown before grading, Strong slot only for the final grade.
- **Runner security**: misconfiguration (network left on, data volume mounted) defeats the purpose. Mitigation: a self-check endpoint that reports its own network reachability and mounts, shown in plugin settings.
- **Image size**: toolchains can reach several GB. Mitigation: layered Dockerfiles; choose languages deliberately.
- **Upstream divergence**: host API proposals may be declined. Mitigation: temporary paths kept in the plugin.
- **Backup bloat**: mitigated by `cache/` and caps; documented `.gitignore` lines.

## Testing approach

- Unit tests (Node test runner, as existing plugins): record validation, atomic writes,
  rubric scoring arithmetic, upload caps and path-traversal refusal,
  ZIP extraction limits.
- Runner tests: per-language fixtures (pass, fail, compile error, timeout, output flood,
  fork bomb, network attempt, attempt to read outside the job directory), run against the
  built image in CI or locally.
- Grading tests with a faux model transport: schema validation, correction turns,
  idempotent grade writes. No paid providers and no real learner data
  ([`plugin-architecture.md`](plugin-architecture.md#testing)).
- Browser fixture like `plugins/coding-questions/tests/browser.mjs` for the homework view.
- Manual end-to-end in a disposable data directory in the sandbox.
