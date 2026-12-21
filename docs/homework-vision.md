# Homework: product vision

**Status:** Planning only. No implementation is authorized. Decisions are recorded as
ADRs in [`docs/adr/`](adr/README.md); most are **Proposed** and wait for the human's
decision. Decided so far: a new `homework` **core plugin**, designed upstream-ready
([ADR-0002](adr/0002-homework-placement.md)), and code running in a **separate runner
container** ([ADR-0006](adr/0006-homework-code-execution.md)), and the agent **proposes**
homework that the learner accepts or requests ([ADR-0004](adr/0004-homework-assignment-and-harness-free-mode.md)).

## Why this belongs in LearnHarness

LearnHarness maximizes real, usable understanding per unit of mental effort. Teaching
installs understanding one reasoning step at a time; practice makes it come to mind
when needed ([teaching theory](teaching-methodology.md), [`README.md`](../README.md)).
Both are scaffolded: the system plans, orders, checks and repairs, and the learner never
handles logistics (§7a).

That scaffolding is the point, and it is also a limit. Real work starts from a blank
page: choosing an approach, structuring a project, picking tools, debugging without a
check after every step, and writing it up. That is a skill of its own, and it is only
trained by doing it without the harness.

Homework is that deliberate exception: **bigger, harness-free assignments** with stated
deliverables and a rubric, graded by the agent afterwards. The learner's effort still
goes into the material. Here the material includes the structure of the work itself.

Homework does not replace teaching or practice. It comes after them, when the targets
are already held, and it tests whether the learner can use them unaided at a larger scale.

## The central model: assignment, deliverables, rubric

> Assignment → Deliverables (files) + Rubric (criteria) → Submission(s) → Grade + feedback

- An **assignment** has a Markdown brief, the graph propositions it exercises
  (`targets`), its deliverables and its rubric. These are committed when the learner
  accepts it, so grading can't move the goalposts. The pattern is borrowed from
  practice's committed `modelSolution` ([problem contract](plugin-problem-contract.md)).
- A **deliverable** is a named file or set of files of a given kind: code (Python, C,
  Rust, Java, R and others), math (Typst or LaTeX), or documents (Markdown, DOCX, PPTX,
  XLSX, PDF).
- A **rubric** is a set of criteria with weights and level descriptors, plus gates such as
  "compiles" or "tests pass" ([ADR-0005](adr/0005-homework-grading.md)).
- A **submission** is one attempt: files plus an optional covering note and an optional
  self-report of help used.
- A **grade** scores each criterion with quoted evidence, includes automated check
  results, and gives feedback on what to improve.

Data shapes are in [ADR-0003](adr/0003-homework-data-model.md).

## Where homework sits in the flow

Measure → Plan → Teach → Practice → **Homework**.

Decided ([ADR-0004](adr/0004-homework-assignment-and-harness-free-mode.md)): the
practice agent (and possibly the teacher at the end of a plan) can **propose** homework
when the targets look solid. Nothing is assigned until the learner accepts. The learner
can also **request** homework from a session or a graph selection.

## Harness-free, on the honour system

Decided ([ADR-0004](adr/0004-homework-assignment-and-harness-free-mode.md)): nothing is
locked. The assignment asks the learner to work without help, and normal sessions still
help if asked. This trusts the learner. Experience from zero is the learner's own goal,
not something the system must police. An optional self-report on the submission can tell
the grader what help was used.

## Grading

Automated checks run first: compiling Typst or LaTeX, building and running code, and
tests (visible and possibly hidden), in the runner container ([ADR-0006](adr/0006-homework-code-execution.md)).
Then the agent grades each criterion against the rubric, citing evidence from the
submission and the check results. Documents are graded mainly from converted text, with
page images only where layout matters ([ADR-0007](adr/0007-homework-document-deliverables.md)).
Grades record the model and prompt version so they can be reproduced.

## Keep knowledge and learner evidence separate

Like practice outcomes, grades are **learner evidence**, not graph knowledge. They live
in the plugin's own records and are never written into the knowledge graph. Whether the
teacher and prober may read them later is an open question in ADR-0003.

## Storage and backup

Submissions are stored as files in the plugin's data directory, not inside chat records.
Sources and grades are backed up. Large or derived files (build outputs, rendered pages,
converted text) live under `cache/` and are excluded from backup, so no file ever
approaches GitHub's 100 MB limit ([ADR-0008](adr/0008-homework-submission-storage.md)).

## What this first version should make possible

- Accept a proposed assignment, or request one, and read its brief, deliverables and rubric.
- Work outside the harness, then upload the deliverables.
- See automated check results, then a per-criterion grade with evidence and feedback.
- Re-submit within the policy, and see the history of attempts.

## Out of scope for v1

- Group work, peer review, deadlines with reminders (open question), plagiarism detection.
- Package installation during grading (no network in the runner).
- Writing grades into the knowledge graph.

## Implementation notes

See the [implementation plan](homework-implementation-plan.md) for phases, reuse,
risks and testing.
