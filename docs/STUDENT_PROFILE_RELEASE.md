# Six-step student profile — completion report

Completed 29 October 2026 in the existing MashRoute working tree. This replaces the earlier seven-step student form. The previous platform upgrade and unrelated `.claude/settings.local.json` edits are preserved. Production databases, deployments and real outbound messages were not used.

## Delivered steps

| Step | Implemented behaviour |
| --- | --- |
| **1. Source and Ownership** | Full Name, optional Relation with the Company, Email, Phone Number, Source and Assigned Staff in the requested order. Exact Staff / Agent / Referral Partner / Partner values; no relationship default or effect on accounts, roles, agency ownership or permissions. Existing source-agent selection and administrator ownership rules remain. Email/phone share canonical state with step 3. |
| **2. Identity & Information** | Separate Given Name and Surname without overwriting Full Name; optional surname; searchable nationality and passport issuing country; date-only birth/issue/expiry validation; future birth/issue dates rejected; expiry follows issue. Expired passports remain visible with a warning and the application submission restriction. Tenant-scoped passport matching ignores case, spaces and punctuation while retaining display text. Renewal updates the same student and retains the previous number. |
| **3. Contact & Guardian Information** | Separate student and optional guardian/sponsor contacts, including distinct WhatsApp numbers, international phone validation, four structured addresses and all three persistent inheritance checkboxes. Guardian/sponsor names and existing emergency/contact data remain available. |
| **4. Academic Records** | Exact eight study levels, institution and searchable country, original grade, CGPA 4.00 / GPA 5.00 scales and completion year. Numeric bounds, precision and non-future years are checked; letter/subject grades remain unscaled. Add, readable cards, Add Another Record, edit and archive use stable IDs and retry keys. Exact duplicates produce a warning. Evidence can be attached to a qualification. |
| **5. English Proficiency Qualification** | Multiple IELTS, PTE, TOEFL, Duolingo, MOI, None and Other records. Online / Physical modes, publication/expiry dates, scores, pending/available status, component scores and test reference. Pending fields may be unknown. MOI/None clear and hide test-specific details. A change of test type creates a separate record, retaining the previous result and files. The user explicitly selects the current profile result. |
| **6. Documents & Review** | Four required groups, repeatable academic files, image-only passport photos, multipage PDF passport scans, selected-result English upload and optional Health Declaration. Accessible additional-document modal supports all five requested categories, repeated types, title, notes and authorized application association. Progress, errors/retry, private preview/download, replacement, archive, previous versions and review history are supported. Final review covers every requested section with working Edit/missing-requirement links. |

Save Draft, Back, Next, Complete Profile and Save & Open Profile are connected to the backend. Unfinished academic/English editor contents are included in saved drafts and restored after reload. Completion requires those edits to be added or cancelled. Validation and failed requests retain inputs. Loading responses are cancelled logically when stale, and controls are protected during saves/uploads. The shared app shell now uses an accessible mobile navigation drawer so the form occupies the screen width.

Study and Funding is absent from form steps, form validation, completion and final review. Historical columns/JSON remain in the database. University, programme and intake selection remain in the application workflow.

## Address behaviour

`Student.addresses` stores country/region/city identifiers and display names, detailed address, optional postcode and preserved legacy text. `Student.addressLinks` allows only student-current → student-permanent, student-current → guardian-current, and guardian-current → guardian-permanent. The server resolves these links in order. Unchecking copies the currently resolved value and makes the destination independent. Contacts are never copied by an address link.

Country changes clear incompatible region/city selections, and region changes clear incompatible cities. Lookup IDs are validated against the selected parent. Country-specific area labels, countries without an administrative area and explicit manual region/city entry are supported. Unknown legacy country/address strings are retained without guessed identifiers. The existing flat address fields are updated as compatibility projections when structured addresses are saved, so established exports and application checks see the current address.

Location data comes from the server-side `@countrystatecity/countries` package, pinned in the lockfile at 3.0.0. No location API account or key is required. Attribution is shown in the contact form: [Countries States Cities Database](https://github.com/dr5hn/countries-states-cities-database), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Data stays on the backend instead of entering the browser bundle. `libphonenumber-js` 1.13.15 supplies international phone validation.

## Completion and evidence rules

Profile completion is separate from university application readiness and file acceptance. Full Name, Source and uploaded Passport Information Page, Full Passport Scan, Passport Photo and Academic Documents are the profile gate. Inactive, deleted, failed, pending or rejected uploads do not satisfy it. Existing certificate/transcript categories also satisfy the general academic group; application-specific requirements remain separate.

MOI requires evidence for that MOI record. An available normal test result requires evidence for that selected result; a pending result's certificate is optional. None, or no selected result, creates no missing-English-document issue. Files attached to a previous result cannot silently fulfil a different result. Existing files are retained when the selected qualification changes. Health Declaration uses one canonical `HEALTH_DECLARATION` type through both upload routes and is displayed once in the document categories.

Built-in score validation follows the published [IELTS scale](https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail), [PTE scale](https://www.pearsonpte.com/pte-academic/scoring/) and [Duolingo scale](https://englishtest-static.duolingo.com/media/resources/GPN%20DET%20Scoring%20Guide.pdf). TOEFL explicitly distinguishes the original 0–120 scale and [ETS's 1–6 half-point scale](https://www.eu.ets.org/toefl/test-takers/ibt/scores/understand-scores.html); it does not convert them. Expiry is derived from each recorded expiry date, without inventing validity periods. Universities still control accepted tests and minimums. `OTHER` supports a recorded non-negative numeric score; an organization-specific range can be configured at `Tenant.settings.englishScoreScales.OTHER` with `min`, `max`, `step` and optional `componentMax`.

## Models and API

The existing models were extended:

- **Student:** relationship enum, separate names, nationality code, date-only birth date, structured/linked addresses, guardian contact JSON, selected English result, completion timestamp, creation retry key and legacy metadata.
- **Qualification:** country code, request key, archive timestamp and original grading metadata.
- **EnglishAttempt:** request key, archive timestamp, mode, publication date, date-only expiry, score scale and legacy metadata.
- **Document:** optional title, qualification/result association and upload retry key. Existing private storage, versions and retained bytes remain in use.
- **ApplicationDocumentReview:** optional application association supports append-only master-profile review history in the existing ledger. Global review never satisfies a separate application's acceptance gate. Rejection reasons remain in this private ledger after later verification.

| Endpoint | Purpose |
| --- | --- |
| Existing `POST /students`, `PATCH /students/:id` | Persist the revised profile, with creation retry protection and optimistic revisions. |
| `GET /students/profile-options` | Enumerated choices, score rules and effective upload-size limit. |
| `GET /students/locations` | Country, region and city search, parent filtering and dataset attribution. |
| `GET /students/:id/profile-review` | Authorized current profile, records, documents and actionable completion result. |
| `POST /students/:id/complete` | Revalidate and complete under a serializable transaction; bounded retries handle rolled-back transaction conflicts. |
| Existing `POST /workspace/students/:id/qualifications` and `/english` | Validated, retry-safe record creation/edit. |
| `DELETE /workspace/students/:id/qualifications/:recordId` and `/english/:recordId` | Archive a version-checked record while retaining historical references. |
| Existing document upload, replace, download, review and archive routes | Type-aware files, student/application/education associations, private bytes, independent review and retained versions. |

All record and file endpoints use existing tenant/case ownership checks. Client IDs cannot attach evidence to another student's education or application. Relationship selection is data only. Profile activity records changed field names and record/version IDs instead of contact/passport values. Reviewer permission remains administrator-only; generic status changes cannot grant verification. Local upload fallback now copies successful files to private persistent storage before temporary-file cleanup.

## Migrations and backfills

New migrations, following the existing upgrade history:

1. `20261029070000_six_step_student_profile`: additive fields, relationships, indexes and document types; date conversions preserve original timestamps in legacy JSON before conversion.
2. `20261029080000_document_review_history`: permits master-profile reviews in the existing review ledger.

There are now 19 migrations in the repository. No historical study/funding columns, student/application relationships or submission snapshots are dropped.

Run `backfill-education.js` first, then `backfill-six-step-profile.js`. Both default to a dry run and are resumable/idempotent with `--apply`. Fixed academic results are copied without grade conversions. Recognized old numeric scale labels map to the requested choices, with originals retained. Matching old company relationship text maps to the enum; unmatched values remain available for review. Existing free-text addresses and guardian phone data are retained. Full names are never split. Countries, publication dates and results are never invented. Only existing explicit document references are backfilled into education associations; matching a file's type alone does not infer an association or current English selection.

Production procedure, prepared but **not executed**:

1. Follow the base upgrade release procedure and take a restorable database/private-file backup. Pause writes while applying schema and backfills; confirm the intended production environment separately.
2. Install the locked dependencies, generate Prisma Client, and apply migrations using `npm run prisma:deploy` in `backend`. Existing databases must not run the empty-database bootstrap.
3. Run `node scripts/backfill-education.js` and `node scripts/backfill-six-step-profile.js` as dry runs. Review the counts and legacy mappings, then rerun each with `--apply`. A second profile backfill should report zero students to change.
4. Run the established upgrade reconciliation. Review unmatched relationship/address/grade data and explicitly select current English evidence where appropriate.
5. Build the frontend and restart the backend with the updated generated client. Smoke-test each role, uploads/downloads, draft resume and completion. Keep existing application submission snapshots immutable.

The optional new profile fields support staged rollback of application code, but do not roll back schema by deleting populated columns or new document types. Restore the backup only under a coordinated recovery plan. Keep private storage persistent and backed up; `MAX_FILE_SIZE` remains the configurable per-file limit, capped at the existing 25 MB private-reader ceiling.

## Verification and evidence

- **114 backend tests passed**, with both HTTP integration suites enabled and no skips. This includes the previous platform suite plus new profile unit/API tests for ownership, tenant boundaries, retries, relationships, contact/name/date preservation, passport normalization/renewal, address chains/cascades/manual entry, independent academic edits/archive, score validation, English evidence isolation, required groups, private downloads, review history, replacement and archive.
- **Desktop and mobile Chromium end-to-end flows passed.** The mobile configuration uses an iPhone 13 viewport; this is not a claim of Safari testing. Real local APIs and PostgreSQL were used. The flow includes failed date/grade validation with retained inputs, unfinished-editor draft reload, linked addresses and independent unlinking, canonical email, original Full Name, pending English, MOI/None visibility, mandatory document enforcement, additional-document modal/Escape, authenticated image preview, download, replacement, removal, a real multipage PDF fixture, final completion and reload. No page exceptions or horizontal page overflow were found.
- **Frontend lint and production build passed.** Existing large PDF/chart bundle and upstream Rollup annotation warnings remain non-blocking.
- **Migration preservation rehearsal passed** against a newly created disposable local database populated with pre-migration names, timestamped dates, unknown relationship/address/grade values, evidence references, an application and a submission snapshot. Date backups, original grades/funding, unchanged names, application links and immutable snapshots were asserted. Repeat backfill changed zero students; schema comparison reported no drift.

Reproducible checks:

```sh
# DATABASE_URL must point to the isolated localhost:55439/mashroute_test database.
cd backend
MASHROUTE_INTEGRATION=1 MASHROUTE_PROFILE_INTEGRATION=1 npm test
npm run test:profile-migration
cd ../frontend
npm run lint
npm run build
# Requires the local frontend on 5177 and synthetic API on 3307.
npm run test:student-profile
```

Evidence: [backend tests](qa/student-profile/backend-tests.txt), [browser tests](qa/student-profile/browser-tests.txt), [browser JSON report](qa/student-profile/playwright-results.json), [migration preservation result](qa/student-profile/migration-check.json), [lint](qa/student-profile/lint.txt), [build](qa/student-profile/build.txt).

Screenshots: [desktop contacts](qa/student-profile/desktop-contacts.png), [desktop documents](qa/student-profile/desktop-documents.png), [desktop review](qa/student-profile/desktop-review.png), [mobile contacts](qa/student-profile/mobile-contacts.png), [mobile documents](qa/student-profile/mobile-documents.png), [mobile review](qa/student-profile/mobile-review.png).

## Working local preview

Open [MashRoute](http://localhost:5177). The isolated API runs on port 3307 and PostgreSQL on 55439. Use synthetic admin `admin@mashroute.example` with password `MashRoutePreview!2026`; the existing synthetic staff and agent accounts use the same preview password. These are development-only fixtures. Outbound messaging and the notification worker are disabled for the preview.

Open the tested [desktop profile](http://localhost:5177/students/e1e2bdee-1455-4687-a685-6186e06fc035/edit) or [mobile profile](http://localhost:5177/students/2d29021a-cced-459a-98b0-8335e89baa07/edit). IDs from future browser runs are saved in `docs/qa/student-profile/*-preview.json`.

No new external service is required for address lookup or phone validation. Production private-file storage must retain its existing Drive or persistent-local configuration. Live Google Drive delivery, university acceptance rules, real outbound messaging and production deployment were not exercised by these local tests.
