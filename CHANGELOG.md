# Changelog

## v1.0.0-rc.6 — Consistent responsive photography

Based on V7.5.4, cumulative from rc.1.

- Preserve a fixed 3:1 crop at every viewport width. Center the banner and cap its width at 960 px instead of clamping its height. Position the photo inside the reserved frame so its intrinsic dimensions cannot alter the composition.
- Keep the existing image catalog, per-image focal position, attribution, zoom, offline fallback and workout behavior. Frontend-only fix; no worksheet or API changes.

## v1.0.0-rc.5 — Default editorial photography

Based on V7.5.3, cumulative from rc.1.

- Twelve attributed Wikimedia photo references, two per workout category. CSS grayscale panoramic crops, deterministic weekly rotation and a subtle load-triggered opening zoom.
- Lazy selected-photo loading, one alternate on failure, no blocking of workout logging, and image-element reuse on ordinary renders. Online photography can be switched off independently.
- Existing local photo importer remains optional; custom images override the relevant category. The private Today artwork is unchanged.
- Retains the V7.5.2 weekly weigh-in and all prior V7.5 fixes. No migration. Thirty offline tests passed, plus isolated Chromium banner tests for both editions with mocked responses. Live deployment and physical-device performance remain unverified.

## v1.0.0-rc.4 — Weekly weigh-in and editorial photography

Based on V7.5.2, cumulative from rc.1.

- Today shows a persistent weekly weigh-in beneath the season/week card, with prior weight as a hint, calendar-based rollover, direct Sheet entry detection and locally recoverable unconfirmed entries. No missed-week backlog or required weigh-in.
- Optional 3:1 monochrome workout banners above session titles, local crop and compression, optional second image per day, deterministic week rotation and reduced-motion-aware opening zoom. Photo packs can be transferred or embedded into a matching Index source. No third-party photos bundled; source retrieval was blocked.
- No schema migration for initialized V7.4 installations. 27 offline tests pass; simulated Chromium tests cover weekly weigh-in and photography. Live Apps Script and physical-device validation remain outstanding.

## v1.0.0-rc.3 — Workout return and HYROX prescription hints

Based on V7.5.1, including all rc.2 changes.

- Return to Today after confirmed session completion, including successful retries; Wednesday partial saves return home without closing the other part.
- HYROX station placeholders show the current prescribed distance/repetitions and programmed, adjusted, or comparable-pace recommended time. If no defensible time exists, show MM:SS.
- Move Use target beside the station heading; fill quantity only, leaving actual elapsed time for the user.
- Keep strength autofill, readiness, shared synchronization, and existing worksheet schema. Add five offline tests (19 total).

## v1.0.0-rc.2 — Unified workout and synchronization

Based on private application V7.5.0; cumulative changes from rc.1.

- Restored strength checkmark autofill while preserving manually entered values and uncheck behavior (V7.4.3).
- Restored default automatic readiness prompts and readiness-before-carryover sequencing (V7.4.4).
- Completed carryover groups now collapse and move into the common Completed section, with the original day retained and no additional programme credit. Unchecking returns the group to Carryover.
- Shared autosave coordinator: 2.5-second debounce, 10-second target maximum during continuous valid logging, one mixed RPC when both write types are pending, and independent commit acknowledgements.
- Ordinary carryover logging is non-blocking; validated record acknowledgements update the local model without a full reread. Source validation reuses per-sheet models within an adjustment batch.
- One synchronization status and Sync now action, transient retry backoff, conflict review and unified recovery export. Explicit assignment and context dialogs still confirm their changes before closing.
- Preserve existing draft keys, normal request receipts, readiness flow, split Wednesday sessions and spreadsheet schema. No migration is required when upgrading an initialized V7.4 installation.
- Expanded the offline suite to 14 tests and modernized CI actions for Node.js 24.

Live Google Apps Script integration and real-world latency measurement remain outstanding. Mixed saves have separate commit boundaries, not a database-wide atomic transaction.

## v1.0.0-rc.1 — Public portfolio preview

Based on private application V7.4.2.

- Sanitized workbook configuration and removed personal one-off recovery functions.
- Replaced the private portrait and third-party photograph with original markup/CSS artwork.
- Added a standalone synthetic 16-week workbook generator, owner-only manifest, documentation, and nine offline regression tests with CI.
- Preserved application logic for training, carryovers, replacements, readiness, modification reasons, synchronization, timers, analytics and theme selection.
- Live setup and end-to-end verification remain pending; this is a pre-release.

## Private development milestones (summary)

- V7.4.2: cached startup, scoped replacement history, lightweight synchronization, request diagnostics, Adjust/Readiness controls and bottom sync footer.
- V7.4.1: whole-exercise carryover, native compact exercise rendering, loading gate, and split Wednesday lifting/easy-run entries.
- V7.4.0: additive schema, bidirectional reconciliation, substitutions, modification reasons, carryover/Sunday session, season targets, audit/recovery tooling.

Earlier private releases are not included in this repository. No historical commits have been fabricated.
