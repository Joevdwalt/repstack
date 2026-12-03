# ADR0005 Declarative React UI and separation of responsibilities

| Date | Author | Status |
| --- | --- | --- |
| 2026-12-03 | Joe J van der Walt | Proposed |

## Context

Repstack's browser code constructs HTML using string literals, locates DOM elements, registers event handlers, and manually updates controls. Rendering functions can also contain authentication, persistence, synchronisation, and business logic.

This approach couples presentation to application behaviour, makes isolated testing difficult, and allows the UI to become inconsistent with application state. Function-level complexity metrics alone do not detect this problem because nested event handlers are measured separately.

This record extends [ADR0001 Feature-based source layout](ADR0001-feature-based-source-layout.md), [ADR0002 Adopt TypeScript](ADR0002-adopt-typescript.md), and [ADR0004 TypeScript code quality and complexity](ADR0004-typescript-code-quality-and-complexity.md).

## Decision

### Declarative rendering

Use React with strict TypeScript for browser application UI. Write components in `.tsx` files and non-UI application logic in `.ts` files. Use JSX to describe the UI and React state and props to determine its appearance and behaviour.

- Do not construct application UI using HTML strings, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `dangerouslySetInnerHTML`.
- Do not locate, create, replace, or mutate application DOM elements imperatively. Do not register application UI events through native DOM event handlers.
- Use JSX event properties and named handlers for non-trivial interactions.
- Derive visibility, disabled states, status messages, and other presentation properties from state. Do not use imperative refresh functions to keep controls in sync.
- Use React refs for necessary imperative operations, such as focus, measurement, or integration with browser APIs. Do not use refs to bypass declarative rendering.

Keep the static HTML entry point at the root of `src/`. Mount the React application from the browser entry point. Static entry-point markup is not prohibited by this decision.

### Separation of responsibilities

| Responsibility | Location | Purpose |
| --- | --- | --- |
| Presentation | `*.tsx` | Render typed props and state, bind interactions, compose components. |
| Feature behaviour | `use*.ts` | Manage feature state, lifecycle, timers, and interaction orchestration. |
| Infrastructure | `*.service.ts` | Perform network requests, persistence, and external integration. |
| Domain logic | `*.ts` | Implement business rules and data transformations independently of React and browser infrastructure. |

Components may call feature hooks and invoke named handlers. Hooks may call domain functions and infrastructure services. Services may call domain functions. Domain functions must not depend on React, components, hooks, or infrastructure services. Services must not depend on components or hooks.

Keep direct network requests and browser persistence out of components and hooks. Keep business rules outside JSX and event handlers. Simple UI-only state may remain in components; do not extract hooks or services without a distinct responsibility.

Follow the feature-based layout in ADR0001. For example:

```text
src/
├── index.html
├── app.tsx
└── cloud-sync/
    ├── CloudSync.tsx
    ├── CloudConflict.tsx
    ├── useCloudSync.ts
    ├── cloud-sync.service.ts
    ├── cloud-sync.ts
    ├── cloud-sync.css
    └── cloud-sync.test.ts
```

Keep tests beside the code they exercise. Move reusable functionality to `src/shared/` only when multiple features need it.

### Static analysis

Extend the ESLint configuration established by ADR0004 to include `.ts` and `.tsx` files. Use `eslint-plugin-react` and `eslint-plugin-react-hooks` for React-specific checks. Use existing ESLint restrictions where sufficient and repository-specific AST-based rules where necessary.

The following checks are mandatory errors within browser application source.

| Rule identifier (proposed) | Enforced restriction | Implementation |
| --- | --- | --- |
| `react/no-danger` | No `dangerouslySetInnerHTML`. | React ESLint plugin. |
| `react-hooks/rules-of-hooks` | Hooks must follow React's invocation rules. | React Hooks ESLint plugin. |
| `react-hooks/exhaustive-deps` | Hook dependencies must be complete. | React Hooks ESLint plugin. |
| `repstack/no-imperative-dom` | No HTML sinks, application DOM queries, imperative DOM creation or mutation, or native UI event registration. | Restricted properties and custom AST checks. |
| `repstack/no-inline-event-logic` | No block-bodied inline JSX event handlers, asynchronous inline handlers, or inline handlers containing branching, mutation, or multiple operations. | Custom AST checks. Simple forwarding expressions are allowed. |
| `repstack/no-ui-infrastructure` | No direct network or persistence API access in components, hooks, or domain modules. | Restricted globals, properties, and custom AST checks. |
| `repstack/layer-boundaries` | No imports that violate the dependency direction defined above. | Import restrictions and resolved-module checks. |

The `repstack/` identifiers describe local rule contracts, not existing third-party rules. Implement the rules or equivalent checks with stable identifiers. Include direct and computed literal property access, assignments, calls, and common aliases where applicable. Resolve relative imports, re-exports, and configured path aliases when checking layer boundaries. Use TypeScript type information where needed to distinguish DOM APIs from unrelated methods with similar names.

Apply DOM and HTML restrictions to all browser source, including plain `.ts` modules, so moving imperative rendering into a helper does not bypass the policy. Apply infrastructure restrictions according to module responsibility. Do not apply browser UI restrictions to Cloudflare Pages Functions or database migrations.

Allow narrowly scoped exceptions for the application mount, browser integrations, and test setup where necessary. Each exception must identify its location, reason, and permitted operation. Do not exempt entire features or disable rules through unapproved inline ESLint directives.

Static analysis cannot establish semantic separation of all business logic or detect every dynamically constructed API reference. Review these aspects during code review in addition to automated checks.

### Verification of linting rules

Add automated tests for repository-specific rules using ESLint RuleTester or an equivalent fixture-based approach. Include both valid and invalid TypeScript and TSX examples.

Invalid fixtures must include:

- A rendering function assigning an HTML template literal to `innerHTML`.
- A helper that looks up application controls and assigns `onclick` handlers.
- A component that changes button disabled states through DOM mutation.
- A JSX event handler containing multiple statements or an asynchronous workflow.
- A component or hook calling `fetch` or accessing `localStorage` directly.
- A domain module importing a React component or infrastructure service.

Valid fixtures must include JSX rendering, state-driven disabled controls, conditional rendering, named event handlers, simple argument forwarding, service-layer requests, and an approved focus or application-mount integration.

Verify that rule tests fail if a prohibited pattern is no longer detected. Use the actual repository ESLint configuration for integration fixtures so missing or incorrectly scoped rules are detected.

### Test integration and quality reporting

Use the existing command layout defined in ADR0004. Do not introduce a separate npm-based workflow.

- `task code:tslint` enforces architectural rules alongside existing TypeScript quality rules.
- `task code:quality` includes architecture findings in the console and JSON reports.
- `task test:unit` includes automated rule tests and relevant application tests.
- `task test` runs the full verification sequence and always reports architecture results, including when another required check fails.

Report the number of browser files analysed, total architectural violations, counts per rule, existing and new violations where a baseline is used, and the architecture gate result. Each violation must include the file path, line and column, rule identifier, explanation, and recommended correction.

Example console output (illustrative):

```text
ARCHITECTURE ANALYSIS
Browser files analysed       42
Imperative DOM violations     2
Inline event logic            3
Direct infrastructure access  1
Dependency violations         0
Total violations              6

src/cloud-sync/cloud-sync.ts:12:5
  repstack/no-imperative-dom
  HTML assignment is not permitted. Render a React component.

Architecture gate          FAIL
```

Fail `task test` on new architectural violations or failing rule tests. Report existing violations during migration using an explicit, reviewed baseline as permitted by ADR0004. Do not allow new violations, growth of existing violations, or unapproved baseline changes. Remove baseline entries as violations are resolved.

Place supporting code-quality scripts and their included Taskfile under `scripts/code/`, following ADR0004 and RDR0002.

### Migration and compatibility

Update the browser build to compile TSX and resolve React dependencies into deployable browser assets in `dist/`. Retain Wrangler for Pages Functions and the existing local Pages and D1 workflow. Retain strict build-time type checking and the Node.js test runner with `tsx`.

Migrate the cloud-sync feature as the initial reference implementation. Preserve existing account isolation, local unsynced data after sign-out, explicit conflict confirmation, sync revisions, and API and storage compatibility required by ADR0002 and [ADR0003 Email and password accounts](ADR0003-email-password-accounts.md).

Verify successful and failed sign-out, sync, conflict resolution in both directions, disabled controls during pending operations, and timer cleanup. Verify that existing workouts can still be opened, updated, synced, and reloaded through the local Pages and D1 workflow.

Migrate remaining features incrementally. New and modified UI must follow this decision; any unavoidable transitional exception must be explicit and reviewed.

## Consequences

UI rendering becomes declarative and application behaviour can be tested independently of DOM construction. Architectural violations become visible in the same verification workflow as complexity and other quality metrics.

The decision introduces React dependencies, TSX support, browser build changes, React-specific lint rules, and maintenance of local architectural rules. React does not by itself guarantee sound separation of responsibilities; code review and behaviour tests remain necessary.

This proposed record establishes the intended architecture and enforcement requirements. It does not establish that React, the lint rules, the reports, or the migration have already been implemented.
