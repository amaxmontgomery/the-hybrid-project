# Architecture

## Scope

Single-user, Google-hosted web app. Plain browser HTML/CSS/JS (no client framework), Apps Script V8, Advanced Sheets API, SpreadsheetApp, PropertiesService, CacheService, LockService, DriveApp, installable edit trigger and browser localStorage. Internal application release is 7.4.2; the bridge protocol is 3.0. The public package is tagged separately.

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

## Synchronization and caching

- Startup can show a cached Today summary, explicitly read-only until verified.
- For training models, batched fingerprints cover relevant prior/current weeks and metadata. Unchanged checks avoid rebuilding the model.
- Full reads still occur periodically (approximately three minutes while eligible), after certain changes, or on manual sync. Focus/input guards avoid disruption while typing.
- Formula identities for replacement history are limited to performed adjustment source sheets; normal prior results can be derived from displayed rows.
- Cache lifetime is bounded; saves revalidate against current values rather than using a cached fingerprint as write authority.

The edit trigger reconciles certain manual edits and tracks changes. Formula changes, structural edits and simultaneous human writes are not equivalent to relational transactions. Current probe cost grows with workbook history; actual performance must be measured.

## Training logic

Programme targets, actual results and derived recommendations are distinct. Replacements are separate records. A fatigue/injury/illness context can protect normal progression from inappropriate baseline reductions. Actual logged history remains visible. The app does not diagnose injury or guarantee that substitutions are medically safe.

Carryover records link to original slots. Repeating the whole exercise may add physical training volume, but `extra:` records are excluded from original programme credit. Sunday expiration is Central Time, and the original Modified status is retained. Wednesday lifting and easy run use separate entry views but share a day-level log/timer. Saturday's circuit runs remain part of conditioning.

## Trade-offs and future direction

The monolithic client and backend are retained to reduce release risk; this package does not claim a completed modular refactor. The next architecture milestone is extracting synchronization, training, adjustments, analytics and UI modules without changing save semantics. A transactional database would be appropriate if multi-user isolation or stronger concurrent-write guarantees become requirements.
