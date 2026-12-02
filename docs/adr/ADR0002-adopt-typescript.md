# ADR0002 Adopt TypeScript

| Date | Author | Status |
| --- | --- | --- |
| 2026-12-02 | Joe J van der Walt | Accepted |

## Context

Repstack’s browser app and Cloudflare Pages workout sync function are written in JavaScript. Workout data moves between browser storage, the sync API, and D1. TypeScript lets us define the shapes of that data and catch mismatches during development.

## Decision

Use TypeScript with strict type checking for Repstack’s browser code, Pages Functions, and application tests. Migrate the existing browser scripts and `/api/workouts` function to `.ts`.

Compile the browser code to JavaScript in `dist/` and let Wrangler build the Pages Functions. Run type checking as part of the build used for local development and deployment.

Keep the existing sync API, browser storage format, and D1 schema compatible. Validate external data at runtime where the app relies on its shape.

## Consequences

The migration adds a build step for the browser and a type-checking step for both runtimes. Changes to workout and sync data structures can be checked across the browser and API before deployment.

Verify the migration through the local Pages and D1 workflow. Open an existing workout saved in browser storage, log a set, and confirm the workout syncs and reloads through `/api/workouts`.
