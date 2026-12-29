# Lecture notes: implementation plan

**Not authorized.** This plan is for review. Implementation starts only after the human
accepts the relevant ADRs ([`docs/adr/`](adr/README.md)) and approves this plan.

## Package and host boundary

- Source in `plugins/lecture-notes/`, with its own manifest, lockfile, build and tests,
  like [`plugins/session-notes/`](../plugins/session-notes/README.md). Added to
  [`core-plugins.json`](../core-plugins.json), disabled by default. Data under
  `core-plugin-data/lecture-notes/` ([ADR-0009](adr/0009-lecture-notes-data-model.md)).
- No host changes are needed for phases 1 and 2. Later phases use the shared host
  proposals listed below.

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
| Graph | Existing Graph → Extract files flow ([`components/notes-import.tsx`](../components/notes-import.tsx)), triggered by the learner | [`architecture.md`](architecture.md#notes-and-source-organization) |
| Handwriting | Vision model slot through `ctx.inference` | [`architecture.md`](architecture.md#host-and-providers) |

Shared host proposals (see the [homework plan](homework-implementation-plan.md#host-api-proposals-generic-to-offer-upstream)):
plugin file uploads (audio, larger imports), DOCX conversion, and optionally `ctx.cacheDirectory`.

Checked against upstream 0.9.3: the documented plugin API gives no access to the app's web
search, so finding a course page also needs a host change.

Also checked: a plugin can open an existing session
(`ctx.app.openSession(id)`, [`plugin-authoring.md`](plugin-authoring.md)), but the
documented plugin API has no call that **starts** a teaching session with a prepared goal.
"Teach me what I missed" therefore needs a small host proposal, or a "copy this goal"
action that the learner pastes into a new session.

## Phases

1. **Courses, lectures and notes.** Index and records; lecture page with the editor;
   Markdown, text and PDF import as separate documents.
2. **Transcripts by upload, or a description.** SRT, VTT, text and PDF parsing into cues; paste box;
   attribution fields; a description field for lectures without a transcript.
3. **Gap analysis.** Outline worker (cached per transcript); comparison worker; report view
   that states its basis (transcript or description); token estimate; teacher tool to read reports; "Teach me what I missed".
4. **Open course material.** Web search for the course page with confirmation (needs the host
   change above, else the learner pastes a link); link finder and download for official SRT and
   PDF transcripts on `ocw.mit.edu` pages, with attribution.
5. **Later, not v1:** handwriting and DOCX imports (open questions in
   [ADR-0010](adr/0010-lecture-notes-ux.md)), and Parakeet for long audio.

## Risks

- **Terms of Service**: mitigated by excluding YouTube caption and audio routes entirely, and by fetching only from official sources with attribution.
- **OCW page changes** break the link finder. Mitigation: clear failure, upload fallback.
- **Cost of long transcripts.** Mitigation: cached outline, on-demand runs, estimates, a configurable cap.
- **False "missed" items** (paraphrase not recognised). Mitigation: two-pass outline and evidence quotes from both sides, so the learner can judge.
- **Editor duplication** with session-notes. Mitigation: copy now, then propose a shared package upstream.
- **Guessing without a transcript**: the report may list things this lecture never covered. Mitigation: the basis is always shown, and wording is "probably covered".
- **Backup**: Parakeet model and audio must be excluded ([ADR-0013](adr/0013-lecture-notes-privacy-and-backup.md)).

## Testing approach

- Unit tests: index and record validation, atomic writes, conflict handling (ported from
  session-notes tests), SRT, VTT and YouTube-panel paste parsing (including malformed input),
  timestamp parsing, OCW link extraction on saved fixture pages (no live network in tests).
- Worker tests with a faux model transport: schema validation, chunk merge and de-duplication, idempotent report writes.
- Browser fixture for the lecture page and editor (like `plugins/session-notes/tests/browser.mjs`).
- Manual end-to-end in a disposable data directory, using an OCW lecture with an official SRT.
