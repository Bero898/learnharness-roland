# Architecture decision records

This folder records significant design decisions for LearnHarness features as
**architecture decision records (ADRs)**. Each ADR captures one decision: the
context that forced it, the options that were considered, what was chosen and
why, and the consequences.

ADRs complement the [teaching theory](../teaching-methodology.md), the
[architecture reference](../architecture.md) and the feature vision/plan docs
(for example [homework](../homework-vision.md) and
[lecture notes](../lecture-notes-vision.md)). The vision docs say *what* and
*why*; the ADRs record each individual *choice* and its trade-offs.

**Design authority belongs to the human** (see [`AGENTS.md`](../../AGENTS.md),
"No guessing"). An agent may write an ADR, investigate and recommend, but only
the human moves an ADR from **Proposed** to **Accepted** or **Rejected**.

## Format

ADRs use a trimmed [MADR 4](https://adr.github.io/madr/) template (decided in
[ADR-0001](0001-record-architecture-decisions.md)):

```markdown
# NNNN. Short title in the imperative or as a question

- Status: Proposed | Accepted | Rejected | Deprecated | Superseded by [NNNN](NNNN-…md)
- Date: YYYY-MM-DD (last status change)
- Deciders: Roland (and anyone else who decided)
- Related: links to other ADRs, docs and issues

## Context and problem statement
What forces the decision. Cite source files and docs with relative links.

## Decision drivers
The criteria the options are judged by.

## Considered options
1. Option A
2. Option B

## Pros and cons of the options
### Option A
- Good, because …
- Bad, because …

## Recommendation            ← while Proposed
The author's recommended option and why. Not a decision.

## Decision outcome          ← once Accepted
Chosen option: "…", because …

## Consequences
What becomes easier or harder. Follow-up work.

## Open questions            ← while Proposed
Numbered questions the decider must answer before acceptance.
```

Sections may be omitted when they would be empty. Keep each ADR focused on one
decision; split if an ADR grows a second, independent choice.

## Statuses

| Status | Meaning |
| --- | --- |
| **Proposed** | Written for review. Options and a recommendation exist; no decision yet. Nothing is built on it. |
| **Accepted** | The human chose an option. Implementation may follow the approved plan. |
| **Rejected** | Considered and declined. Kept for the record. |
| **Deprecated** | No longer relevant (the feature was removed), not replaced. |
| **Superseded** | Replaced by a newer ADR, which links back with "Supersedes NNNN". |

Accepted ADRs are not rewritten. To change a decision, write a new ADR that
supersedes the old one, and update only the old one's status line.

## How to add an ADR

1. Take the next free four-digit number. Numbers are never reused, even for
   rejected ADRs.
2. Copy the template above into `NNNN-kebab-case-title.md`.
3. Fill in context (with file citations), drivers, options with pros and cons,
   a recommendation and open questions. Status: **Proposed**.
4. Add a row to the index below and open a pull request.
5. When the human decides, replace "Recommendation" with "Decision outcome",
   resolve or remove the open questions, set the status and date, and update
   the index.

## Index

| # | Title | Feature | Status |
| --- | --- | --- | --- |
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Process | Proposed (format chosen) |
| [0002](0002-homework-placement.md) | Where homework lives | Homework | Accepted |
| [0003](0003-homework-data-model.md) | Homework data model | Homework | Proposed (mostly answered) |
| [0004](0004-homework-assignment-and-harness-free-mode.md) | When homework is assigned, and harness-free mode | Homework | Proposed (all answered) |
| [0005](0005-homework-grading.md) | Grading against a rubric | Homework | Proposed (mostly answered) |
| [0006](0006-homework-code-execution.md) | Running submitted code safely | Homework | Proposed (all answered) |
| [0007](0007-homework-document-deliverables.md) | Math and document deliverables | Homework | Proposed (all answered) |
| [0008](0008-homework-submission-storage.md) | Submission storage, size limits and backup | Homework | Proposed (mostly answered) |
| [0009](0009-lecture-notes-data-model.md) | Lecture notes data model | Lecture notes | Proposed (mostly answered) |
| [0010](0010-lecture-notes-ux.md) | Note-taking UX and imports | Lecture notes | Proposed (mostly answered) |
| [0011](0011-transcript-acquisition.md) | Transcript acquisition | Lecture notes | Proposed (mostly answered) |
| [0012](0012-notes-transcript-gap-analysis.md) | Comparing notes with the transcript | Lecture notes | Proposed (mostly answered) |
| [0013](0013-lecture-notes-privacy-and-backup.md) | Privacy and backup for notes and transcripts | Lecture notes | Proposed |
