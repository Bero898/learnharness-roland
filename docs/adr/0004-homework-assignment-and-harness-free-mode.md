# 0004. When homework is assigned, and harness-free mode

- Status: Proposed (trigger, enforcement and trigger details chosen by Roland; three questions open)
- Date: 2026-12-21
- Deciders: Roland
- Related: [0003 data model](0003-homework-data-model.md), [0005 grading](0005-homework-grading.md), [homework vision](../homework-vision.md)

## Context and problem statement

The point of homework is experience doing things **from zero, without the
harness's step-by-step support**. Which methodology stage does it belong to,
what triggers it, can Roland request it, and how is "harness-free" enforced?

The teaching flow today ([`docs/teaching-methodology.md`](../teaching-methodology.md),
[`docs/architecture.md`](../architecture.md#teaching-and-practice), [`README.md`](../../README.md)):

1. **Measure**: the prober (`probe`/`recall`, `probe_done`) brackets current understanding.
2. **Plan**: the teacher's `plan_init` draws the minimal tree.
3. **Teach**: one reasoning step at a time, each checked (`quiz`/`explain`).
4. **Practice**: separate practice sessions (`problem`, `conclude`) make knowledge usable by posing problems "that require the right knowledge to come to mind without being named first".

The theory says "the system owns the logistics" (§7a) and minimizes everything that
isn't direct contact with the material. Homework deliberately hands some
logistics back to the learner (planning the work, structuring a project, choosing
tools). The vision doc frames this as a separate skill being trained (independent
execution), not a contradiction: the effort still goes into the material, and
the structure is the material.

Mechanisms available to a plugin: `registerInstructions` and `registerTools` for the
prober, teacher and practice agents (for example a `propose_homework` tool), plus a
plugin-owned managed agent for the assignment's own conversation
([`docs/plugin-authoring.md`](../plugin-authoring.md#existing-agents-and-content-renderers)).

## Decision drivers

- Homework is a large time commitment; Roland must stay in control of his time.
- The agent knows when material is solid (practice evidence).
- Harness-free must be real, but nobody should be stuck for days on a misunderstood brief.
- Grading must reflect how much help was used (dropped: Roland chose the honour system, B3).

## Considered options

### A. Stage and trigger

1. **Agent proposes, learner accepts; learner can also request.** The practice agent (and optionally the teacher at the end of a plan) gets a `propose_homework` tool, used when the targets are solid. A proposal is a card with Accept / Decline / Later. A "Request homework" action exists on sessions and graph selections.
2. **Learner request only.**
3. **Agent assigns without asking.**

### B. Harness-free enforcement

1. **Clarify only; hints cost points.** The assignment's agent answers questions about the brief and rubric. A hint about the solution is available only on explicit request, is logged on the submission (`hintLog`), and the rubric may deduct for it. Other sessions are unaffected.
2. **Hard lock until submission.** The homework agent refuses all solution help, and other agents are told (through plugin instructions) not to help on the assignment's targets until it is submitted.
3. **Honour system.** No enforcement.

## Pros and cons of the options

### A1. Propose and accept

- Good, because it combines the agent's readiness judgement with the learner's control of time.
- Bad, because it needs a tuned prompt so proposals are rare and well timed.

### A2. Request only

- Good, because it is simplest and never intrusive.
- Bad, because it loses the agent's judgement of when the learner is ready.

### A3. Assign unasked

- Good, because it is closest to a real course.
- Bad, because it can assign hours of work at a bad time.

### B1. Clarify, hints logged

- Good, because it matches real courses (you can ask what the brief means) and keeps grading honest.
- Bad, because "clarification" versus "hint" is a judgement call for the agent; the log makes it reviewable.

### B2. Hard lock

- Good, because it is unambiguous.
- Bad, because other agents can't fully know what counts as "helping"; instructions are best effort. A misunderstood brief can block the learner.

### B3. Honour system

- Good, because there is nothing to build.
- Bad, because it gives no signal in grading, and the default harness is very helpful.

## Decision outcome (so far)

Trigger **A1**, chosen by Roland on 2026-12-21: the agent proposes, the learner
accepts, and the learner can also request homework at any time. Enforcement **B3,
the honour system**, chosen by Roland on 2026-12-21: there is no enforcement. The
assignment states "work without help", and normal sessions can still help if asked.
B1 had been recommended. Consequence: no hint log or hint deductions. The `hintLog`
field and `policy.hints` are gone from [ADR-0003](0003-homework-data-model.md).

### Trigger details (Roland, 2026-12-21)

The unit of progress is the **plan node**: each teaching session's plan is a
Mermaid DAG written by `plan_init`, and a node's status (current, visited,
upcoming) is derived from the node-tagged `quiz`/`explain` calls, not from grades
([`src/agent/tools/plan.ts`](../../src/agent/tools/plan.ts),
`derivePlanStatuses` in [`src/core/contracts/plan.ts`](../../src/core/contracts/plan.ts);
[`docs/teaching-methodology.md`](../teaching-methodology.md#7b-the-minimal-tree--the-smallest-dependency-graph-from-current-to-goal)).

A node becomes *visited* only when a check on a **different** node follows it, so the
last node taught stays *current* and never becomes visited. "Visited" alone would
therefore never count the last node, and a final project would never be offered.
Proposed rule (open question 8): a node is **finished** when it is visited, or when it is
current and the agent judges it done, which it states when calling `propose_homework`.

- **Who proposes.** Both the teacher and the practice agent get `propose_homework`.
  The learner can always request homework, and can say what size, difficulty or
  focus they want.
- **Counter.** Per **session** (Roland chose per session over per folder or global).
  It counts plan nodes finished since that session's last homework. Node slugs are
  permanent across `plan_init` rewrites, so the count survives a re-plan. Proposed:
  nodes dropped by a rewrite stop counting.
- **Threshold.** A plugin setting, "Propose homework after at least N finished plan
  nodes", default N = 3. Once N is reached the agent proposes at a natural
  break, so a group can hold fewer or more nodes when nodes are short or long.
  Roland's example for a C session: *variables, operations, conditionals* |
  *loops, binary operations, order of operations* | *pointers, structs*.
- **Coverage.** The homework recaps **every node finished since the last homework**
  in that session; the covered node ids are stored on the assignment.
- **Practice agent.** Uses the same per-session counter; no separate setting.
- **Final project.** When every node of a session's plan is finished, the agent
  offers a final project covering the whole plan. Setting "Offer a final project
  when a plan is finished", **on** by default; each offer can be declined.
- **Difficulty sets the size.** One difficulty choice (easy, medium, hard), with a
  default in settings and an override when requesting or accepting. The agent sizes
  the work from it and states a time estimate in each proposal.
- **No limit on open assignments.** Several can be open at once; the **Homework page**
  lists them all with status, attempts and grade
  ([`registerView`](../plugin-authoring.md), see [ADR-0003](0003-homework-data-model.md)).
- **Due dates.** None by default; the learner can add one to any assignment.

Implementation note: the plugin reads the session record through
`ctx.learning.getSession(id)` and derives statuses itself, because
`derivePlanStatuses` is not part of the published plugin API
([`docs/plugin-api/contracts-plan.md`](../plugin-api/contracts-plan.md) documents
`PlanTree` only). Exporting it is a small upstream proposal.

## Open questions

1. ~~Which stages may propose homework?~~ Teacher and practice agent; learner can request (answered).
2. ~~Minimum readiness signal?~~ At least N finished plan nodes per session, N in settings (answered).
3. ~~At most one open assignment?~~ No limit; a Homework page tracks them (answered).
4. During an open assignment, may teaching and practice sessions on the **same** plan nodes continue? Under the honour system the recommendation is yes.
5. ~~Hint deduction~~ (moot under the honour system).
6. Should the submission form ask "Did you use help? What kind?" as an optional self-report shown to the grader? Recommended: yes, optional, never deducted.
7. ~~Default threshold~~ (answered: N = 3).
8. When does the **last** node of a plan count as finished? Recommended: when the agent judges it done (see the rule above).
