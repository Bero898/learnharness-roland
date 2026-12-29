# 0003. Homework data model

- Status: Proposed (shape revised with Roland's answers, 2026-12-21; one question open)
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
  kind: "homework" | "finalProject";            // ADR-0004
  difficulty: "easy" | "medium" | "hard";       // sets the size; ADR-0004
  estimatedMinutes?: number;                    // the agent's estimate, shown in the proposal
  createdBy: "agent" | "learner";
  origin: { sessionId: string; agent?: "teacher" | "practice" };
  coveredNodes: string[];           // plan node slugs finished since the last homework in that session (ADR-0004)
  targets: string[];                // graph proposition ids it exercises (may be empty)
  deliverables: Deliverable[];
  rubric: Rubric;                   // ADR-0005, committed at acceptance
  protected?: {                     // ADR-0005: written at the first grading, then frozen
    ref: string;                    // key of the protected record (reference solution, hidden tests)
    createdAt: string;
    shownAt?: string;               // set when the learner presses "Show solution and tests"
  };
  policy: {
    rubricVisibility: "immediately" | "afterFirstSubmission" | { afterSubmissions: number } | "withSolution";
    resubmissions: number | "unlimited";
    hideTests: boolean;
    due?: string;                   // optional, added by the learner
  };
  status: "proposed" | "accepted" | "submitted" | "graded" | "closed" | "declined";
  recordedGradeSubmissionId?: string;           // always attempt 1 (ADR-0005)
  createdAt: string; updatedAt: string;
}

interface Deliverable {
  id: string;                       // "solver", "report"
  kind: "code" | "math" | "document" | "data" | "other";
  description: string;
  accept: string[];                 // file patterns: ["*.py"], ["report.typ", "report.pdf"]
  language?: string;                // "python", "c", "typst"
  required: boolean;
  maxBytes?: number;                // ADR-0008
}

interface Submission {
  id: string; assignmentId: string; attempt: number;
  files: { deliverableId: string; path: string; bytes: number; sha256: string }[];
  note?: string;                    // learner's covering note
  selfReportedHelp?: string;        // optional; ADR-0004 open question 6
  submittedAt: string;
}

interface Grade {
  submissionId: string;
  criteria: { criterionId: string; score: number; max: number; evidence: string; feedback: string }[];
  gates: { gateId: string; passed: boolean; evidence: string }[];
  total: number; max: 100;          // points out of 100 (ADR-0005)
  tests?: TestRunResult[];          // ADR-0006
  summary: string;                  // overall feedback (Markdown)
  revisions: {                      // grade discussions that changed a score (ADR-0005)
    criterionId: string; from: number; to: number; reason: string; at: string;
  }[];
  gradedBy: { model: string; promptVersion: string };
  gradedAt: string;
}
```

Layout under `core-plugin-data/homework/`:

```
assignments.json                       # index for the Homework page, versioned, atomic write
assignments/<id>/assignment.json
credentials.json                       # protected solutions and hidden tests, stopgap location (ADR-0005)
assignments/<id>/submissions/<n>/files/…      # ADR-0008 decides backup/caps
assignments/<id>/submissions/<n>/grade.json
assignments/<id>/submissions/<n>/derived/…    # converted text/images for grading (cache)
```

## Decision drivers

- Traceable to the lesson that motivated it (session, graph targets).
- Re-submissions keep history; grades are reproducible (store model and prompt version).
- The rubric is committed when the assignment is accepted, and hidden tests and the reference solution at the first grading, so grading can't move the goalposts.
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

## Decision outcome (so far)

Option 1 (recommended; it follows from [ADR-0002](0002-homework-placement.md)).
Roland's answers on 2026-12-21 shaped the record above:

- **Name in the UI: "Homework".** One **Homework page** (`registerView`) lists every
  assignment with status and the grade of **every attempt**, the first marked as the
  recorded one; several can be open at once.
- **Due dates:** none by default; the learner can add one.
- **Reference solution:** yes, when it helps grading; written at the first grading and
  protected ([ADR-0005](0005-homework-grading.md)).
- **Grades as learner evidence:** yes. The teacher and prober can read grades and
  feedback through a read-only plugin tool (name proposed: `homework_history`) in later sessions.
  Grades are still not written into the knowledge graph.
- **Links:** an assignment links to its session and the plan nodes it covers
  (`origin.sessionId`, `coveredNodes`), and to graph propositions (`targets`).

The discussion about an assignment runs in a **plugin-managed agent conversation**
(`ctx.agents`, [`docs/plugin-authoring.md`](../plugin-authoring.md#managed-conversational-agents)),
so it persists with the assignment (questions about the brief, grade discussions).

## Open questions

1. ~~Course link?~~ Moved to the lecture-notes batch: should an assignment also link to a **course** from the lecture-notes plugin? Cross-plugin links need a shared id convention.
2. ~~Reference solution~~ (answered: yes, written at the first grading, protected).
3. ~~Due dates~~ (answered: optional, added by the learner).
4. ~~Naming~~ (answered: "Homework").
5. ~~Grades visible later~~ (answered: yes, read-only plugin tool).
