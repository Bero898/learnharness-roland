# 0005. Grading against a rubric

- Status: Proposed (mostly answered by Roland, 2026-12-29; one question open)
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

1. Rubric **committed at acceptance**; hidden tests and the reference solution committed at the first grading (see the decision below), then frozen for later attempts.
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

## Decision outcome (Roland, 2026-12-21)

- **Rubric: A1**, analytic rubric with must-pass gates (for example "compiles").
- **Grade scale: points out of 100**, summed from the per-criterion points, plus
  pass/fail gates.
- **Who grades: B3.** Tests and checks run first, then the agent grades each
  criterion, as a `ctx.workers` task with a strict result schema.
- **Consistency:** C1 to C3 always. C4 (grade twice) is left out of v1.
- **Grading model:** the Strong slot by default, changeable in settings.

### Rubric visibility (Roland's choice; the recommendation had been "visible from the start")

The rubric is **hidden until after the first submission** by default. The learner
chooses when it appears, with a global default in settings and an override per
assignment, changeable until the rubric has been shown:

| Setting | Rubric shown |
| --- | --- |
| Immediately | with the brief |
| After the first submission (default) | with the first grade |
| After N submissions | with the Nth grade |
| With the solution | when the learner asks for the solution |

The rubric is still **committed at acceptance**, so grading cannot move the goalposts.

### Resubmissions

Default: **2 graded resubmissions**. Global default in settings and an override per
assignment: any number, or **unlimited**.

**The first attempt's grade is the recorded grade** (Roland, 2026-12-29). It replaces the
earlier "latest counts" answer and the best-or-latest choice. Roland's reason: grades are
not the point, and the first attempt shows what the learner came up with without help.
Later attempts happen after feedback, so they show improvement instead. Every attempt is
graded, and all grades are visible in the UI. The teacher and prober see them all too,
with the first marked as the recorded one.

### Hidden tests and the reference solution

- Hidden tests are **allowed**. Setting "Hide tests until I ask for them", **on**
  by default, with a per-assignment override. Off makes every test visible with the
  brief, so in that case the tests are written at acceptance.
- A **reference solution** is used when it helps grading.
- To keep them out of reach before the attempt is done, **neither the solution nor any
  hidden test exists before the first submission**. At the first grading a separate worker writes them from the
  brief and rubric only (it never sees the submission, so the tests are not fitted to
  it). They are then frozen for later attempts.
- They are shown only when the learner presses a button, **"Show solution and tests"**
  (Roland, 2026-12-29). It appears after the first grade. Nothing is revealed
  automatically, so the learner can keep making attempts without help for as long as they
  like. Proposed: attempts are still allowed after pressing it, and are marked as made
  with the solution known.
- Setting "Protect solutions and hidden tests", **on** by default: they are stored in
  a file the agents' file tools refuse to read and that is excluded from backup
  ([ADR-0008](0008-homework-submission-storage.md)). Off stores them as normal,
  backed-up plugin files.
- Limit, stated plainly: the agents' read-only file tools default to the whole home
  folder, and can read learning records and plugin data. They refuse only a fixed list of
  private locations, `.env` files and credential files
  ([`docs/architecture.md`](../architecture.md#file-access-and-external-services),
  [`src/agent/tools/fs-shared.ts`](../../src/agent/tools/fs-shared.ts)), and the
  learner has a shell in the container. "Protected" means **not reachable through the
  app or its agents**, not impossible with a shell. Roland accepted this. Raw captures
  under `debug/`, when enabled, can also contain grading traffic.
- A hidden **rubric** is hidden in the interface only. It is stored with the assignment.

### Discussing a grade

The learner can open a **grade discussion** as often as they like. It is mainly a
conversation about *why* each criterion got its score, in the assignment's managed
agent conversation ([ADR-0003](0003-homework-data-model.md)). If the grader agrees it
misjudged something, it can change the grade; the old score, the new score and the
reason are logged on the grade.

## Consequences

- Grades carry the model id and prompt version, the rubric is frozen at acceptance, and
  tests and the solution are frozen at the first grading: re-grading is reproducible.
- "Protected" storage needs the agents' sensitive-path guard to cover a homework file.
  Today it refuses only a file named `credentials.json` directly in the plugin's data
  folder ([`docs/plugin-authoring.md`](../plugin-authoring.md#backend-and-data)). The
  sandbox's default backup ignore list skips `*credentials.json*` too, so one such file
  meets both needs without a host change. See open question 2.
- Anything not backed up is lost with the data volume. Protected solutions and tests would
  then have to be written again, and could differ from the ones used for earlier attempts.
- Every grade discussion turn is a model call on the grading slot.

## Open questions

1. ~~Grade twice (C4)~~ (answered: left out of v1).
2. Protected storage: (a) propose upstream that the guard also refuse a plugin-declared "protected" folder, or (b) reuse the credentials naming convention as a stopgap. Recommended: (a), with (b) only until it lands.
3. ~~When hidden tests and the solution are shown~~ (answered: when the learner presses a button for it).
