# 0006. Running submitted code safely

- Status: Proposed (direction, languages, network, limits and TeX compilation chosen by Roland, 2026-12-29; two questions open)
- Date: 2026-12-21
- Deciders: Roland
- Related: [0005 grading](0005-homework-grading.md), [0007 documents](0007-homework-document-deliverables.md), [0008 storage](0008-homework-submission-storage.md)

## Context and problem statement

Homework code (Python, C, Rust, Java, R, and more) and agent-written tests must
run to be graded. Where, and with what limits?

Today:

- `coding-questions` runs teacher tests and learner code **in the app process's
  environment**: "Local code execution is not sandboxed … they can access files,
  network, and installed programs. A temporary working directory, timeout, and output
  limits are operational safeguards, not security isolation"
  ([`plugins/coding-questions/README.md`](../../plugins/coding-questions/README.md),
  [`src/runner.ts`](../../plugins/coding-questions/src/runner.ts)). Its safeguards:
  fresh directory per attempt, no implicit shell, 30 s deadline, 64 KiB per stream,
  process-group kill, directory removed afterwards.
- The plugin API is "not a filesystem/network sandbox or resource-isolation guarantee"
  ([`docs/plugin-architecture.md`](../plugin-architecture.md#boundaries-and-ownership)).
- Roland's Docker sandbox protects **his computer** from the app: unprivileged user, all
  capabilities dropped, nothing mounted. It does **not** protect the app's own learning
  data (`/work/data`) or the API-key volume from code running inside the app container.
  Code from a submission (or tests written by an agent that read a web page) could read
  or exfiltrate them.
- The app container cannot start containers itself; giving it the Docker socket would
  be equivalent to root on the host, so that is excluded.

Chosen direction: a **separate, locked-down runner container**. This ADR proposes its shape.

## Decision drivers

- Code never sees learning data, API keys or the GitHub token.
- No network by default (no exfiltration, no package downloads during grading).
- Bounded CPU, memory, processes, disk, time and output.
- Toolchains baked into an image (anything installed by hand is lost on rebuild).
- Upstream-ready: the app works without the runner (feature degrades clearly) and does not assume Docker.

## Proposed design

```
app container ──HTTP (internal network only)──> runner container
  homework plugin                                 small job server (no shell)
  POST /jobs {files, command, limits}             per job: fresh tmp dir, uid "runner",
  ← {exitCode, stdout, stderr, files?, timing}    ulimits, timeout, process-group kill
```

Runner container (proposed compose settings, to be added in a separate sandbox change):

- `networks: [runner]` where `runner` is `internal: true` (reachable from the app, no internet).
- `read_only: true` root, `tmpfs: /tmp` (size-capped, for job directories), no volumes.
- `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`, non-root user.
- `pids_limit`, `mem_limit`, `cpus` (for example 256 pids, 1 GiB, 1 CPU).
- Optional `runtime: runsc` ([gVisor](https://gvisor.dev/)) where the host supports it, for a second kernel boundary.

Per job: up to 60 s wall time (configurable per assignment, capped), 64 KiB per output
stream (as coding-questions), output files only from declared paths, job directory
wiped afterwards. Each request carries a shared secret, so only the app can submit jobs.

App side: the homework plugin's settings take a **runner URL**. Without one, code
deliverables are graded by reading only (no execution), and the UI says so.

## Considered options

1. **Single runner sidecar with all toolchains** (above).
2. **One sidecar per language family** (python, jvm, rust, r, tex) with smaller images.
3. **Fresh container per job** via a Docker-socket proxy.
4. **In-process**, like coding-questions (rejected by the direction decision; kept for comparison).
5. **In-app OS sandbox** (bubblewrap, nsjail) inside the app container (rejected likewise; with all capabilities dropped and Docker's default seccomp profile, unprivileged user namespaces are usually unavailable).

## Pros and cons of the options

### 1. Single sidecar

- Good, because it is one service, one image and simple to operate.
- Bad, because the image is large (a JDK, Rust, R and a TeX distribution together can reach several GB).
- Bad, because jobs share one container; isolation between jobs relies on fresh directories, a per-job uid and cleanup.

### 2. Per-language sidecars

- Good, because images stay smaller, and only the languages you use are needed.
- Bad, because there are more services to manage.

### 3. Fresh container per job

- Good, because it gives the strongest isolation between jobs.
- Bad, because it requires Docker API access from somewhere, which is high risk even through a proxy, and it is slow to start.

## Decision outcome (so far)

Direction: a **separate, locked-down runner container** (Roland, 2026-12-21).
Recommended shape: option 1, a single sidecar, built from **one Dockerfile layer per
toolchain** so it can split into option 2 later. Roland's answers on 2026-12-21:

- **Languages in v1: Python and C** (C's compiler is already in `node:bookworm`'s
  toolchain). Rust (about 1 GB), Java (about 300 MB) and R (about 200 MB plus
  packages) are **separate image layers the learner turns on** when needed (the switch, for example a
  build argument, is decided in the separate sandbox change).
- **No network** for submitted code or tests. Libraries are preinstalled in the image.
- **Limits:** 60 s wall time, 1 GiB memory, 1 CPU per job by default, **editable in the
  homework settings** (capped by the container's own limits).
- **Grading model** and the rest of grading are in [ADR-0005](0005-homework-grading.md).

## Open questions

1. ~~Languages in v1~~ (answered: Python and C; others as opt-in layers).
2. ~~Network~~ (answered: none).
3. ~~Default limits~~ (answered: 60 s, 1 GiB, 1 CPU, editable).
4. ~~Typst and LaTeX in the runner~~ (answered 2026-12-29: yes, with shell-escape off, [0007](0007-homework-document-deliverables.md)).
5. Should coding-questions eventually use the same runner (a separate, upstream-facing proposal)? Recommended: not in v1.
6. Is gVisor wanted if your Docker setup supports it? Recommended: not in v1.
