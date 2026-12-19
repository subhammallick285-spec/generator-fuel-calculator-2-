TELECOM SITE MANAGEMENT - FINAL SOURCE CANDIDATE (VERSION 14)

IMPORTANT
- These files are prepared from the code you shared.
- Nothing has been deployed and no live database has been changed.
- Do not upload/deploy this package until we complete the next review and backup.
- Keep your existing ADMIN_KEY secret. Never put it in frontend code.

FILES TO COPY INTO YOUR EXISTING PROJECT
Worker root:
  worker.js

Cloudflare public/ folder:
  index.html
  app.js
  style.css
  telecom-site.js
  admin.html
  telecom-admin.js

Database:
  telecom_site_management_migration.sql

WHAT THIS VERSION ADDS
1. Additive D1 tables for site profiles, correction requests, individual field review and permanent history.
2. New authenticated admin APIs for site profile create/update/list, activate/deactivate, correction queue, field review and history.
3. Public site profile lookup integrated into GET /api/site while preserving the legacy fuel site response.
4. Employee site profile display and a correction form. Employee name and ID are optional.
5. Admin site profile editor, search, deactivate/activate, individual approve/reject controls and history viewer.
6. Existing fuel calculator routes and existing tables are retained.

IMPORTANT LIMITATIONS IN THIS FIRST PASS
- Equipment sections are entered as JSON in the admin editor. A guided equipment form and CSV bulk import are the next UI improvements.
- Battery backup time is not calculated yet because battery voltage, usable discharge percentage, efficiency and load assumptions have not been confirmed.
- DG fuel calculator is shown only when the site has a legacy fuel record. A DG equipment profile by itself does not yet create a legacy fuel-calculator row.
- Excel/PDF exports, charts, dashboard analytics and polished inventory summaries are not included yet.
- The employee correction form supports the main site fields and equipment JSON sections. The server validates field paths and protects official data until admin approval.

NEXT SAFE DEPLOYMENT SEQUENCE (DO NOT SKIP)
1. Back up the current Cloudflare D1 database and download/copy the current project files.
2. Apply telecom_site_management_migration.sql to the EXISTING generator-fuel-db database only after backup.
3. Copy the files to the paths listed above, preserving other existing files such as Admin.js and wrangler.toml.
4. Deploy the Worker.
5. Test one temporary site profile, employee lookup, correction submission, admin approval and rejection, then delete test data through controlled SQL if needed.

TESTS RUN ON THIS PACKAGE
- Node syntax checks passed for worker.js, app.js, telecom-site.js and telecom-admin.js.
- The SQL migration executed successfully in a local SQLite test database with a representative legacy sites table.
- This is not yet a live Cloudflare integration test. Do not assume production deployment success until tested.


VERSION 3 ADMIN IMPROVEMENTS
- Replaced raw equipment JSON textareas with guided fields for battery, rectifier, SMPS, DG and solar.
- Added live calculations for battery bank Ah, rectifier kW, MPPT kW and solar panel kW.
- Battery backup estimate is shown only when voltage, Ah, quantity, site load (kW), usable discharge (%) and efficiency (%) are entered. This is an estimate and depends on the entered engineering values.
- SMPS make must match the rectifier make before a profile can be saved.
- Added active-site network and DG/solar summary metrics.
- Added inventory CSV export (opens in Excel). XLSX/PDF export and bulk import are not included yet.

IMPORTANT
- This is a local source package only. It has not been deployed and no production D1 data has been changed.
- Keep the existing Admin.js and wrangler.toml files in your project; this package does not replace them.
- Back up the production D1 database before applying the additive SQL migration. Do not run the migration until the complete deployment checklist is provided.

VERSION 4 ADMIN IMPROVEMENTS
- Added a downloadable CSV import template for site profiles.
- Added bulk CSV import for up to 500 rows per file (2 MB maximum).
- Import validates required Site ID, Site Name and network type fields, parses optional equipment JSON columns, checks SMPS/rectifier make consistency, and reports row-level failures.
- Existing Site IDs are updated through the existing authenticated site-profile API; new Site IDs are created. Import does not delete or deactivate sites.
- Added a live dashboard total for installed MPPT capacity across active solar sites.
- Inventory export remains CSV (Excel-compatible); native XLSX and PDF exports are not yet included.

CSV TEMPLATE COLUMNS
site_id, site_name, network_type, address, latitude, longitude, landowner_name, landowner_phone, battery_json, rectifier_json, smps_json, dg_json, solar_json
Equipment JSON cells must contain one JSON object, for example: {"make":"Example","capacity_kw":2,"quantity":3}. Leave the cell blank if that equipment is not installed.


VERSION 5 ADMIN IMPROVEMENTS
- Added an inventory print report designed for landscape printing.
- The browser print dialog can save the report as PDF (choose “Save as PDF” as the printer/destination).
- The PDF report includes site ID/name, network, active status, battery, rectifier, SMPS, DG, solar MPPT, MPPT kW and address.
- This uses the browser's built-in print-to-PDF feature; it does not upload inventory data to a third-party service.

VERSION 5 VALIDATION
- Node syntax checks passed for worker.js, app.js, telecom-site.js and telecom-admin.js.
- The duplicate HTML id was corrected: the legacy notification badge retains requestCount, while the Save Requests section uses saveRequestCount. Full browser-level regression testing is still required before production deployment.
- No live deployment or production database changes were made.

VERSION 7 REVIEW FIXES (2026-12-19)
----------------------------------
- Added server-side allowlists and validation for equipment JSON fields. Numeric
  values must be finite and non-negative; quantities/counts must be whole
  numbers; battery discharge/efficiency percentages cannot exceed 100.
- Enforced the SMPS-make/rectifier-make match on the server, including when an
  employee correction is reviewed. Browser-side validation alone is not trusted.
- Changed correction approval so the site-profile update, field decision,
  permanent history insert, and parent-request status update are submitted in a
  single D1 batch rather than updating the official profile separately first.
- Delayed inventory CSV object-URL cleanup to avoid revoking it before the
  browser has started the download.

Version 8 has passed JavaScript syntax checks, migration compatibility checks,
static route/validation checks, and ZIP integrity checks. It has NOT yet passed
real browser end-to-end testing or production deployment testing. Do not deploy
until the final regression checklist and backup/deployment instructions are
completed.


Version 8 compatibility fix:
- Deactivating a telecom site profile no longer blocks an existing legacy DG fuel-calculator record for the same Site ID. The inactive profile is hidden from employee lookup, while the old fuel record remains available. If the site has no legacy fuel record, an inactive profile still returns the inactive/not-found response.
- This is a code-level compatibility fix only; it has not been deployed to the production Worker or D1 database.


VERSION 9 REVIEW FIX (2026-12-19)
--------------------------------
- Correction review now claims a pending field before applying an approved
  value. Profile updates, audit-history insertion, and parent-request status
  updates are conditional on that review claim. This prevents duplicate or
  stale admin actions from applying the same correction twice.
- This is a source-level concurrency safeguard; concurrent production behavior
  still requires a Cloudflare D1 integration test before release.


VERSION 10 REVIEW FIX (2026-12-19)
---------------------------------
- Hardened the correction-review claim with a unique per-attempt token.
  Conditional profile updates, audit-history insertion and parent-request
  updates now match that token rather than relying on a timestamp that could
  theoretically collide when two reviews arrive within the same millisecond.
- The human reviewer label in permanent history remains "admin"; the unique
  token is used only internally to identify the winning review attempt.
- Source-level fix only; concurrent Cloudflare D1 behavior still needs a live
  integration test before production release.

VERSION 11 REVIEW FIX (2026-12-19)
---------------------------------
- Added one shared server-side validator for employee correction values. It now
  enforces site-name required/length rules, network enum values, latitude and
  longitude numeric ranges, and text-only bounded address/landowner fields.
- The same validator runs again at approval time, so stale or malformed stored
  proposals cannot bypass the checks before changing the official profile.
- Geographic values are normalized to numbers before storage; text fields are
  normalized consistently with admin profile saves.
- This is a source-level validation improvement. Browser end-to-end and live
  Cloudflare D1 testing are still outstanding; production was not modified.


VERSION 12 REVIEW FIX (2026-12-19)
---------------------------------
- Correction approval now compares the current official field value with the
  old value captured when the employee submitted the request.
- If the field has changed in the meantime (for example, through an admin edit
  or another approved correction), approval returns HTTP 409 rather than
  overwriting newer official data with a stale proposal.
- This conflict check runs before the atomic review batch. Browser end-to-end
  and live Cloudflare D1 concurrency testing remain outstanding.


VERSION 13 REVIEW FIX (2026-12-19)
---------------------------------
- Moved stale-value protection into the same conditional D1 batch statement
  that claims an employee correction field for approval. This closes a race
  where two separate correction requests for the same field could both read
  the same old value before either approval wrote the new value.
- Approval now claims the field only if the stored official value still
  matches the exact database value read for the review. The existing token-
  gated profile update and audit-history statements then run only for the
  winning claim. Rejections remain independent of profile-value comparison.
- The check is implemented in source SQL; real concurrent Cloudflare D1
  behavior still needs an integration test. Browser end-to-end testing also
  remains outstanding. Production was not modified.

VERSION 14 FINAL SOURCE REVIEW (2026-12-19)
------------------------------------------
- Employee site lookup now clears the previously displayed telecom profile
  before starting a new lookup. This prevents details from the previous Site
  ID remaining visible when the next lookup is legacy-only, inactive, missing,
  or otherwise has no active telecom profile.
- Employee correction fields now start blank rather than pre-filling the
  current site name. This prevents an untouched form from submitting a false
  site-name correction. The form explains that current values are visible
  above and only proposed changes should be entered.
- This package has passed source syntax, HTML ID, migration, SQL scenario and
  archive checks. Automated browser navigation was blocked by the execution
  environment, and no live Cloudflare D1/Worker integration test was possible.
  Therefore this is the final reviewed source candidate, not a verified live
  production release. Do not deploy without taking a production backup and
  completing the short manual acceptance checklist.

FINAL ACCEPTANCE CHECKLIST BEFORE PRODUCTION
--------------------------------------------
1. Back up the current Worker project and export the production D1 database.
2. Confirm the backup can be downloaded and retained outside this folder.
3. Apply telecom_site_management_migration.sql to the existing
   generator-fuel-db database. Do not drop or recreate readings, save_requests,
   or sites.
4. Copy worker.js to the Worker root. Copy index.html, app.js, style.css,
   telecom-site.js, admin.html and telecom-admin.js into public/.
5. Preserve the existing /Admin.js file, wrangler.toml, ADMIN_KEY secret and
   all existing Worker bindings. This package intentionally does not replace
   those files.
6. Deploy the Worker only after the migration and file backup are confirmed.
7. Smoke-test a temporary profile: create a site, employee lookup, correction
   submission, approve one field, reject another, inspect history, deactivate
   the profile, and verify the legacy fuel record remains accessible.
8. Test existing fuel calculator calculations, save requests, admin approvals,
   readings and history using a known non-production test site.
9. Test CSV template download, import with one valid and one invalid row,
   inventory CSV export, and Print / Save as PDF.
10. Remove test data only after confirming it is isolated and no real site data
    was overwritten. Keep the database backup until the release is accepted.

RELEASE STATUS
--------------
The source package and local schema/SQL checks are complete. Browser acceptance
and live Cloudflare D1/Worker checks require access to the deployed environment
and an authorized operator. They cannot be certified from this offline source
review. Treat this as a release candidate pending that checklist, not as an
already deployed or production-certified release.
