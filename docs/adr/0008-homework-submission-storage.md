# 0008. Submission storage, size limits and backup

- Status: Proposed
- Date: 2026-12-21
- Deciders: Roland
- Related: [0003 data model](0003-homework-data-model.md), [0013 lecture notes backup](0013-lecture-notes-privacy-and-backup.md) (same mechanism)

## Context and problem statement

Submissions are files, sometimes many (a Rust project) and sometimes large (a
PPTX with images, an XLSX with data). Where are they stored, how large may they be,
how do they reach the server, and what is backed up?

Facts:

- Learning data is backed up by the sandbox's sync container with `git add -A` every 10
  minutes to a private GitHub repo; GitHub rejects files over 100 MB. The default
  `.gitignore` written by `sandbox/sync.sh` excludes only `debug/`, temp files and credentials.
- Plugin submissions through the native problem API are JSON saved **inside**
  `chats/*.json` ([`docs/plugin-session-extension-contract.md`](../plugin-session-extension-contract.md) §2),
  which would put file contents into chat records.
- Plugins have no file-upload API. `ctx.call` is JSON-only and the host route parses the
  whole body as JSON with no explicit size limit
  ([`src/server/plugin-transport.ts`](../../src/server/plugin-transport.ts)). The only
  multipart route is document conversion, capped at 26 MiB
  ([`src/server/plugin-documents.ts`](../../src/server/plugin-documents.ts)).
- Imports elsewhere cap files at 25 MiB ([`lib/notes-import-limits.ts`](../../lib/notes-import-limits.ts)).

## Decision drivers

- Never break the backup; keep the data repo small.
- Keep what is needed to re-grade and to show history.
- A clean, bounded upload path (not base64 inside JSON).
- Upstream-ready: generic host additions only.

## Considered options

### A. Upload path

1. **New host API: plugin file uploads.** A bounded multipart route that streams files into the plugin's data directory (for example `ctx.uploads`), with per-file and per-request caps.
2. **Base64 through `ctx.call`.** No host change, but about 33% overhead, whole-body buffering, and no size cap.
3. **ZIP upload** of a whole project through option 1, unpacked server-side with zip-bomb limits.

### B. What is kept and backed up

1. **Keep everything, back up everything**, with hard caps that keep every file far below 100 MB.
2. **Keep everything; back up sources and grades only.** Large or derived files (build outputs, page images, converted text, binaries) go under `cache/` and are ignored by the backup.
3. **Keep only grades and feedback** after grading; delete submission files.

## Pros and cons of the options

- A1 is the right shape and benefits other plugins (lecture-notes imports, audio for ASR), but it is a host change to propose upstream.
- A2 needs no host change but is fragile for anything over a few MB.
- A3 suits multi-file code projects; it needs careful extraction limits (file count, total size, path traversal).
- B1 is simple but grows the repo with every attempt.
- B2 keeps the repo small while keeping what matters.
- B3 loses the ability to re-grade or to look back at your own work.

## Recommendation

- A1, with A3 for projects. Proposed caps: 25 MiB per file, 50 MiB per submission,
  500 files per submission, matching existing import limits.
- B2. Backed up: `assignment.json`, submitted source and text files, `grade.json`.
  Not backed up (`cache/`): build outputs, rendered images, converted text, and binary
  office files above a threshold (open question 2).

Recommended data-repo `.gitignore` lines (same mechanism as [ADR-0013](0013-lecture-notes-privacy-and-backup.md)):

```
core-plugin-data/*/cache/
```

## Open questions

1. Are the caps (25 MiB per file, 50 MiB per submission) right for your work?
2. Should binary office files (DOCX, PPTX, XLSX) be backed up? They are usually small, but slides with images can reach tens of MB.
3. Keep every attempt's files, or only the latest attempt plus all grades?
4. Until the host upload API exists, is base64 through `ctx.call` with a plugin-side cap acceptable as a temporary path?
