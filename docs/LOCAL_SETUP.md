# Local development

Use Node 20.19+ or 22.12+ and PostgreSQL 16. Install dependencies with `npm ci` in both `backend` and `frontend`.

This workspace is configured with an isolated Docker database named `mashroute-local-db`, exposed only on `127.0.0.1:55439`, with persistent data in the `mashroute-local-data` volume. Start Docker Desktop, then run:

```sh
docker start mashroute-local-db
./start.sh
```

Keep the terminal open; Ctrl+C stops both servers. Open http://localhost:5173. The API runs on http://localhost:3001. Local configuration is in ignored `backend/.env` and `frontend/.env` files.

Synthetic preview account: `admin@mashroute.example`, password `MashRoutePreview!2026`. Staff and agent accounts use `staff@mashroute.example` and `agent@mashroute.example` with the same password. These accounts are for local development only. The super administrator account and password are configured in `backend/.env`.

`start.sh` checks dependencies, port availability, database connectivity, and server readiness. Logs are written to `/tmp/mashroute-backend.log` and `/tmp/mashroute-frontend.log`. To stop servers launched by this script:

```sh
kill $(cat /tmp/mashroute-pids.txt)
```

The local database has already been bootstrapped and migrated. Do not bootstrap it again. Apply future migrations from `backend` using `npm run prisma:deploy`.

## Verification

```sh
cd backend
MASHROUTE_INTEGRATION=1 MASHROUTE_PROFILE_INTEGRATION=1 node -r dotenv/config --test --test-concurrency=1
cd ../frontend
npm run lint
npm run build
npm run test:student-profile
npm run test:experience
npm run test:applications
npx playwright test --config playwright.finance.config.js
```

Integration and browser tests write synthetic records into the disposable local database. Browser tests use ports 5173 and 3001 by default; override with `PLAYWRIGHT_BASE_URL` and `PLAYWRIGHT_API_URL`.

Email, WhatsApp and Google Drive require operator configuration; the historical Cloudinary read adapter remains available. Local uploads are enabled; outbound messaging and notification workers are disabled in this preview.

The application lifecycle is Submit application → Tenant admin review and acceptance → Send to university → Offer letter → EMGS payment → EMGS processing → Visa and arrival → EMGS after arrival → Completed. The Process screen shows the current task and who is responsible. New applications can be submitted immediately or saved as drafts. Saved university checklists are optional; selected rules are still enforced when the admin accepts the application.

Accepting an application, marking it sent to university, starting EMGS, and confirming university registration are simple admin actions. They record the actor and timestamp automatically; extra attachments, references, channels and dates are not required. EMGS progress asks only for the milestone and an optional note. Supplied attachments from older clients are still checked for application ownership. Submission snapshots retain historical files, and the nullable attachment/reference migration preserves existing records.

Offer letters upload and save in one action; a failed stage save reuses the uploaded letter. Payment proofs and visa/arrival documents remain part of their actual workflows. Recording university submission immediately opens the offer-letter step. Invoice issuance records the invoice without starting EMGS tracking; the admin starts processing separately. The guided arrival flow continues into post-arrival EMGS updates. Tuition prerequisites use verified ledger allocations when present, with compatibility for older verified tuition records.

The browser suite covers draft creation/editing, submission and admin confirmation, all lifecycle stages, payment/document access, sequential arrival confirmation, completion, errors, responsive layouts and reduced motion. The backend integration suite covers role boundaries, submissions without checklist setup, evidence, fees, arrival prerequisites and history. Run `node --test tests/application-flow.test.js` from `frontend` for the lifecycle mapping test.


The header’s **I Want To** menu contains the available application actions. Admins can choose **Update status** to return to any earlier step, skip ahead, or reopen a completed or rejected application. The controls close after saving or cancelling. The `workflowStage` column stores the current position separately from retained offer letters, EMGS submission records, registration records and payment verification. Apply `20261103100000_admin_workflow_position` and regenerate Prisma when upgrading. Existing records without a position continue to use their derived workflow until updated.

The admin-only `POST /workspace/applications/:id/workflow-stage` endpoint checks tenant scope and the current admission version. It records the change in Activity and Status History and updates the follow-up task. Choosing a step does not verify payments or create document uploads. EMGS progress accepts every listed milestone, including backward corrections and reopening from 100%. The normal action buttons still provide the guided workflow with its document/payment checks.

The Process page includes the vertical application timeline, actual saved offer/payment checks, and an animated circular EMGS progress display with all ten milestones. Animations respect reduced-motion preferences. Browser coverage includes desktop/mobile admin corrections, reload persistence, failed-save recovery, and staff/agent visibility; backend coverage includes every selectable stage, cross-tenant access, stale changes and preserved records.
