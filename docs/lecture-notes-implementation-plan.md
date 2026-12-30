# Lecture notes: implementation plan

**Approved by Roland (2026-12-29)**, to be built before homework. Each phase is its own pull
request. Phases 1 and 2 are built. The decisions are in [`docs/adr/`](adr/README.md).

## Package and host boundary

- Source in `plugins/lecture-notes/`, with its own manifest, lockfile, build and tests,
  like [`plugins/session-notes/`](../plugins/session-notes/README.md). Added to
  [`core-plugins.json`](../core-plugins.json), disabled by default. Data under
  `core-plugin-data/lecture-notes/` ([ADR-0009](adr/0009-lecture-notes-data-model.md)).
- Three of the shared [app changes](homework-implementation-plan.md#changes-to-the-app-itself)
  are used here: file uploads, starting a teaching session with a prepared goal, and web search.

## What is reused

| Need | Reuse | Reference |
| --- | --- | --- |
| Markdown editor, autosave, conflict handling | Copy of the session-notes editor and storage pattern (revision-checked save, atomic replace) | [`plugins/session-notes/src/editor.ts`](../plugins/session-notes/src/editor.ts), [`storage.ts`](../plugins/session-notes/src/storage.ts), [`backend.ts`](../plugins/session-notes/src/backend.ts) |
| Lecture page and companion panel | `registerView`, `registerSidePanel` | [`plugin-authoring.md`](plugin-authoring.md#choose-the-extension-point), [`plugin-session-extension-contract.md`](plugin-session-extension-contract.md#9-public-right-panel-contract) |
| Course and lecture tree | `ctx.ui.mountTree` | [`plugin-tree-contract.md`](plugin-tree-contract.md) |
| PDF and text imports | `ctx.documents.toMarkdown` | [`plugin-authoring.md`](plugin-authoring.md#uploaded-documents) |
| OCW fetch | Public-only fetching like [`safe-fetch.ts`](../src/agent/tools/safe-fetch.ts) (the plugin needs its own equivalent, since host modules are not a plugin API) | [ADR-0011](adr/0011-transcript-acquisition.md) |
| Gap analysis | `ctx.workers` with `resultSchema`; Cheap or Strong slot | [`plugin-authoring.md`](plugin-authoring.md#result-oriented-workers-and-background-tools) |
| Teach what I missed | `registerTools` for the teacher (read a lecture's gap report); a new session started from the lecture page | [`plugin-authoring.md`](plugin-authoring.md#existing-agents-and-content-renderers) |
| Graph | Existing Graph → Extract files flow ([`components/notes-import.tsx`](../components/notes-import.tsx)), triggered by the learner. A plugin cannot open it with a document filled in (see the last section) | [`architecture.md`](architecture.md#notes-and-source-organization) |

Checked against the documented plugin API in upstream 0.9.3
([`plugin-authoring.md`](plugin-authoring.md)): a plugin can open an existing session
(`ctx.app.openSession(id)`) but cannot start one with a goal, and it cannot use the app's web
search. Both are among the agreed app changes. Until they land, the learner pastes the goal or
the course link by hand.

The fork was synced to upstream 0.9.3 on 2026-12-29, which added `plugins/session-notes/`.

## Phases

1. **Courses, lectures and notes.** Index and records; lecture page with the editor;
   Markdown, text and PDF import as separate documents.
2. **Transcripts by upload, or a description.** SRT, VTT, text and PDF parsing into cues; paste box;
   attribution fields; a description field for lectures without a transcript.
3. **Gap analysis.** Outline worker (cached per transcript); comparison worker; report view
   that states its basis (transcript or description); token estimate; teacher tool to read
   reports; "Teach me what I missed"; "Send notes to graph".
4. **Open course material.** Web search for the course page with confirmation; link finder and
   download for official SRT and PDF transcripts on `ocw.mit.edu` pages, with attribution.
5. **Later, not v1:** handwriting and DOCX imports
   ([ADR-0010](adr/0010-lecture-notes-ux.md)), and Parakeet for long audio.

## Risks

- **Terms of Service**: mitigated by excluding YouTube caption and audio routes entirely, and by fetching only from official sources with attribution.
- **OCW page changes** break the link finder. Mitigation: clear failure, upload fallback.
- **Cost of long transcripts.** Mitigation: cached outline, on-demand runs, estimates, a configurable cap.
- **False "missed" items** (paraphrase not recognised). Mitigation: two-pass outline and evidence quotes from both sides, so the learner can judge.
- **Editor duplication** with session-notes. Mitigation: copy now, then propose a shared package upstream.
- **Guessing without a transcript**: the report may list things this lecture never covered. Mitigation: the basis is always shown, and wording is "probably covered".
- **Backup**: original imports and the Parakeet model must be excluded ([ADR-0013](adr/0013-lecture-notes-privacy-and-backup.md)).

## Testing approach

- Unit tests: index and record validation, atomic writes, conflict handling (ported from
  session-notes tests), SRT, VTT and YouTube-panel paste parsing (including malformed input),
  timestamp parsing, OCW link extraction on saved fixture pages (no live network in tests).
- Worker tests with a faux model transport: schema validation, chunk merge and de-duplication, idempotent report writes.
- Browser fixture for the lecture page and editor (like `plugins/session-notes/tests/browser.mjs`).
- Manual end-to-end in a disposable data directory, using an OCW lecture with an official SRT.

<a id="details-to-confirm-before-building"></a>

## Details settled before building

Roland accepted these suggestions together when approving the plan (2026-12-29).

1. **Clickable times.** When the lecture link is a YouTube link, a typed `[12:34]` opens the
   video at that moment.
2. **Side panel** with a lecture's notes during teaching sessions: after v1.
3. **Editor code.** Copy the session-notes editor first, and propose a shared package upstream
   once both plugins are stable.
4. **Sending notes to the graph.** Plugins cannot write to the graph, by design
   ([non-goals](plugin-architecture.md#non-goals)). One more small app change opens
   Graph → Extract files with the notes filled in, so the learner still confirms the import.
5. **Replacing a transcript.** A new upload replaces the old one after a confirmation.

## Phase 1 as built

- The index also lists each lecture's imports: `imports: { id, name, importedAt, notices }[]`.
  [ADR-0009](adr/0009-lecture-notes-data-model.md) did not say where these are kept.
- Original imported files are **not kept yet**. Storing them under `local/` needs the file
  uploads app change, which has not been built.
- Saving uses the app's `ctx.storage.withWriteScope`, which did not exist when the plan was
  written. It still checks the revision and replaces the file atomically.
- Notes and each converted import can be at most 2 MiB of text.

## Phase 2 as built

- A transcript record also has the uploaded file's `name` and the converter's `notices`, which
  [ADR-0009](adr/0009-lecture-notes-data-model.md) did not list.
- A pasted transcript has the origin `upload`. The content decides the format, so a pasted SRT
  is read as SRT.
- The source link and licence are optional and typed by the learner. When missing, the page
  says "not given".
- Cues are stored as uploaded. Only the page joins them into passages of about 30 seconds.
- A description is kept when a transcript is added, and shown again if the transcript is removed.

## Choices to confirm

Two choices came up while building phase 1. They are built as suggested, and **Roland has not
confirmed them yet**:

1. Deleting a lecture asks first, then permanently deletes its notes and imports. Deleting a
   course keeps its lectures, without a course.
2. Imported documents can be read and removed in the app, but not edited.

## To decide in phase 3

Upstream 0.9.3 lets a plugin add its own kind of teaching session (`registerSessionKind`,
[`plugin-authoring.md`](plugin-authoring.md#session-kinds-and-records)). That could cover "Teach me what I missed"
without the app change for starting a session with a prepared goal. It has not been tried.
