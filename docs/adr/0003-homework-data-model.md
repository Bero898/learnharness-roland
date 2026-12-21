# 0003. Homework data model

- Status: Proposed
- Date: 2026-12-21
- Deciders: Roland
- Related: [0002 placement](0002-homework-placement.md) (accepted: new `homework` core plugin), [0004 assignment](0004-homework-assignment-and-harness-free-mode.md), [0005 grading](0005-homework-grading.md), [0008 storage](0008-homework-submission-storage.md), [homework vision](../homework-vision.md)

## Context and problem statement

What are the records for an assignment, its deliverables and rubric, a submission,
a grade and feedback? How do they link to sessions, "courses" and the knowledge graph?

Constraints from the host:

- Plugin records live under `ctx.dataDirectory` (`core-plugin-data/homework/`);
  plugins read learning records through read-only `ctx.learning`
  (`listSessions`, `getSession`, `graph()`, `readGraphFile`) and never write core files
  ([`docs/plugin-authoring.md`](../plugin-authoring.md#backend-and-data)).
- Practice problems carry `target?: string[]` graph ids and a committed `modelSolution`
  ([`docs/plugin-problem-contract.md`](../plugin-problem-contract.md#shared-lifecycle));
  homework can mirror this for traceability.
- The graph stores propositions, not learner mastery ("Practice outcomes are session
  evidence, not graph mastery", [`docs/architecture.md`](../architecture.md#teaching-and-practice)).
  Homework grades are learner evidence too, so they should not be written into the graph.
- There is no course entity in core. Lecture notes ([ADR-0009](0009-lecture-notes-data-model.md))
  proposes one inside its own plugin.

## Proposed shape (for discussion)

```ts
interface Assignment {
  id: string;
  title: string;
  brief: string;                    // Markdown: the task, context, constraints
  createdBy: "agent" | "learner";
  origin: { sessionId?: string; agent?: "teacher" | "practice" };  // where it was proposed
  targets: string[];                // graph proposition ids it exercises (may be empty)
  deliverables: Deliverable[];
  rubric: Rubric;                   // ADR-0005
  referenceSolution?: string;       // committed, hidden until graded (like modelSolution)
  hiddenTests?: TestSuite[];        // optional, ADR-0005/0006
  policy: { resubmissions: number | "unlimited"; due?: string };  // ADR-0004/0005
  status: "proposed" | "accepted" | "submitted" | "graded" | "closed" | "declined";
  createdAt: string; updatedAt: string;
}

interface Deliverable {
  id: string;                       // "solver", "report"
  kind: "code" | "math" | "document" | "data" | "other";
  description: string;
  accept: string[];                 // file patterns: ["*.py"], ["report.typ", "report.pdf"]
  language?: string;                // "python", "rust", "typst"
  required: boolean;
  maxBytes?: number;                // ADR-0008
}

interface Submission {
  id: string; assignmentId: string; attempt: number;
  files: { deliverableId: string; path: string; bytes: number; sha256: string }[];
  note?: string;                    // learner's covering note
  selfReportedHelp?: string;        // optional; ADR-0004 chose the honour system (no hint log)
  submittedAt: string;
}

interface Grade {
  submissionId: string;
  criteria: { criterionId: string; score: number; max: number; evidence: string; feedback: string }[];
  total: number; max: number;
  tests?: TestRunResult[];          // ADR-0006
  summary: string;                  // overall feedback (Markdown)
  gradedBy: { model: string; promptVersion: string };
  gradedAt: string;
}
```

Layout under `core-plugin-data/homework/`:

```
assignments.json                       # index, versioned, atomic write
assignments/<id>/assignment.json
assignments/<id>/submissions/<n>/files/…      # ADR-0008 decides backup/caps
assignments/<id>/submissions/<n>/grade.json
assignments/<id>/submissions/<n>/derived/…    # converted text/images for grading (cache)
```

## Decision drivers

- Traceable to the lesson that motivated it (session, graph targets).
- Re-submissions keep history; grades are reproducible (store model and prompt version).
- Rubric and reference solution are committed when the assignment is accepted, so grading can't move the goalposts.
- Small JSON plus files on disk; no database.

## Considered options

1. **Plugin-owned JSON records** as above, linked to sessions and graph ids by reference.
2. **Homework as a practice session** (`kind: "practice"`), with the assignment as a plugin problem and submissions inside the chat record.
3. **Homework as its own session kind** in core.

## Pros and cons of the options

### 1. Plugin-owned records

- Good, because files stay out of `chats/*.json`, history and grading are plugin-owned, and no host change is needed for the records.
- Bad, because the assignment's discussion (questions about the brief, feedback dialogue) needs a home: a managed agent conversation (`ctx.agents`) inside the plugin, or a linked practice session.

### 2. Practice problem

- Good, because it reuses the practice lifecycle, `conclude` and the native conclusion card.
- Bad, because practice allows one active problem at a time, so a week-long homework would block practice, and submissions are JSON strings in the chat record (backup bloat).

### 3. Core session kind

- Rejected by [ADR-0002](0002-homework-placement.md) (homework is a plugin).

## Recommendation

Option 1. The discussion about an assignment runs in a **plugin-managed agent
conversation** (`ctx.agents`, [`docs/plugin-authoring.md`](../plugin-authoring.md#managed-conversational-agents)),
so it persists with the assignment (clarifying the brief; under the honour system it does not police help).

## Open questions

1. Should an assignment link to a **course** (from the lecture-notes plugin), or only to sessions and graph propositions? Cross-plugin links would need a shared id convention.
2. Is a **reference solution** wanted (written by the agent when the assignment is created, revealed after grading), or does the rubric alone suffice?
3. Due dates: wanted, or open-ended?
4. Naming in the UI: "Homework", "Assignment", "Project"?
5. Should grades be visible to the teacher and prober in later sessions (as learner evidence through a plugin tool), or kept separate?
