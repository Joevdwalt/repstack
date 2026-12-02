# ADR0001 Feature-based source layout

| Date | Author | Status |
| --- | --- | --- |
| 2026-12-02 | Joe J van der Walt | Accepted |

## Context

Repstack currently keeps its browser code in a flat `src/` directory. As features such as workout logging, history, and templates grow, grouping each feature's implementation and tests makes it easier to find and change them together.

## Decision

Give each browser feature a directory directly under `src/` and name it after the capability it provides. Keep its source code, feature-specific styles, and tests in that directory. Place tests beside the files they exercise.

For example, the workout feature could have this layout.

```text
src/
├── index.html
├── app.ts
└── workout/
    ├── workout.ts
    ├── workout.css
    └── workout.test.ts
```

Keep the HTML entry point and app-wide startup code at the root of `src/`. Put reusable code in `src/shared/` once multiple features need it.

## Consequences

Use this layout for new features. Move existing code incrementally as the relevant features are changed, updating browser references and packaging as needed. Keep colocated tests out of the deployed site. Cloudflare Functions and database migrations continue to live in `functions/` and `migrations/`.
