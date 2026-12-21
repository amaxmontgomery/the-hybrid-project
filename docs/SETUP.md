# Setup and deployment

## Requirements

A Google account with access to Apps Script and Drive, permission to enable the Advanced Sheets service, and a modern browser. The repository uses Apps Script V8. A personal Google account is preferable for the demonstration; some managed Workspace environments restrict Apps Script services. Node.js is optional for offline tests only.

## Install from the Apps Script editor

1. Open <https://script.google.com/> and choose **New project**. Name it `The Hybrid Project - Sample`. This is independent of any personal production deployment.
2. Open the default `Code.gs` file and paste the contents of `src/Code.gs`. Click **+ > Script**, name it `DemoSetup`, and paste `src/DemoSetup.gs`. Click **+ > HTML**, name it `Index`, and paste `src/Index.html`. Apps Script adds `.gs` and `.html` extensions automatically.
3. In Project Settings, enable **Show "appsscript.json" manifest file in editor**, return to Editor, and replace that manifest with `src/appsscript.json`. Alternatively enable the Google Sheets API under **Services > +**, identifier `Sheets`, version v4. The manifest specifies `MYSELF` access and `USER_DEPLOYING` execution; confirm the deployment UI matches. With a standard Cloud project, also enable the Sheets API in that project.
4. Save. Select `createDemoWorkbook` from the function dropdown, then **Run**. Authorize access after reviewing the requested permissions. This creates a fresh workbook, writes a 16-week synthetic programme with blank actuals and stores its ID in the script property `HYBRID_SPREADSHEET_ID`. The execution log includes the new workbook URL. If creation fails partway through, inspect Drive and the execution log; the function does not delete partial workbooks.
5. In **Project Settings > Script properties**, add `HYBRID_ALLOW_LIVE_V74` with the value `YES`. Confirm `HYBRID_SPREADSHEET_ID` points to the newly generated sample, not a personal workbook. There is no hardcoded fallback ID in the public edition.
6. Return to Editor. Run `setupV74` in a new execution. It creates the metadata tabs, adjustment tables, migration backup and installable edit trigger. This can take time; inspect the execution log and resolve any failures before deployment. Do not delete the backup. The demo generator and migration have not yet been run against Google's live services for this public edition.
7. Open the generated workbook. In `Season Goals`, set the `Start Monday` for season 1 to an actual Monday in `YYYY-MM-DD` form. For carryover testing, use the Monday of the current week in America/Chicago. Confirm 90 and 80 as the default targets. The sample deliberately contains no real history.
8. Choose **Deploy > New deployment > Web app**. Set Execute as: **Me**. Set Who has access: **Only myself**. Review and authorize. Open the resulting URL while signed in as the owner.
9. Open Train > Week 01, verify five programmed days and the Wednesday split, and log a test set. Confirm it saves to the new sample workbook. Follow [the manual test checklist](TESTING.md) before relying on the application.

Do not deploy with access set to Anyone, Anyone with a Google account, or the entire domain. The application's server-side operations assume one trusted owner. A public GitHub repository does not require a public web app.

## Configuration and updates

| Script property | Purpose |
|---|---|
| `HYBRID_SPREADSHEET_ID` | Target workbook ID. Stored only in Apps Script, never in Git. |
| `HYBRID_ALLOW_LIVE_V74` | Explicit opt-in to additive migration. `YES` enables setup. |

`createDemoWorkbook` refuses to overwrite an existing configured workbook. To use a different compatible workbook, make a fresh Apps Script project and set its ID explicitly. The setup function assumes exactly 16 named training sheets and a Bodyweight sheet per season; arbitrary Sheets layouts are not supported. See [data model](DATA-MODEL.md). Do not sort or insert rows into existing workout prescriptions after logging without a migration plan.

For an existing compatible installation, export pending drafts and save your code/deployment version before updating. Replace matching files, save, run migration only when needed, and use **Deploy > Manage deployments > Edit > New version**. Keep previous versions and backups. The public edition is for a separate sample project, not a drop-in update to an already-configured private project. For an initialized V7.4 public/demo workbook, V7.5.2 uses the same schema: replace the matching Index.html and Code.gs together and redeploy; do not rerun setup solely for this upgrade. Export any pending recovery drafts first.

## Weekly weigh-in and photography

The weekly weigh-in uses the current season's Start Monday in Season Goals and the existing sixteen Bodyweight rows. It is optional and only disappears after a confirmed weight or an existing valid Sheet value. See [workout photography](PHOTOGRAPHY.md) for the twelve default online photos, optional custom photos, export/embedding, and licensing. No third-party photo binaries are supplied in the initial pack.

### Troubleshooting

- Missing workbook: check `HYBRID_SPREADSHEET_ID` in Script properties and verify access.
- Missing Sheets service: enable Advanced Sheets service / the associated Cloud API.
- Missing adjustment tabs: ensure `setupV74` succeeded. Review logs before retrying.
- No carryover candidates: verify season start Monday, current Central Time deadline, closed source session, and movement restrictions.
- Unconfirmed save: retain/export the draft and retry or review the conflict. Never repeatedly force an overwrite.
- Old frontend: ensure the same deployment version contains matching `Code.gs` and `Index.html`.

Official references: [Web apps](https://developers.google.com/apps-script/guides/web), [Advanced Sheets service](https://developers.google.com/apps-script/advanced/sheets), [Web app manifest access](https://developers.google.com/apps-script/manifest/web-app-api-executable).
