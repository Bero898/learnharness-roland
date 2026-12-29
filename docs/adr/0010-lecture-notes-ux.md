# 0010. Note-taking UX and imports

- Status: Proposed (mostly answered by Roland, 2026-12-29; two questions open)
- Date: 2026-12-21
- Deciders: Roland
- Related: [0009 data model](0009-lecture-notes-data-model.md), [0011 transcripts](0011-transcript-acquisition.md), [lecture notes vision](../lecture-notes-vision.md)

Already decided (Roland, 2026-12-21): a **new `lecture-notes` core plugin**,
not an extension of `session-notes`.

## Context and problem statement

Roland watches a lecture (usually YouTube or OCW) and takes notes, either in
LearnHarness or elsewhere (paper, another editor) and imports them. How should
the lecture view look and behave, and which import formats are supported?

Reusable pieces:

- **Session Notes editor** ([`plugins/session-notes/src/editor.ts`](../../plugins/session-notes/src/editor.ts),
  [`markdown.ts`](../../plugins/session-notes/src/markdown.ts),
  [`highlighting.ts`](../../plugins/session-notes/src/highlighting.ts)): live Markdown
  editing with host math, tables and Mermaid, 500 ms autosave, conflict detection with
  "Copy draft" and "Load saved note" ([`README`](../../plugins/session-notes/README.md)).
  Plugins cannot import each other's code at runtime, so reuse means copying the source
  or extracting a shared package at build time.
- **Plugin views and panels** ([`docs/plugin-authoring.md`](../plugin-authoring.md#choose-the-extension-point)):
  `registerView` gives the plugin its own page; `registerSidePanel` gives a companion
  in the right panel that reopens on return; `registerPageWindow` remembers floating
  windows. Selection actions ("Add to Notes" in session-notes) work on transcript text.
- **Uploads**: `ctx.documents.toMarkdown` converts PDF (no OCR) and UTF-8 text up to
  25 MiB; it does **not** convert DOCX or images
  ([`docs/plugin-authoring.md`](../plugin-authoring.md#uploaded-documents)).
- **Images**: the vision model slot can read images (session attachments,
  `show_image`, [`src/agent/tools/learner-image.ts`](../../src/agent/tools/learner-image.ts)),
  which is the only route to handwritten notes, since there is no OCR.

## Decision drivers

- Taking notes while the video plays, with minimal friction.
- Linking a note to a moment in the video (so the gap analysis can align them).
- Importing notes made elsewhere, including handwriting.
- Browser-only use in Docker: no host files; everything arrives by upload.

## Considered options

### A. Layout

1. **Lecture page with an embedded player and the notes editor side by side** (plugin view).
2. **Notes only; the video plays in another browser tab.**
3. **Right-panel companion** on any page, like session-notes.

### B. Timestamps

1. **Timestamp button and hotkey** that inserts a `[12:34]` link at the caret, read from the embedded player; clicking it seeks the player.
2. **Manual timestamps** typed by the learner, parsed if present.
3. **No timestamps.**

### C. Imports

1. Markdown and plain text (existing UTF-8 path).
2. PDF (existing converter, text only).
3. Images or scanned PDFs of handwritten notes, transcribed by the vision model into Markdown, which the learner reviews before saving.
4. DOCX (needs a new converter; see [ADR-0007](0007-homework-document-deliverables.md), which needs the same thing).

## Pros and cons of the options

### A1. Embedded player and editor

- Good, because the timestamp button (B1) needs the player's current time. The
  [YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference)
  is YouTube's official, permitted way to embed and read the playback position.
- Good, because the note and the video sit on one screen.
- Bad, because embedding YouTube loads Google scripts and cookies inside LearnHarness
  (use `youtube-nocookie.com` to reduce this), and the Electron app's navigation
  and permission guards would need checking ([`docs/architecture.md`](../architecture.md#host-and-providers)).
- Bad, because some videos disable embedding.

### A2. Separate tab

- Good, because nothing new is embedded; zero privacy change.
- Bad, because timestamps can only be manual (B2).

### A3. Right-panel companion

- Good, because it is familiar from session-notes and can sit beside a teaching session about the lecture.
- Bad, because the panel is narrow for a video player.

### B1. Timestamp button

- Good, because it gives exact alignment with transcript cues, which makes the gap analysis cheaper and more accurate.
- Bad, because it only works with A1.

### C3. Handwriting through the vision model

- Good, because it is the only way to read handwriting, since there is no OCR in the stack.
- Bad, because it costs a vision call per page, and transcription errors need a review step.

## Decision outcome (Roland, 2026-12-29)

- **Layout: A2.** The app stores and shows only the **link**; the video plays elsewhere,
  for example on YouTube. The embedded player (A1) had been recommended. Roland chose the
  simpler option.
- **The lecture page** holds the link, the notes editor, the imports and the comparison report.
- **One notes document per lecture.** Imported notes are kept as **separate documents**
  beside it and are never merged into it.

What follows from having no player:

- No timestamp hotkey (B1). Timestamps are **B2**: the learner may type a time such as
  `12:34`, and nothing requires it. Proposed: when the link is a YouTube link, a typed
  `[12:34]` becomes clickable and opens the video at that moment.
- Notes usually have no times, so the comparison must work by topic
  ([0012](0012-notes-transcript-gap-analysis.md)).
- No Google scripts load inside LearnHarness, and videos that forbid embedding are no problem.

Still a recommendation:

- Imports **C1 and C2** (Markdown, text, PDF) in v1, **C3** (handwriting) later, and
  **C4** (DOCX) when the host can convert it.
- **A3** as a secondary "open this lecture's notes" panel during teaching sessions.
- Reuse the session-notes editor by **copying it at first**, then proposing a shared
  editor package upstream once both plugins are stable.

## Open questions

1. ~~Embedding YouTube~~ (answered: no, link only).
2. ~~Timestamp format~~ (follows: optional, typed as `[12:34]`).
3. ~~One notes document or several~~ (answered: one per lecture).
4. ~~Imports~~ (answered: separate documents).
5. Handwritten notes: wanted in v1? Each page costs a vision-model call, and the learner reviews the transcription before it is saved.
6. DOCX imports: wanted in v1? They need a converter in the app itself.
