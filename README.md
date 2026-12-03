# Repstack

Repstack is a workout log for tracking sets, reviewing workout history, and reusing workout templates. It supports workout sync through Cloudflare Pages and D1.

## Documentation index

Project documentation lives in `docs/`.

| Location | Documents |
| --- | --- |
| `docs/adr/` | [ADR0001 Feature-based source layout](docs/adr/ADR0001-feature-based-source-layout.md) groups browser implementation and tests by feature. |
| `docs/adr/` | [ADR0002 Adopt TypeScript](docs/adr/ADR0002-adopt-typescript.md) establishes TypeScript for the browser app and workout sync API. |
| `docs/adr/` | [ADR0003 Email and password accounts](docs/adr/ADR0003-email-password-accounts.md) covers account sessions, private workout sync, and existing workout imports. |
| `docs/adr/` | [ADR0004 TypeScript code quality and complexity](docs/adr/ADR0004-typescript-code-quality-and-complexity.md) proposes measurable quality thresholds, complexity reporting, and integration with the existing test and task workflows. |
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
task code:tslint
task dev
```

`task build` checks the Pages Function and regenerates the static site in `dist/`.
`task test` type-checks and runs the colocated tests.
`task code:tslint` lints all TypeScript source files and tests with ESLint.
`task dev` builds the site, applies migrations to local D1, and serves Repstack at
`http://127.0.0.1:8788`. To use a separate local database, set `SETBOOK_DEV_STATE`
to a different persistence directory.

## Accounts and deployment

Create an account with an email address and a password of at least 12 characters.
Sign in with the same account on another device to sync workouts. Sign out in
Settings. When creating an account, select the import option to copy workouts
previously saved on that device. Email verification and password reset are not
available yet.

For an existing Cloudflare deployment, run `task server:deploy`. This builds the
app, applies pending D1 migrations, and uploads the Pages Functions and assets.
The login endpoints require the production `DB` binding. Preview deployments
intentionally have no production database binding.

To test authentication locally against an isolated database, run:

```sh
SETBOOK_DEV_STATE=/tmp/repstack-auth-test task dev:db:migrate
SETBOOK_DEV_STATE=/tmp/repstack-auth-test SETBOOK_DEV_PORT=8799 task dev
# In another terminal:
node scripts/test/auth.mjs
```

These checks cover registration, login, session revocation, request origin checks,
rate limits, and account isolation. They create disposable local test accounts.

## Background

The animated terrain adapts [Animate UI's Topography Background](https://animate-ui.com/docs/backgrounds/topography)
to vanilla TypeScript, using WebGL with a Canvas 2D fallback. It animates without
pointer or click effects, respects reduced motion, and pauses while the tab is hidden. The upstream license is kept in
`src/background/animate-ui-LICENSE.txt` and distributed alongside the renderer.

## Exercise motion

Exercise panels follow [Animate UI's disclosure recipe](https://animate-ui.com/docs/primitives/radix-ui/collapsible)
with native Web Animations: a 350ms height transition, fade, and 2px blur. The
animation reverses smoothly on repeated toggles, keeps focus accessible, and
removes height movement under reduced motion. Expand all and Collapse all use
the same behavior.

## Rest timer

The clock button opens the rest timer. Starting a rest opens its dialog; hiding
the dialog keeps the countdown running. At completion it shows “Rest finished”
and plays a short local chime. The dialog retains the ±15-second controls and
typed duration. Skipping a rest or ending the workout cancels its chime.

Sound is enabled by a user interaction, as required by browser autoplay rules.
The page must remain open; device mute settings and browser suspension can
prevent or delay sound while the device is locked.
