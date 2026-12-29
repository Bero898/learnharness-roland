# 0008. Submission storage, size limits and backup

- Status: Accepted
- Date: 2026-12-29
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
  The script writes it **only when none exists**, so new exclusions never reach an existing
  data repo by themselves: the line has to be added to `/work/data/.gitignore` by hand, or
  by a separate sandbox change.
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

## Decision outcome (Roland, 2026-12-29)

- **Upload path: A1.** The app gains a bounded upload route that streams files into the
  plugin's data folder. Roland agreed to this app change, so the base64 path (A2) is not used.
- **Caps:** 25 MiB per file and 50 MiB per submission by default, editable in settings.
  A setting must never allow a backed-up file near GitHub's 100 MB limit.
- **Retention:** the files of **every attempt** are kept, not only the latest.
- **Backup: B2.**

| Data | Folder | Backed up? |
| --- | --- | --- |
| Assignment, submitted source and text files, grades | `assignments/` | Yes |
| DOCX, PPTX, XLSX and PDF up to 10 MiB per file | `assignments/` | Yes |
| The same, over 10 MiB | `local/` | No; the submission says so |
| Build outputs, rendered pages, converted text | `cache/` | No, can be rebuilt |
| Solutions and hidden tests, when protected ([0005](0005-homework-grading.md)) | `protected/` | No |

A `.gitignore` cannot filter by file size, so the plugin itself puts large files in an
excluded folder. `local/` is separate from `cache/` because its files cannot be rebuilt and
must never be cleaned up automatically.

Lines the data repo's `.gitignore` needs (same mechanism as [ADR-0013](0013-lecture-notes-privacy-and-backup.md)):

```
core-plugin-data/*/cache/
core-plugin-data/*/local/
core-plugin-data/*/protected/
```

Roland agreed to a **separate, later change** to `sandbox/sync.sh` that adds them to existing
data repos too. Until that lands, they must be added to `/work/data/.gitignore` by hand
before the plugin is used.

## Consequences

- With every attempt kept and resubmissions possibly unlimited, the data folder grows with
  each attempt. Git also keeps every version of a backed-up file for good, so deleting a
  submission later does not shrink the backup repo.
- Files in `local/` and `protected/` are lost if the data volume is lost.
- ZIP upload for whole projects (A3) and a limit on the number of files are details to
  confirm ([homework plan](../homework-implementation-plan.md#details-to-confirm-before-building)).
