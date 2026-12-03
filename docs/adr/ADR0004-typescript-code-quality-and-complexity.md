# ADR0004 TypeScript code quality and complexity

| Date | Author | Status |
| --- | --- | --- |
| 2026-12-03 | Joe J van der Walt | Accepted |

## Context

Repstack needs to remain simple, readable, testable, and maintainable as it grows. Strict TypeScript checking catches type errors, but does not by itself constrain complexity or make code quality measurable. The same automatically enforced standards should apply to code written by people and AI agents.

This record describes the intended quality policy. It extends [ADR0002 Adopt TypeScript](ADR0002-adopt-typescript.md) and follows the source layout in [ADR0001 Feature-based source layout](ADR0001-feature-based-source-layout.md) and the task layout in [RDR0002 Task Script Layout](../rdr/RDR0002-task-script-layout.md).

## Decision

### Static analysis

Use ESLint with typescript-eslint for static analysis and eslint-plugin-sonarjs for cognitive complexity analysis. Apply the following maximum values to repository TypeScript source and tests.

| Metric | Maximum |
| --- | ---: |
| Cyclomatic complexity per function | 10 |
| Cognitive complexity per function | 15 |
| Lines per function | 50 |
| Lines per file | 300 |
| Nesting depth | 3 |
| Function parameters | 4 |
| Nested callbacks | 3 |
| Statements per function | 20 |

Exclude blank lines and comments from line-count metrics. Exclude generated code, third-party dependencies, and build artefacts from analysis.

### Complexity classification

Classify every analysed function by cyclomatic complexity.

| Complexity | Classification |
| --- | --- |
| 1–5 | Simple |
| 6–10 | Moderate |
| 11–15 | Complex |
| 16–20 | Very complex |
| 21–50 | High risk |
| 51+ | Extreme |

### Quality reporting

Measure all functions, including those within the configured thresholds. Produce a human-readable console report and a machine-readable JSON report containing:

- Total files and functions analysed.
- Average, median, 95th percentile, and maximum cyclomatic complexity.
- Average cognitive complexity.
- Number and percentage of functions exceeding thresholds.
- Distribution of functions by complexity classification.
- The ten most complex functions, ranked by cyclomatic complexity.
- All quality violations, with file path, function name where applicable, line number, measured value, and configured threshold.

Use consistent metric definitions between threshold enforcement and reporting so that the results can be compared over time.

### Test integration and commands

Integrate quality analysis into the standard `task test` command. The intended sequence is:

1. TypeScript type checking.
2. Static code analysis.
3. Unit tests.
4. Code coverage analysis.
5. Code quality and complexity reporting.

Always output the quality summary, including when tests or quality checks fail. Preserve the failure status of any required check while ensuring reporting still runs. Retain the existing Node.js test runner and TypeScript test execution through `tsx`.

Provide these commands:

| Command | Purpose |
| --- | --- |
| `task test` | Run the full verification sequence and output the quality summary. |
| `task code:tslint` | Execute linting and enforce quality thresholds. |
| `task code:quality` | Generate the complete quality report. |
| `task test:unit` | Execute unit tests independently. |

Define all workflow commands in Taskfiles, with the root `Taskfile.yml` as the entry point. Task definitions invoke tools or supporting scripts directly rather than delegating to npm scripts. Place scripts under `scripts/`, grouped by responsibility, and keep included Taskfiles alongside the scripts they run, following RDR0002. Code-quality scripts and their included Taskfile belong under `scripts/code/`.

### Quality gates

Fail `task test` when:

- Type checking fails.
- Unit tests fail.
- Mandatory linting rules are violated.
- New code exceeds mandatory quality thresholds.

Report existing violations as well as those introduced by new code. Any transitional treatment of existing violations must be explicit when implementing the policy; it must not silently weaken the thresholds for new code.

## Consequences

Quality becomes measurable and automatically checked alongside the existing tests. Reports expose complexity across the whole codebase, rather than showing only functions that breach a limit.

Implementation requires additional analysis tooling, test orchestration, coverage collection, and report generation. The standard test command will do more work and may take longer. No minimum coverage percentage is established by this record.

Refactoring to meet thresholds must preserve behaviour, feature-based organisation, and colocated tests. Build-time type checking remains in place as required by ADR0002.

The quality tooling implements these gates across existing and new TypeScript, with no transitional baseline. `task test` always prints the quality summary. `task code:quality` also writes `reports/quality.json`; coverage is written under `coverage/`.
