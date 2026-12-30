# Lecture notes: product vision

**Status:** Approved (2026-12-29). Phases 1 and 2 of the [plan](lecture-notes-implementation-plan.md) are built. The decisions are recorded in
[ADRs 0009 to 0013](adr/README.md), all accepted by Roland. Lecture notes are a new
`lecture-notes` **core plugin**, designed upstream-ready, not an extension of `session-notes`.

## Why this belongs in LearnHarness

Learners supplement LearnHarness with video lectures, such as MIT OpenCourseWare and
Stanford courses on YouTube. A lecture covers a lot of ground quickly; notes capture
what the learner noticed, in their own words. Comparing the two shows three useful things:

- what was **missed**: topics in the lecture, absent from the notes;
- what the learner **found most interesting**: what the notes dwell on;
- **what to do next**: questions and a short teaching session to cover the gaps.

This is the theory's "system owns the logistics" (§7a, [teaching theory](teaching-methodology.md))
applied to self-study from video. The learner watches and writes; the system works out what
fell through the cracks, and the teacher can pick it up with the normal one-step-at-a-time method.

## The central model: course, lecture, notes, transcript

> Course (optional) → Lecture (link) → My notes + imported notes (Markdown) + Transcript or description → Gap reports

Details in [ADR-0009](adr/0009-lecture-notes-data-model.md). A lecture can be watched
over several sittings and discussed in several teaching sessions; it links to those
sessions by id.

## Taking notes

Chosen by Roland ([ADR-0010](adr/0010-lecture-notes-ux.md)): the app keeps it simple and
stores only a **link** to the video, which plays elsewhere. The lecture page has a Markdown
editor derived from Session Notes ([`plugins/session-notes/`](../plugins/session-notes/README.md)),
with **one notes document per lecture**. Notes made elsewhere can be imported (Markdown, text
and PDF first). Each import stays a separate document, so it never changes what the learner wrote.

## Transcripts, without breaking anyone's terms

Chosen by Roland ([ADR-0011](adr/0011-transcript-acquisition.md)):

1. Upload a transcript (SRT, VTT, text, PDF), or paste one.
2. Find the lecture's own open course material: from a link, or by searching the web and
   asking the learner to confirm. Files download automatically only from MIT OCW, which
   publishes transcripts under CC BY-NC-SA 4.0. For other sites the learner gets the link.

When there is no transcript, the learner **describes the lecture's objectives and content**
instead, and the feedback is based on what such a lecture should cover (chosen by Roland).

YouTube captions are **not** fetched: the official API allows caption download only to
users who can edit the video, and scraping is forbidden by YouTube's Terms of Service.
Roland has decided to never fetch them.

## The gap analysis

On request, a background task outlines the transcript (once) and compares the outline
with the notes, producing missed topics, captured topics, emphasis,
possible errors in the notes, and follow-up questions
([ADR-0012](adr/0012-notes-transcript-gap-analysis.md)). Without a transcript the report
says so, and lists what was *probably* covered rather than what was said. The token estimate
is shown before it runs.
From the report, **"Teach me what I missed"** starts an ordinary teaching session whose
goal is the missed material. The learner can choose to send their notes to the knowledge graph
through the existing Graph → Extract files flow, and flashcards follow from the graph as usual.

## Keep knowledge, evidence and third-party content separate

- Notes are the learner's own words. When imported into the graph, they become an ordinary notes source.
- Transcripts are third-party content kept for personal study, with their attribution. They never go into the graph.
- Gap reports are learner evidence, stored with the lecture.

## Privacy and backup

Notes, converted imports, transcripts and reports are small text and are backed up. Original
imported files and the Parakeet model are excluded from backup ([ADR-0013](adr/0013-lecture-notes-privacy-and-backup.md)). The
gap analysis sends the notes, and the transcript or description, to the configured model provider.

## What this first version should make possible

- Create a course and lectures with video links.
- Take notes on the lecture page, or import them.
- Upload or paste a transcript, fetch it from OCW, or describe the lecture.
- Run a gap analysis and start a teaching session on what was missed.

## Out of scope for v1

- Any YouTube caption or audio download, and playing videos inside the app.
- Automatic analysis without a button press.
- Transcribing uploaded audio with Parakeet.
- Sharing notes or transcripts with anyone.

## Implementation notes

See the [implementation plan](lecture-notes-implementation-plan.md).
