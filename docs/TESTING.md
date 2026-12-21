# Testing and performance

## Automated offline checks

`npm test` uses Node's built-in test runner and mock Apps Script services. No credentials or live files are used. Thirty tests passed locally when preparing this package:

1. Server, demo and templated client JavaScript parse.
2. Owner-only manifest and absence of a fallback workbook ID.
3. Synthetic training template matches five day headers and supported exercise types.
4. Canonical request hash is independent of object key order.
5. Independent checkmarks merge; conflicting metadata is rejected.
6. Actual-result validation including zero added load.
7. Sunday cutoff in America/Chicago in summer and winter.
8. Carryover credit deduplication and expired/extra set handling.
9. Fingerprint changes detect prior edits; unrelated future weeks and unchanged polls avoid model rebuilds.
10. Mixed synchronization sends normal changes before supplementary edits and reports both acknowledgements.
11. A normal conflict prevents supplementary writes; partial commit is reported separately.
12. Supplementary batches reuse source-validation models, acknowledge exact records and reject stale bases; exact retries are no-ops.
13. Later local edits (including reversing a checkmark) survive acknowledgement of an earlier snapshot.
14. Continuous valid logging does not repeatedly postpone the 10-second debounce target.
15. Current HYROX quantity takes precedence and comparable pace projects a time.
16. Programmed/adjusted time priority and distance adjustment.
17. No fabricated time from missing or incomparable history; duration prescriptions.
18. Wednesday run retains its separate hint behavior.
19. Confirmed completion returns to Today, with a fallback if summary refresh fails.
20–24. Weekly calendar including DST, Bodyweight layout, current-season snapshot, verified current-week-only weight writes, unconfirmed receipt handling.
25–27. Workout category and rotation, bounded local raster pack validation, safe embedded source export.
28–30. Trusted remote catalog and attribution, deterministic rotation/opt-out, custom category precedence.

V7.5.4 adds a responsive-frame regression check. The previous desktop test checked only the height cap and overflow, not the aspect ratio. Both editions are checked for invariant 3:1 framing, 960 px maximum width, and stable image crop positions across narrow and wide viewports.

V7.5.3: both editions passed isolated Chromium tests of the actual banner code and CSS with mocked image responses: no image on initial empty view, one successful selected image request, title placement, grayscale, linked attribution, same-node reuse, all 12 selections, 344px and 1280px layout, alternate on failure, clean removal after two failures, no repeated failures on ordinary redraw, remote opt-out, local override, and reduced motion. The source thumbnails or small original files were visually inspected through Wikimedia. This is not a full-app or live-network browser test.

Both V7.5.2 editions passed mocked Chromium tests for weekly card placement at 344px and 1280px, Monday/Sunday rollover, direct edits, clearing, failed save/retry, offline/reconnect and missed weeks. Photography tests used a synthetic color image only: local crop to 960x320, grayscale output, compression, rotation, source embedding, one banner above the title, one-time opening animation, reduced motion and no overflow at both widths. No stock photo is bundled or claimed to have been downloaded.

Both V7.5.0 editions were exercised in a mocked Chromium browser using a synthetic Apps Script bridge: readiness save, normal/carryover checkmark autofill, immediate card movement, one mixed request for a normal set plus two carryover sets, zero immediate model reads after that acknowledgement, uncheck and return, editing during a delayed acknowledgement, partial failure/retry, explicit supplementary conflict resolution, and Wednesday run navigation. Both V7.5.1 editions also passed mocked Chromium checks at 344px width for current target hints, header shortcut layout, no artificial elapsed time, Wednesday hints, completion return to Today, and failed-save retry. The Today screenshot is from rc.1; the completed-carryover screenshot is from the actual V7.5.0 public frontend with synthetic records. The public-edition tests above are not a live migration, real network test or a comprehensive browser regression suite. The included GitHub Actions workflow runs the same offline tests on pushes and pull requests; it does not deploy code.

## Live verification checklist (use a synthetic workbook)

- [ ] Demo generation, migration backup, 10 adjustment tabs and edit trigger succeed.
- [ ] Open Today and Train; check Wednesday split and original Saturday circuit.
- [ ] Log reps/load and a conditioning time. Verify a checkmark fills only empty strength inputs from valid previous suggestions and preserves manually entered values; pause/resume timer.
- [ ] Clear/correct a saved actual in Sheets; verify app and status/metadata reconciliation.
- [ ] Edit the same field from both interfaces; verify conflict handling. Test independent edits too.
- [ ] Retry a save with the same request ID after an unconfirmed response.
- [ ] Select a replacement and verify independent performance history.
- [ ] Record fatigue context; verify progression protection and movement restriction behavior.
- [ ] Close a workout with missed sets; select full-exercise carryover; verify no duplicate credit, Sunday expiration and Modified/Recovered display.
- [ ] Test mixed normal/supplementary saves, partial failures, retry backoff, app/Sheets conflicts, editing during an in-flight save, and navigation/finish barriers.
- [ ] Test offline drafts, reconnect, unified recovery export, supported recovery/import workflows, and conditional undo.
- [ ] Confirm season goals, original and adjusted adherence, bodyweight, season continuation.
- [ ] Test weekly weigh-in at Monday rollover, direct Sheet entry, offline save, and clearing an entry.
- [ ] Import a verified photo, preview crop, test animation and reduced motion, transfer the pack, and check real startup latency.
- [ ] Inspect phone/desktop layouts and theme colors; verify loading and hover states.
- [ ] Re-run setup on the same sample only after a successful first run; check for duplicate records.

## Performance measurements

Settings contains request diagnostics. Record at least five cold and warm startup samples, fresh and cached workout opens, normal set saves, unchanged polling and changed polling. Record median and range, using the same browser/network and workbook size. In a simulated browser, one normal set and two carryover sets entered within a save window produced one mixed RPC and no immediate full model reread; this is a request-count observation, not a real Google API latency benchmark. Do not include screenshots with personal data in Git.

| Operation | Engineering target (not measured) | Median | Range |
|---|---:|---:|---:|
| Cached Today preview | <1 s | TBD | TBD |
| Fresh workout | 1–3 s | TBD | TBD |
| Normal set save | 1–2 s | TBD | TBD |
| Unchanged sync | No full model rebuild | TBD | TBD |

## Known limitations

Live Apps Script deployment, real concurrent writes, and migration of actual personal workbooks are not verified in this package. Direct spreadsheet edits cannot be locked by Apps Script. Bulk-paste history may lack old values. Sunday is an optional carryover view/dialog rather than a full independent timed session. Wednesday shares a day-level timer/status. Full context-aware graph redesign, dedicated end-of-season review and a multi-user authorization model are not complete. Full reads and fingerprints can still grow with historical seasons. Mixed writes retain separate commit boundaries and the unified recovery bundle does not yet support one-click restoration of all data types. Automatic saving can be delayed by invalid values, offline state, conflicts, active requests or browser throttling; the ten-second cap is a target for valid online logging, not a guarantee. This is a release candidate, not production certification.
