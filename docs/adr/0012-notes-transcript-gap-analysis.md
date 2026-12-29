# 0012. Comparing notes with the transcript

- Status: Proposed (main questions answered by Roland, 2026-12-29; three details open)
- Date: 2026-12-21
- Deciders: Roland
- Related: [0009 data model](0009-lecture-notes-data-model.md), [0011 transcripts](0011-transcript-acquisition.md), [lecture notes vision](../lecture-notes-vision.md)

## Context and problem statement

With notes and a transcript for the same lecture, the agent should show:
what Roland **missed**, what he **noticed and found most interesting**, and
how to **cover the gaps**. How does the comparison run, what does it cost,
what does the output look like, and where do the results go?

Relevant machinery:

- **Plugin inference** ([`docs/plugin-authoring.md`](../plugin-authoring.md#inference-and-persistent-work)):
  `ctx.inference.complete` for one-off calls; `ctx.workers` for background tasks with a
  validated JSON `resultSchema`, sharing the global worker admission pool
  (`agent.workerRequestConcurrency`, default 8). Usage is logged in the plugin's
  `data/usage.jsonl`.
- **Model slots** Strong, Cheap and Vision ([`docs/architecture.md`](../architecture.md#host-and-providers)).
  Flashcards generation uses the Cheap slot with about 4,000-token chunks
  ([`flashcards-implementation-plan.md`](../flashcards-implementation-plan.md)).
- **Agent contributions**: `registerInstructions` and `registerTools` add tools to the
  prober, teacher and practice agents ([`docs/plugin-authoring.md`](../plugin-authoring.md#existing-agents-and-content-renderers)).
  This is how a teacher session could read a lecture's gap report.
- **Knowledge graph**: built only by extraction from teacher prose or imported notes
  (`POST /api/graph/import`, Graph → Extract files). Plugins have no graph-write API.
- **Flashcards** generate cards from graph propositions only.

Rough size: a 50 to 80 minute lecture is about 7,000 to 12,000 spoken words,
roughly 10,000 to 16,000 tokens. Notes are usually much shorter.

## Decision drivers

- Cost per lecture (Claude Code CLI or API key).
- Accuracy: avoid "you missed X" when X is in the notes under other words.
- Useful output: actionable, linked to video times.
- Fit with the teaching theory: the result should feed teaching (which owns logistics)
  rather than hand Roland a to-do list ([`teaching-methodology.md`](../teaching-methodology.md) §7a).

## Considered options

### Comparison method

1. **Single call**: whole transcript and notes in one Cheap-slot call, JSON result.
2. **Time-window chunks**: split the transcript into about 10-minute windows (or about 4,000 tokens); for each window, send the window plus the notes (or only the notes anchored to that window's timestamps); merge the results.
3. **Two-pass**: first extract a topic outline from the transcript (cached once per transcript), then compare the outline with the notes.

### Output

- `missed`: topics in the lecture, absent from the notes, with a short quote, and time ranges when the transcript has them.
- `captured`: topics in both, with a note excerpt.
- `emphasis`: what the notes dwell on, or mark as interesting, compared to lecture time spent.
- `errors`: statements in the notes that contradict the lecture.
- `followUps`: questions to ask or practise.

### Without a transcript (added by Roland, 2026-12-29)

When no transcript exists, the learner describes the lecture's objectives and content in
general terms. The agent works out what such a lecture should cover and gives feedback on the
notes against that, as it would for a normal lecture.

Every report therefore records its **basis**, and the UI shows it:

| Basis | "Missed" means |
| --- | --- |
| `transcript` | the lecture said it, and the notes don't have it (with a quote) |
| `description` | a lecture on this topic would be expected to cover it, and the notes don't have it (no quote, worded as "probably covered") |

With a `description` basis there are no time ranges, no measure of lecture time spent on a
topic, and `errors` are checked against general knowledge rather than against the lecture.

### Where results go

a. Stored with the lecture only (a report in the lecture view).
b. **Offered to a teaching session**: "Teach me what I missed" starts a session with the missed topics as the goal, via a teacher tool that reads the report.
c. **Graph**: the learner explicitly imports notes and/or transcript through the existing Graph → Extract files flow.
d. **Flashcards**: indirectly, once the material is in the graph.

## Pros and cons of the options

### 1. Single call

- Good, because it is simplest, has the best global view, and makes one cheap call per lecture.
- Bad, because a long lecture with long notes may exceed the Cheap model's comfortable context, and quality drops for detail.

### 2. Time-window chunks

- Good, because it is bounded per call and gives precise time ranges.
- Bad, because a topic split across windows can be reported twice, so it needs a merge step.
- Bad, because notes without timestamps must be sent whole with every window, which multiplies cost.

### 3. Two-pass outline

- Good, because the transcript outline is computed once and reused (re-analysis after editing notes is cheap).
- Good, because the outline doubles as a lecture table of contents in the view.
- Bad, because it is two steps, and the outline loses fine detail.

## Decision outcome (Roland, 2026-12-29)

- **Report sections, in this order:** what you missed, what you covered, what you focused on
  most, possible mistakes, follow-up questions (`missed`, `captured`, `emphasis`, `errors`,
  `followUps`).
- **"Most interesting to you"** is worked out from what the notes dwell on. A ⭐ in the notes
  also counts when the learner uses one, but nothing requires it.
- **Model:** the Cheap slot by default, changeable in settings. The estimated size is shown
  before each run.
- **Without a transcript**, the report works from the learner's description and says so
  (table above).

Still a recommendation:

- Method **3**, with outline chunks done as in 2 for long transcripts, as a `ctx.workers`
  task with a strict result schema. It runs only when the learner presses the button.
- Results: **a + b** in v1. For **c**, a one-click "Send notes to graph" that hands off to
  the existing Extract files flow. **d** follows from c.

## Consequences

- The comparison sends notes, and the transcript or description, to the configured provider.
- **b** needs a way for a plugin to start a teaching session with a prepared goal, which the
  documented plugin API does not have ([plan](../lecture-notes-implementation-plan.md)).

## Open questions

1. ~~Sections and order~~ (answered).
2. ~~Marking interesting parts~~ (answered: worked out from the notes, ⭐ optional).
3. Should the transcript go into the knowledge graph, or only your notes? Recommended: only notes, and only when the learner asks. A full transcript adds material the learner may not have learned.
4. Should a report suggest a teaching session by itself, or only when the learner presses "Teach me what I missed"? Recommended: only the button.
5. ~~Model~~ (answered: Cheap by default).
6. Should there be a size limit above which a run needs an extra confirmation? Recommended: yes, 50,000 input tokens, editable.
