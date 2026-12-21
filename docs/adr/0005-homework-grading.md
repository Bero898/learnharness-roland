# 0005. Grading against a rubric

- Status: Proposed
- Date: 2026-12-21
- Deciders: Roland
- Related: [0003 data model](0003-homework-data-model.md), [0006 code execution](0006-homework-code-execution.md), [0007 documents](0007-homework-document-deliverables.md), [homework vision](../homework-vision.md)

## Context and problem statement

Each assignment states deliverables and a rubric, and the agent grades the
submission against it. What does a rubric look like, who or what grades (agent,
automated tests, both), how do we keep grading consistent, and what is the
re-submission policy?

Precedents in the codebase:

- `coding-questions` runs agent-written tests and records `passed | failed | error`
  with stdout and stderr; it explicitly gives **no score**, and correctness is judged
  by the agent ([`plugins/coding-questions/README.md`](../../plugins/coding-questions/README.md#results-and-lifecycle)).
- Practice commits a `modelSolution` at pose time, and only `conclude` assesses
  ([`docs/plugin-problem-contract.md`](../plugin-problem-contract.md#shared-lifecycle)).
  Committing up front prevents moving goalposts.
- `ctx.workers` supports a strict `resultSchema` with validation and correction turns
  ([`docs/plugin-authoring.md`](../plugin-authoring.md#result-oriented-workers-and-background-tools)),
  which suits structured grading.

## Decision drivers

- Fair and explainable: every score has evidence from the submission.
- Consistent: the same submission graded twice gets (nearly) the same result.
- Cost: large submissions can be expensive to grade (Claude Code CLI or API key).
- Learning value: feedback should say what to improve, not just a number.

## Considered options

### A. Rubric format

1. **Analytic rubric**: criteria, each with weight, and level descriptors (for example 0 to 4 with a sentence per level), plus "must pass" gates (for example "compiles").
2. **Checklist**: yes/no items with points.
3. **Holistic**: a single overall grade with a description.

### B. Who grades

1. **Agent only**, reading the submission.
2. **Tests only** (code).
3. **Both**: automated checks (tests, compilation, linters) run first; their results are evidence the agent cites when scoring each criterion.

### C. Consistency

1. Rubric and any hidden tests **committed at acceptance**, hidden or visible as decided.
2. Grade **per criterion** in a structured result, with quoted evidence (file and line).
3. Fixed grading prompt version and model, stored with the grade; temperature as low as the provider allows.
4. Optional: grade twice and flag disagreements above a threshold for a third pass (costs double).

### D. Re-submission

1. Unlimited re-submissions; each graded; the best or the latest counts.
2. A fixed number (for example 2), with feedback between attempts.
3. One submission, then a "revision" assignment if needed.

## Pros and cons of the options

- A1 gives the best feedback and is standard in education; it is more to write, but the agent writes it.
- A2 is easy to check but poor for open-ended work such as a report.
- B3 combines objective checks with judgement; tests need the runner ([0006](0006-homework-code-execution.md)).
- C4 doubles cost; useful as an opt-in for big assignments only.
- D1 encourages iteration but can turn into test-driven guessing if tests are visible.

## Recommendation

- A1, analytic rubric with gates; the rubric is **shown to the learner** with the brief (as in real courses).
- B3, tests and checks first, then agent grading per criterion, as a `ctx.workers` task with a strict schema.
- C1 to C3 always; C4 off by default.
- D2, up to 2 graded re-submissions, with the latest counting. Hidden tests stay hidden until the final grade.
- Strong model slot for grading by default (judgement matters more than cost here, and it runs rarely).

## Open questions

1. Is the rubric visible before you start (recommended), or hidden until grading?
2. Grade scale: points out of 100, letter grades, or pass / merit / distinction?
3. Re-submission policy: how many, and does the best or the latest count?
4. Hidden tests: allowed, or should every test be visible with the brief?
5. Should you be able to dispute a grade (the agent re-reads with your argument)?
6. Model slot for grading: Strong (recommended) or Cheap?
