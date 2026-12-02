# RDR0002 Task Script Layout

| Date | Author | Status |
| --- | --- | --- |
| 2026-12-02 | Joe J van der Walt | Accepted |

## Context

Repstack uses Task for server operations and documentation checks. A consistent layout makes each task and the scripts it runs easy to find.

## Decision

Keep `Taskfile.yml` at the repository root as the entry point for Task. Store scripts invoked by Task under `scripts/`, grouped in subdirectories by responsibility. Place included Taskfiles alongside the scripts they run.

## Consequences

Server scripts live in `scripts/server/`. The documentation linter and its included Taskfile live in `scripts/docs/`. Run `task docs:lint` to check the README documentation index on demand.
