# Data model

The workbook is the canonical data store. The demo generator creates a 16-week season with actuals blank. `setupV74` creates the additive backend and adjustment tabs.

## Programme tabs

`Week 01` through `Week 16` (later seasons use `Season 02 - Week 01`, etc.). Each week contains five day headers of the form `DAY 1 · MONDAY — Upper A` with status in column F. Statuses: `Not started`, `Complete`, `Modified`, `Skipped`; `Rest` is derived for pre-race rest headers. Programme days are Monday, Tuesday, Wednesday, Friday, Saturday.

| Section | Columns A–F |
|---|---|
| Strength | Exercise, Set, Target reps, Actual reps, Load (lb), RIR |
| Easy run | Run, Target, Actual, Time, RPE, blank |
| Conditioning | Step, Target, Actual, Time, Load / RPE, blank |

The easy-run movement name is `Wednesday easy run`. HYROX-style station names must match the schema parser. `Bodyweight` contains Week, Weight (lb), Change vs Week 1 (lb), Notes, with 16 week labels. `Reference` can supply expected session durations. See `src/DemoSetup.gs` for a complete minimal layout.

## Storage tabs

| Tab | Key and role |
|---|---|
| HYROX V3 Session Data | `sheetID:day`; JSON for manual checks, timers and adaptive/session metadata |
| HYROX V3 Requests | Request ID, hash, timestamp; receipt ledger |
| HYROX Session Log | `sheetID:day`; status, UTC start/finish, duration, optional workout date |
| Exercise Library | Exercise, mode, default target, starting guidance, cue |
| Exercise Alternatives | Original movement, alternative, result type, optional target override, quality |
| Exercise Swaps | Original slot key; destination, performed movement, actuals, completion and timestamp |
| Carryover Exercises | Original slot key or `extra:` key; later destination and separate actuals |
| Swap Preferences | Remembered original/replacement pairs |
| Session Modifications | Session or exercise key; reason(s), severity, progression, notes, readiness |
| Movement Restrictions | Movement key; active flag and notes |
| Season Goals | Season; realistic %, acceptable %, start Monday. Ideal is fixed at 100%. |
| Change History | Timestamp, source, tab, record/range, before/after |
| Substitution Results | Formula-derived view of swaps |

## Identity and accounting rules

Do not change original slot IDs, source row identities or reorder programme rows once data exists. Carryovers preserve the origin identity and actual destination. An original slot can receive at most one programme credit from original performance, a valid replacement or an eligible completed carryover. Extra repetitions contribute physical volume without inflating completion. Sunday makeup does not increase the original programmed-session denominator. Original and adjusted adherence are different measures. `Season Goals` start Monday determines calendar eligibility.

Write actual values only when performed; a zero added load is valid for bodyweight movements. Numeric and timing inputs must match their mode. Checkmarks and source identity matter. Direct manual edits and app edits should converge after successful synchronization, but not all bulk edits have recoverable previous values.

The weekly weigh-in uses the existing Bodyweight tab column B on its verified week row. No new worksheet or column is added. Photography packs contain only image data and source credits, stored locally or in Index; they are separate from the workbook and from exercise recovery drafts.
