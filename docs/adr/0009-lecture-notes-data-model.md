# 0009. Lecture notes data model

- Status: Accepted
- Date: 2026-12-29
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

## Shape of the records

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
  video?: { url: string };    // a link only; the video plays outside the app (ADR-0010)
  description?: string;       // learner's summary of objectives and content, used without a transcript (ADR-0012)
  transcript?: TranscriptRef; // at most one (ADR-0011)
  sessionIds: string[];       // teaching/practice sessions about this lecture
  status: "planned" | "watching" | "watched";   // a label the learner sets by hand
  createdAt: string; updatedAt: string;
}

interface TranscriptRef {
  id: string;
  origin: "upload" | "ocw";
  sourceUrl?: string; licence?: string; retrievedAt: string;   // attribution
  format: "srt" | "vtt" | "text" | "pdf-text";
  file: string;               // relative path of the normalized transcript
}
// Transcript file (normalized): ordered cues
interface Cue { startSec?: number; endSec?: number; text: string }   // plain text and PDF have no times

// Notes: one Markdown document per lecture that only the learner edits, plus one
// separate Markdown document per import (ADR-0010).
```

Storage layout under `core-plugin-data/lecture-notes/`:

```
courses.json                  # Course[] + Lecture[] index (versioned, atomic write)
lectures/<lectureId>/notes.md
lectures/<lectureId>/imported/<importId>.md            # each import, converted; never merged into notes.md
lectures/<lectureId>/transcript.json                   # Cue[]
local/<lectureId>/…                                    # original imported files, not backed up (ADR-0013)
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

## Decision outcome (Roland, 2026-12-29)

- **Option 1**, Course → Lecture, with ordered lectures. `courseId` is optional, so a
  one-off lecture needs no course. A lecture belongs to **at most one** course.
- **Names in the UI:** "Course" and "Lecture".
- **One notes document per lecture**, however many days it takes to watch.
- **Imports stay separate** documents beside it, so an import never changes what the
  learner wrote. The comparison reads all of them.
- A lecture holds only a **link** to its video, and an optional **description** written by
  the learner for lectures without a transcript ([0012](0012-notes-transcript-gap-analysis.md)).
- No resume point, because the app does not play the video.
- A lecture has at most **one transcript**, and a planned / watching / watched label that the
  learner sets by hand.
- A session started with "Teach me what I missed" is linked to the lecture (`sessionIds`)
  and shows up on its page.

## Consequences

- The plugin owns a small versioned JSON index and per-lecture folders.
- Graph integration is an explicit step (see [0012](0012-notes-transcript-gap-analysis.md)),
  not automatic.
