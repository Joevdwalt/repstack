# Repstack

Repstack is a workout log for tracking sets, reviewing workout history, and reusing workout templates. It supports workout sync through Cloudflare Pages and D1.

## Documentation index

Project documentation lives in `docs/`.

| Location | Documents |
| --- | --- |
| `docs/adr/` | [ADR0001 Feature-based source layout](docs/adr/ADR0001-feature-based-source-layout.md) groups browser implementation and tests by feature. |
| `docs/adr/` | [ADR0002 Adopt TypeScript](docs/adr/ADR0002-adopt-typescript.md) establishes TypeScript for the browser app and workout sync API. |
| `docs/rdr/` | [RDR0001 Repository Document Guidance](docs/rdr/RDR0001-repository-document-guidance.md) covers document structure, file naming, numbering, and index maintenance. |
| `docs/rdr/` | [RDR0002 Task Script Layout](docs/rdr/RDR0002-task-script-layout.md) defines where Task scripts and included Taskfiles live. |

When adding a document under `docs/`, link to it here by title and include a short description. Update the index when a document moves or is removed.

Run `task docs:lint` from the repository root to check the index against the files in `docs/`.

## Local development

Install Node.js 22.13 or newer and Task. Run these commands from the repository root.

```sh
npm ci
task build
task test
task dev
```

`task build` checks the Pages Function and regenerates the static site in `dist/`.
`task test` type-checks and runs the colocated tests.
`task dev` builds the site, applies migrations to local D1, and serves Repstack at
`http://127.0.0.1:8788`. To use a separate local database, set `SETBOOK_DEV_STATE`
to a different persistence directory.
