# 0013. Privacy and backup for notes and transcripts

- Status: Accepted
- Date: 2026-12-29
- Deciders: Roland
- Related: [0008 homework storage](0008-homework-submission-storage.md) (same backup mechanism), [0009 data model](0009-lecture-notes-data-model.md), [0011 transcripts](0011-transcript-acquisition.md)

## Context and problem statement

Notes are personal; transcripts are third-party content (often CC BY-NC-SA);
imported files and audio can be large. Roland's setup backs up the whole
learning-data directory to a **private** GitHub repo every 10 minutes. What
goes into the backup, what stays local, and what leaves the machine?

Facts about the current setup:

- Learning data lives in `LH_DATA_DIR` (`/work/data` in the sandbox), anchored by
  [`config.ts`](../../config.ts). Core plugin data goes under
  `core-plugin-data/<id>/` ([`docs/architecture.md`](../architecture.md#storage-and-notifications)).
- The sandbox's sync script (`sandbox/sync.sh`, not modified by this work) runs
  `git add -A` on the data directory and writes a default `.gitignore` **only if none
  exists**. That file excludes `debug/`, temp files and credential files.
- GitHub **rejects files over 100 MB** and warns above 50 MB; large repositories slow
  every sync.
- **Existing problem:** the managed Parakeet model downloads about 670 MB to
  `<learning data>/dictation/models/parakeet-tdt-0.6b-v3-int8`
  ([`docs/parakeet-model.md`](../parakeet-model.md)), with at least one file over 100 MB.
  The default `.gitignore` does not exclude it, so enabling Parakeet in the sandbox
  would break pushes today.
- What leaves the machine: model calls go to the configured provider (Claude Code CLI or
  API key). Gap analysis sends notes and transcript text to that provider.

## Decision drivers

- Never break the backup (no file over 100 MB; keep the repo small).
- Notes, small transcripts and analysis results are worth backing up.
- Large, re-obtainable files (audio, video, original PDFs, models) are not.
- Upstream-ready: the app should not depend on one person's sync script.

## Considered options

1. **Convention in the app**: every plugin keeps re-obtainable or large files under a
   documented `cache/` (or `blobs/`) subfolder of its data directory, and the docs
   recommend ignoring `**/cache/` in any backup. Hard size caps keep everything else
   small (for example transcripts under 5 MB, notes under 2 MB).
2. **App-level "backup manifest"**: the app writes `data/.backupignore`-style hints, and
   backup tools read them.
3. **Store large files outside `LH_DATA_DIR`** (a separate `LH_CACHE_DIR`), so nothing
   needs excluding.
4. **Git LFS** in the data repo for large files.

## Pros and cons of the options

### 1. `cache/` convention

- Good, because it is simple, works with any backup tool, and needs no host change.
- Bad, because it relies on the user (or the sandbox kit) adding ignore lines once.
  In this sandbox that means editing `/work/data/.gitignore` by hand, or a future change to
  `sandbox/sync.sh`, which this work does not touch.

### 2. Backup manifest

- Good, because it is self-describing.
- Bad, because it is a new, non-standard mechanism that every backup tool would have to learn.

### 3. Separate cache directory

- Good, because the data directory stays backup-clean by construction.
- Bad, because it needs a host change (a new environment variable and a plugin API field such as `ctx.cacheDirectory`) and one more Docker volume.

### 4. Git LFS

- Good, because large files are backed up too.
- Bad, because GitHub LFS has storage and bandwidth quotas, and it adds tooling to the sync container.

## Decision outcome (Roland, 2026-12-29)

Option **1**, folders inside the plugin's data directory that the backup skips:

| Data | Backed up? |
| --- | --- |
| Courses, notes, converted imports (Markdown), transcripts, descriptions, reports | Yes |
| Original imported files (for example PDFs) | No, `local/`; the converted Markdown is kept |
| Anything that can be rebuilt | No, `cache/` |
| Parakeet model (`dictation/models/`) | No (existing problem, see above) |

Transcripts are third-party content in a **private** repo for personal study, stored with
their source and licence. Roland accepted this.

Pressing the button is enough to send notes and transcript to the model provider. Only very
large runs ask for an extra confirmation ([0012](0012-notes-transcript-gap-analysis.md)).

Lines the data repo's `.gitignore` needs, including those for homework
([ADR-0008](0008-homework-submission-storage.md)):

```
core-plugin-data/*/cache/
core-plugin-data/*/local/
core-plugin-data/*/protected/
dictation/models/
```

Roland agreed to a **separate, later change** to `sandbox/sync.sh` that adds these lines to
existing data repos too. This documentation work does not touch `sandbox/`.

## Consequences

- Until the sandbox change lands, the lines must be added to `/work/data/.gitignore` by hand
  before either plugin is used.
- Adding a line does not remove files that were already committed. Those stay in the backup's
  history.
- Original imports are lost if the data volume is lost. Their converted text is not.
