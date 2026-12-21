# 0009. Lecture notes data model

- Status: Proposed
- Date: 2026-12-21
- Deciders: Roland
- Related: [0010 UX](0010-lecture-notes-ux.md), [0011 transcripts](0011-transcript-acquisition.md), [0012 gap analysis](0012-notes-transcript-gap-analysis.md), [0013 privacy and backup](0013-lecture-notes-privacy-and-backup.md), [lecture notes vision](../lecture-notes-vision.md)

Already decided (Roland, 2026-12-21): lecture notes live in a **new
`lecture-notes` core plugin**, designed upstream-ready but developed in the fork.

## Context and problem statement

Roland supplements LearnHarness with video lectures and wants notes linked to
a lecture, plus the lecture's transcript, so the agent can compare them.
What should the records look like, and how do they relate to sessions,
the knowledge graph and other plugins?

What exists:

- **No course concept.** `src/core` has no course or lecture type. The closest
  grouping is folder placement in `graph/source-organization.json`, shared by the
  chains browser and the session sidebar
  ([`docs/architecture.md`](../architecture.md#notes-and-source-organization)).
- **Session notes** ([`plugins/session-notes/src/backend.ts`](../../plugins/session-notes/src/backend.ts))
  store one `<sessionId>.md` per teach or practice session under
  `core-plugin-data/session-notes/`. The backend refuses any id that is not an existing
  session, and notes are invisible to agents.
- **Plugin data** goes under `ctx.dataDirectory`
  (`<learning data>/core-plugin-data/<id>/` for core plugins), with atomic writes
  recommended; plugins cannot write core learning files
  ([`docs/plugin-authoring.md`](../plugin-authoring.md#backend-and-data)).
- **Graph sources** come from teacher prose or imported notes via
  `POST /api/graph/import`. Plugins cannot write to the graph programmatically
  ("no programmable core-data writes", [`docs/plugin-architecture.md`](../plugin-architecture.md#non-goals)).

## Proposed shape (for discussion)

```ts
interface Course {            // optional grouping
  id: string;                 // slug or nanoid
  title: string;              // "MIT 18.06 Linear Algebra (Spring 2010)"
  provider?: string;          // "MIT OCW", "Stanford Online", free text
  url?: string;               // course home page
  createdAt: string; updatedAt: string;
}

interface Lecture {
  id: string;
  courseId?: string;          // lectures may stand alone
  number?: number;            // ordering inside a course
  title: string;
  video?: { url: string; provider: "youtube" | "ocw" | "other"; videoId?: string; durationSec?: number };
  transcripts: TranscriptRef[];          // see ADR-0011 open question 3
  sessionIds: string[];       // teaching/practice sessions about this lecture
  status: "planned" | "watching" | "watched";
  watchedUntilSec?: number;   // resume point (only if the player can report it)
  createdAt: string; updatedAt: string;
}

interface TranscriptRef {
  id: string;
  origin: "upload" | "ocw" | "asr";
  sourceUrl?: string; licence?: string; retrievedAt: string;   // attribution
  format: "srt" | "vtt" | "text" | "pdf-text";
  file: string;               // relative path of the normalized transcript
}
// Transcript file (normalized): ordered cues
interface Cue { startSec: number; endSec?: number; text: string }

// Notes: one Markdown document per lecture, like session-notes,
// optionally with timestamp anchors (ADR-0010), plus imported originals.
```

Storage layout under `core-plugin-data/lecture-notes/`:

```
courses.json                  # Course[] + Lecture[] index (versioned, atomic write)
lectures/<lectureId>/notes.md
lectures/<lectureId>/transcripts/<transcriptId>.json   # Cue[]
lectures/<lectureId>/imports/…                         # original imported files (ADR-0013 decides backup)
lectures/<lectureId>/analyses/<analysisId>.json        # gap analysis results (ADR-0012)
```

## Decision drivers

- One lecture may be watched across several sittings and discussed in several sessions.
- Notes must stay plain Markdown that Roland can read outside the app.
- Must not need host changes for v1 (plugin-only data), while leaving room for
  graph integration later.
- Keep backup small (transcripts are text; imports may be large).

## Considered options

1. **Course → Lecture → {notes, transcripts}** in a plugin-owned index (above).
2. **Flat lectures with tags** instead of courses.
3. **Reuse graph source folders** as courses: a lecture is a graph source; its folder is the course.
4. **Lecture = session**: create a teaching session per lecture and hang notes on it (as session-notes does).

## Pros and cons of the options

### 1. Course → Lecture (plugin index)

- Good, because it matches how OCW and Stanford organize material.
- Good, because it is entirely plugin-owned; no host change.
- Bad, because it is a second organisation scheme beside graph folders.

### 2. Flat lectures with tags

- Good, because it is simpler, and tags are flexible.
- Bad, because ordering lectures inside a course (lecture 1, 2, 3) has to be rebuilt from tags.

### 3. Graph source folders

- Good, because there is one organisation scheme for everything.
- Bad, because plugins cannot write `source-organization.json`, so this would need a host API.
- Bad, because a lecture exists before anything is extracted into the graph.

### 4. Lecture = session

- Good, because session-notes would work unchanged.
- Bad, because a session is a conversation with the teacher; watching a video is not, and one lecture can span several sessions.

## Recommendation

Option 1, with `courseId` optional so a one-off lecture needs no course.
Lectures link to sessions by id (`sessionIds`), so "teach me what I missed"
sessions show up on the lecture page.

## Consequences

- The plugin owns a small versioned JSON index and per-lecture folders.
- Graph integration is an explicit step (see [0012](0012-notes-transcript-gap-analysis.md)),
  not automatic.

## Open questions

1. Do you want courses at all, or flat lectures with tags (option 2)?
2. Can one lecture belong to more than one course (for example a lecture reused across playlists)? Recommended: no.
3. Should "watched" status and a resume point be tracked, or is that out of scope?
4. Should a lecture link to teaching sessions automatically (when a session is started from the lecture page) and/or manually?
5. Naming: "Course" and "Lecture" in the UI, or something broader such as "Series" and "Video", since not everything is a university lecture?
