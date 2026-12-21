# 0004. When homework is assigned, and harness-free mode

- Status: Proposed (A1 and B3 chosen by Roland, 2026-12-21; detail questions open)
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
- Grading must reflect how much help was used.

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

## Recommendation

Trigger **A1** was chosen by Roland on 2026-12-21: the agent proposes, the learner accepts, and the learner can also request. For enforcement, Roland chose **B3, the honour system**, on 2026-12-21: there is no enforcement. The assignment states "work without help", and normal sessions can still help if asked. B1 had been recommended.

Consequences: no hint log or hint deductions in v1. The `hintLog` field and `policy.hints` in [ADR-0003](0003-homework-data-model.md) are dropped unless revisited. The learner's covering note can optionally say what help was used.

## Open questions

1. Which stages may propose homework: practice only, or the teacher at the end of a plan too?
2. Minimum readiness signal before proposing (for example N concluded practice problems on the targets)?
3. Should there be at most one open assignment at a time?
4. During an open assignment, may teaching and practice sessions on the **same** targets continue?
5. ~~Hint deduction~~ (moot under the honour system).
6. Should the submission form ask "Did you use help? What kind?" as an optional self-report shown to the grader?
