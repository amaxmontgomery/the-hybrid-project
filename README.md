# H/S. The Hybrid Project

**An adaptive strength and endurance training journal built with Google Apps Script and Google Sheets.**

The Hybrid Project began as a personal 16-week training tracker. I wanted to log strength workouts, easy runs and HYROX-style conditioning from my phone while retaining the flexibility to edit the underlying spreadsheet directly. Over time, the project evolved into a stateful web application with conflict-aware synchronization, adaptive targets, exercise substitutions, recovery tools and completion analytics.

**Release status:** `v1.0.0-rc.1` — portfolio preview based on the private application V7.4.2. It is designed for a single user and is not a hosted, multi-user service. Live deployment of this sanitized edition is not yet verified.

## Features

- A 16-week programme with strength, running and conditioning, plus season continuation.
- Responsive, themeable mobile-first logging with previous-result suggestions, checkmarks, workout/rest timers and editable workout history.
- Bidirectional editing with Google Sheets, optimistic conflict checks, request receipts and locally retained drafts.
- Exercise substitutions with independent performance history and conservative starting guidance.
- Modification reasons, readiness notes, protected progression and optional movement restrictions.
- Carryover exercises with an optional Sunday makeup session and one completion credit per original slot.
- Fixed 100% ideal completion; configurable realistic and acceptable targets (90% and 80% by default).
- Lightweight synchronization checks, scoped historical lookups, cached startup and request diagnostics.
- Additive migrations, backup creation, integrity diagnostics, audit history and conditional undo.

## Interface preview

Screenshots from the actual public frontend with a mocked Apps Script bridge and synthetic results. Fonts may fall back when network access is unavailable. These are not live workout records.

<p align="center">
  <img src="docs/screenshots/today-sample.png" alt="Sample Today screen" width="300">
  <img src="docs/screenshots/workout-sample.png" alt="Sample workout screen" width="300">
</p>

## Architecture

```mermaid
flowchart LR
    U[User] --> W[Responsive HTML / CSS / JavaScript]
    W <--> L[Browser local storage: drafts and preferences]
    W <-->|google.script.run| A[Apps Script API]
    A --> V[Validation, conflict checks, request receipts]
    V <-->|Sheets API / SpreadsheetApp| S[(Google Sheets workbook)]
    U -->|Direct spreadsheet edits| S
    S -->|Installable edit trigger| A
    A --> D[Drive backup copies]
```

The workbook remains the authoritative data store. The browser retains pending edits and preferences; it does not treat placeholders as actual results. A request ledger protects normal save retries, while source identities link adjustments to programme slots. Batched fingerprints allow unchanged polls to avoid rebuilding the full model. Apps Script locks serialize script writes, but they cannot lock human edits in Sheets.

## Getting started

1. Read [Setup and deployment](docs/SETUP.md).
2. Create a **new** standalone Apps Script project and add the files in `src/`.
3. Run `createDemoWorkbook` to generate a private, synthetic workbook with all actual results blank.
4. Authorize migration using `HYBRID_ALLOW_LIVE_V74=YES` and run `setupV74` in a separate execution.
5. Set the sample season's start Monday and deploy an **owner-only** web app.

The demonstration workbook is generated in the user's Google Drive; no shared workbook or private account is required. The sample programme is a software fixture, not individualized training advice. GitHub Pages alone cannot run Apps Script's server or `google.script.run` bridge.

## Repository structure

```text
src/                 Apps Script backend, HTML client, manifest, demo bootstrap
tests/               Offline regression tests
demo/                Synthetic programme and demo notes
docs/                Setup, architecture, data model, testing and roadmap
.github/workflows/   Offline test workflow
```

## Run offline tests

Install Node.js 20 or newer, then from the repository root run:

```sh
npm test
```

No npm dependencies, Google credentials or real workout data are required for these tests. They exercise parsing, schema compatibility, canonical request hashing, metadata merging, valid result checks, carryover accounting and polling logic. See [testing and limitations](docs/TESTING.md) for what still needs a live Apps Script integration test.

## Engineering decisions

I used Apps Script and Sheets to keep the system inexpensive and accessible, with a familiar manual-editing interface. The trade-off is a spreadsheet-backed data model, service quotas, and limitations on concurrent manual edits. Rather than claiming database-grade transactions across all interfaces, the implementation uses explicit validation, conflict detection, bounded completion credit, recovery drafts and an audit trail. The next engineering priorities are live regression testing, profiling and a controlled modular refactor.

## Development and attribution

This is an AI-assisted personal engineering project. I defined the training workflows, interface requirements, data-integrity goals and iterative acceptance criteria; ChatGPT assisted with code generation, debugging, test development and documentation. The public edition removes personal recovery scripts, real workbook identifiers and private visual assets. External fonts are Barlow Condensed and IBM Plex Mono via Google Fonts; the public header and hero artwork are rendered with local markup/CSS.

## Further reading

- [Setup and deployment](docs/SETUP.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Data model](docs/DATA-MODEL.md)
- [Testing and performance](docs/TESTING.md)
- [Roadmap](docs/ROADMAP.md)
- [Security and privacy](SECURITY.md)
- [Change log](CHANGELOG.md)

## License

A public redistribution license has not yet been selected. The repository is prepared for portfolio review; public visibility alone does not grant an open-source license. Do not assume permission to redistribute the code.
