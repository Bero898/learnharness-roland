# 0001. Record architecture decisions

- Status: Proposed (format chosen by Roland on 2026-12-21: MADR 4, trimmed)
- Date: 2026-12-21
- Deciders: Roland
- Related: [ADR index](README.md), [`AGENTS.md`](../../AGENTS.md)

## Context and problem statement

LearnHarness is gaining two features with many interlocking choices
(homework and lecture notes). [`AGENTS.md`](../../AGENTS.md) gives all design
authority to the human and forbids guessing, so the agent's job is to
investigate, lay out options, and wait for a decision. Until now, decisions
lived inside prose docs (for example [`flashcards-vision.md`](../flashcards-vision.md)
records "Native-first implementation authorized by the human" in its status
line) and in [`docs/archive/`](../archive/README.md). That makes it hard to see
which choices are still open, who made them, and what alternatives were
rejected.

We need a lightweight, reviewable record of each decision that works in pull
requests.

## Decision drivers

- Make open questions visible, so the human can decide in small batches.
- Keep the options and trade-offs, not just the winner.
- Plain Markdown in the repo, reviewable in a PR, no tooling required.
- Fit the existing docs (`docs/*.md`, relative links, file citations).

## Considered options

1. MADR 4, trimmed (context, drivers, options, pros and cons, recommendation or outcome, consequences, open questions)
2. Nygard's original format (title, status, context, decision, consequences)
3. No ADRs; keep decisions in vision and plan docs

## Pros and cons of the options

### 1. MADR 4, trimmed

- Good, because "Considered options" and "Pros and cons" are first-class
  sections, which is exactly what a Proposed ADR awaiting a human decision needs.
- Good, because it is a published, widely used template ([adr.github.io/madr](https://adr.github.io/madr/)).
- Bad, because it is longer than Nygard; trimming (dropping optional sections
  such as "Confirmation") keeps it manageable.

### 2. Nygard

- Good, because it is very short and well known.
- Bad, because options and their trade-offs end up as free text inside
  "Context", which is easy to skip.

### 3. No ADRs

- Good, because there is nothing new to maintain.
- Bad, because open decisions stay buried in long prose, and history is lost
  when a vision doc is rewritten (as happened with the flashcards draft, see
  [`flashcards-implementation-plan.md`](../flashcards-implementation-plan.md)).

## Decision outcome

Format: **MADR 4, trimmed** (chosen by Roland, 2026-12-21).

Proposed alongside it, pending confirmation:

- Location `docs/adr/`, with [`README.md`](README.md) as the index.
- Four-digit numbering, never reused.
- Statuses: Proposed, Accepted, Rejected, Deprecated, Superseded.
- Accepted ADRs are immutable apart from their status line; changes need a
  superseding ADR.
- While Proposed, an ADR has "Recommendation" and "Open questions" sections;
  on acceptance these become "Decision outcome".

## Consequences

- Each feature decision gets its own small file and PR diff.
- Vision and plan docs link to ADRs instead of restating decisions.
- Someone must keep the index in sync; the "How to add an ADR" steps in the
  README make that part of the workflow.

## Open questions

1. Are the location, numbering and status set above acceptable, or should
   ADRs also be used retroactively for existing decisions (for example in
   `docs/archive/`)? Recommendation: no back-filling; start from here.

Resolved: the features, and these ADRs, are written **upstream-ready** (Roland,
2026-12-21), so they avoid fork-specific assumptions apart from the clearly
labelled Docker sandbox constraints.
