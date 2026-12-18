# Testing and performance

## Automated offline checks

`npm test` uses Node's built-in test runner and mock Apps Script services. No credentials or live files are used. Nine tests passed locally when preparing this package:

1. Server, demo and templated client JavaScript parse.
2. Owner-only manifest and absence of a fallback workbook ID.
3. Synthetic training template matches five day headers and supported exercise types.
4. Canonical request hash is independent of object key order.
5. Independent checkmarks merge; conflicting metadata is rejected.
6. Actual-result validation including zero added load.
7. Sunday cutoff in America/Chicago in summer and winter.
8. Carryover credit deduplication and expired/extra set handling.
9. Fingerprint changes detect prior edits; unrelated future weeks and unchanged polls avoid model rebuilds.

The original V7.4.2 development work also used simulated browser checks. In preparing this public package, the sanitized frontend was opened in a headless browser using a synthetic Apps Script bridge; Today and a sample workout rendered with no page errors. The included screenshots are from that simulation. The public-edition tests above are not a live migration, real network test or a comprehensive browser regression suite. The included GitHub Actions workflow runs the same offline tests on pushes and pull requests; it does not deploy code.

## Live verification checklist (use a synthetic workbook)

- [ ] Demo generation, migration backup, 10 adjustment tabs and edit trigger succeed.
- [ ] Open Today and Train; check Wednesday split and original Saturday circuit.
- [ ] Log reps/load and a conditioning time. Confirm no completion until correct actuals/checks; pause/resume timer.
- [ ] Clear/correct a saved actual in Sheets; verify app and status/metadata reconciliation.
- [ ] Edit the same field from both interfaces; verify conflict handling. Test independent edits too.
- [ ] Retry a save with the same request ID after an unconfirmed response.
- [ ] Select a replacement and verify independent performance history.
- [ ] Record fatigue context; verify progression protection and movement restriction behavior.
- [ ] Close a workout with missed sets; select full-exercise carryover; verify no duplicate credit, Sunday expiration and Modified/Recovered display.
- [ ] Test offline drafts, reconnect, recovery export/import, and conditional undo.
- [ ] Confirm season goals, original and adjusted adherence, bodyweight, season continuation.
- [ ] Inspect phone/desktop layouts and theme colors; verify loading and hover states.
- [ ] Re-run setup on the same sample only after a successful first run; check for duplicate records.

## Performance measurements

Settings contains request diagnostics. Record at least five cold and warm startup samples, fresh and cached workout opens, normal set saves, unchanged polling and changed polling. Record median and range, using the same browser/network and workbook size. Do not include screenshots with personal data in Git.

| Operation | Engineering target (not measured) | Median | Range |
|---|---:|---:|---:|
| Cached Today preview | <1 s | TBD | TBD |
| Fresh workout | 1–3 s | TBD | TBD |
| Normal set save | 1–2 s | TBD | TBD |
| Unchanged sync | No full model rebuild | TBD | TBD |

## Known limitations

Live Apps Script deployment, real concurrent writes, and migration of actual personal workbooks are not verified in this package. Direct spreadsheet edits cannot be locked by Apps Script. Bulk-paste history may lack old values. Sunday is an optional carryover view/dialog rather than a full independent timed session. Wednesday shares a day-level timer/status. Full context-aware graph redesign, dedicated end-of-season review and a multi-user authorization model are not complete. Full reads and fingerprints can still grow with historical seasons. This is a release candidate, not production certification.
