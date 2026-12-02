# RDR0001 Repository Document Guidance

| Date | Author | Status |
| --- | --- | --- |
| 2026-12-02 | Joe J van der Walt | Accepted |

## Context

Repstack needs a consistent way to name, find, and understand its project documents.

## Decision

Keep project documents in `docs/`, with a folder for each document type. The [repository README](../../README.md) is the documentation index.

ADRs in `docs/adr/` and RDRs in `docs/rdr/` must follow the same rules for document structure, status values, and filenames.

### Document structure

Place the title at the top, followed by a metadata table with these required fields.

- **Date** records when the document was first written, in `YYYY-MM-DD` format.
- **Author** names the person who authored the record.
- **Status** describes the record's current state. Use one of the statuses below.

Use **Context**, **Decision**, and **Consequences** to explain why the record exists, what it establishes, and what follows from it.

### Status values

| Status | When to use it |
| --- | --- |
| `Proposed` | The record is open for review. |
| `Accepted` | The decision has been approved and is in effect. |
| `Rejected` | The proposed decision was declined. |
| `Superseded` | A newer record replaces this decision. Link to the replacement from the superseded record. |

### File names

Use the format `<prefix><number>-<document-name>.md`.

- Use three uppercase letters for the document type prefix. Use `ADR` in `docs/adr/` and `RDR` in `docs/rdr/`.
- Number documents sequentially within each folder. Start at `0001`, use leading zeros to write at least four digits, and increment the number for each new document in that folder.
- Separate words in the document name with hyphens. Save every document as Markdown with the `.md` extension.

This document follows the format with the file name `RDR0001-repository-document-guidance.md`.

## Consequences

Add a link and a short description to the README index when you create a document. Update the index when a document moves or is removed, and update the record's status when its state changes.
