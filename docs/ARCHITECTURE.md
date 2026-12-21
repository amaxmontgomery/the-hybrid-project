# Architecture

## Scope

Single-user, Google-hosted web app. Plain browser HTML/CSS/JS (no client framework), Apps Script V8, Advanced Sheets API, SpreadsheetApp, PropertiesService, CacheService, LockService, DriveApp, installable edit trigger and browser localStorage. Internal application release is 7.5.0; the bridge protocol is 3.0. The public package is tagged separately.

## Request flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as Apps Script
    participant S as Sheets
    B->>A: read (sheet ID)
    A->>S: Read values, source identity and metadata
    A-->>B: Workout model and fingerprint
    B->>B: Retain draft with base value and identity
    B->>A: save (request ID, base values, actuals)
    A->>A: Acquire script lock, check receipt
    A->>S: Read current editable cells
    alt Safe edit
        A->>S: Batch changes and receipt
        A-->>B: Acknowledgement
    else Conflict
        A-->>B: Conflict / review required
    end
```

The original worksheet row is a programme slot. Its identity combines the sheet name, role labels, prescription and formula information, not editable actuals. Normal saves check identities and compare base values against current data; request hashes are deterministic. The ledger supports retrying an unconfirmed normal request without applying it twice. Supplementary edits use base-record checks and stable carryover keys rather than treating all changes as normal cell edits. Manual Sheets edits can bypass script locks, so a very narrow simultaneous-edit race remains possible.

## Unified save coordination (V7.5.0)

```mermaid
sequenceDiagram
    participant U as User
    participant B as Browser / shared coordinator
    participant A as Apps Script
    participant S as Google Sheets
    U->>B: Edit actuals or confirm a set
    B->>B: Persist draft; update card and completion state
    B->>B: Debounce 2.5s (10s target cap during continuous valid edits)
    B->>A: v75sync (normal request plus supplementary records)
    A->>S: Validate and commit normal changes with receipt
    A->>S: Validate and commit supplementary batch
    A-->>B: Independent workout and adjustment acknowledgements
    B->>B: Rebase newer local edits; retain unconfirmed portion
    B->>B: Patch acknowledged records, update unified status
```

Normal-only saves may use the original `save` endpoint through the same coordinator. Adjustment-only saves use `v75sync` without a normal request. Both are serialized by the client; a mixed RPC uses two independently locked server commit boundaries, not one atomic transaction. If the normal write fails, the supplementary write does not run. If the normal write succeeds and the supplementary write fails, only the confirmed portion is cleared. Normal request receipts and idempotent supplementary base/value comparisons protect retries. The user can continue logging during ordinary saves; assignment and context dialogs retain their explicit confirmation barrier.

The client stores durable normal drafts and supplementary snapshots using the existing V7.4 keys. Acknowledgements replace only the relevant confirmed records; later edits are rebased against the acknowledged value. Conflicts stop automatic retry, and the review screen offers explicit resolution and recovery export. The unified export is a diagnostic/recovery bundle; it is not a one-click importer for all record types. The implementation targets one active editing client; cross-device and multiple-tab behavior still needs live verification.

## Synchronization and caching

- Startup can show a cached Today summary, explicitly read-only until verified.
- For training models, batched fingerprints cover relevant prior/current weeks and metadata. Unchanged checks avoid rebuilding the model.
- Full reads still occur periodically (approximately three minutes while eligible), after changes detected by a fingerprint, or on manual sync. Automatic probes wait until no writes are pending and at least 30 seconds after a confirmed save. Ordinary supplementary acknowledgements do not force a model reload. Focus/input guards avoid disruption while typing.
- Formula identities for replacement history are limited to performed adjustment source sheets; normal prior results can be derived from displayed rows.
- Cache lifetime is bounded; saves revalidate against current values rather than using a cached fingerprint as write authority.

The edit trigger reconciles certain manual edits and tracks changes. Formula changes, structural edits and simultaneous human writes are not equivalent to relational transactions. Current probe cost grows with workbook history; actual performance must be measured.

## Training logic

Programme targets, actual results and derived recommendations are distinct. Replacements are separate records. A fatigue/injury/illness context can protect normal progression from inappropriate baseline reductions. Actual logged history remains visible. The app does not diagnose injury or guarantee that substitutions are medically safe.

Carryover records link to original slots. Completed carryover groups move into the same Completed list as normal exercise groups; moving their DOM nodes is purely presentational and never changes the underlying programme denominator. Repeating the whole exercise may add physical training volume, but `extra:` records are excluded from original programme credit. Sunday expiration is Central Time, and the original Modified status is retained. Wednesday lifting and easy run use separate entry views but share a day-level log/timer. Saturday's circuit runs remain part of conditioning.

## Trade-offs and future direction

The monolithic client and backend are retained to reduce release risk; this package does not claim a completed modular refactor. The next architecture milestone is extracting synchronization, training, adjustments, analytics and UI modules without changing save semantics. A transactional database would be appropriate if multi-user isolation or stronger concurrent-write guarantees become requirements.

## V7.5.1 session return and conditioning presentation

A confirmed completion uses the summary-only Today route instead of fetching and opening the next workout. The current HYROX prescription drives quantity hints; programmed/adjusted time takes priority over a comparable-pace projection. Unknown time stays a generic input hint. Use target writes quantity only. The separate Wednesday run retains its existing history behavior. These presentation changes do not alter save payloads or sheet layout.

## Weekly weigh-in and photography (V7.5.3)

The Today card derives the current 1–16 week from Season Goals Start Monday and America/Chicago, not the next training session. A small Bodyweight snapshot and validated write receipt confirm the current empty cell before dismissing the card. Pending values are keyed by season, start and week; expired drafts cannot automatically write to the following week. The photo editor operates entirely in the browser, generating bounded monochrome raster data URIs stored in a distinct preference pack. The fixed default catalog uses direct Wikimedia image URLs and source/ license credits. The selected image loads lazily only on its workout page; an alternate is attempted once if it fails. The same image element is reused during ordinary rerenders. Custom photos override a category, and online defaults can be disabled independently. There is no app image endpoint or spreadsheet write. Remote requests do not contain workout data or an HTTP referrer. Embedded photo packs may increase initial HTML size; local packs and remote defaults avoid that image payload.
