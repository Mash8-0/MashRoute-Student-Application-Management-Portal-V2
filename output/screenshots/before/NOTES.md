# MashRoute V2 — Before-State UI Notes

Captured: 2026-11-12  
Dev server: http://localhost:5173 (Vite v7.3.7)  
Backend: port 3000 — **could not start** (`server.js` requires `./config/logger` which is missing; likely needs `npm install` or build step in backend/src/config/).

---

## Landing (public/Landing.jsx)

**Structure:**
- Full-page public marketing site (`min-h-dvh bg-background text-foreground`)
- `<SiteHeader>` — fixed top nav with Wordmark and anchor links (workflow, teams, features, contact) + Sign-in CTA
- **Hero section** (`home-story`):
  - Left: headline "Manage student applications from first enquiry to arrival.", lede, two CTAs (Register agency / Explore workflow), proof bullets (One shared case, Clear next actions, Private by design), scroll cue "Follow Aisha's journey"
  - Right (sticky): `<JourneyDemo>` — animated 4-stage preview card
  - Below hero: 4 chapter articles (Application → Offer → EMGS/Fees → Arrival) with IntersectionObserver-driven active state
- **Teams section** (`#teams`): 3-card grid — Counsellors, Admins, Agents
- **Features section** (`#features`): 6-item icon grid — Student applications, EMGS/visa/arrival stages, Documents, Offer letters/LOE, Payments/invoices, Agency branding
- **Contact section** (`#contact`): CTA panel + email/phone/office from env vars
- **Footer**: Wordmark, nav links (Sign in, Register, section anchors), copyright

Tech: `useStaticMotion`, `useCallback/useEffect/useRef`, `IntersectionObserver` for scroll-spy, `window.history.pushState` for hash routing.

---

## Login (auth/Login.jsx)

**Structure:**
- Wrapped in `<AuthLayout>` (assumed — renders into `div.space-y-6`)
- Heading: "Sign in" + sub-text "Use your MashRoute email and password."
- Offline banner (`WifiOff` icon, amber)
- Password-reset-success banner (emerald)
- Session-expired banner (muted)
- Form fields: Email (email input, autocomplete), Password (PasswordInput with reveal toggle + "Forgot password?" link)
- Failure alert (role="alert", red): context-aware messages for network/credentials/blocked/rate/server errors, with inline "Try again" button
- Submit: full-width button with loading state
- Footer: "New to MashRoute? Register your agency" link

Tech: `react-hook-form` + `zod`, `useOnlineStatus`, `useAuthStore` (Zustand), `roleHome` redirect if already authenticated.

---

## Dashboard (tenant-admin/Dashboard.jsx)

**Structure:**
- `<PageHeader>` with CompanyBrand logo, greeting + name, "Updated X ago" description, Refresh + New student + New application actions
- **Pipeline card** (full width): `<Pipeline>` — applications by status with gradient route visualization
- **2-column grid** (lg:2fr 1fr): `<AttentionQueue>` (wide) + `<UpcomingDeadlines>` (narrow)
- **Finance snapshot**: `<FinanceSnapshot>` (role-aware, hidden for some roles)
- **Applications over time** chart: Recharts `<AreaChart>` with 6-month monthly data, gradient fill, muted theme

Tech: 4 parallel `useScopedQuery` calls (dashboard, attention, deadlines, finance), `useReducedMotion`, `CHART_COLORS` theme token.

---

## Finance (shared/Finance.jsx)

**Structure:**
- Role-keyed remount (`key={tenantId:userId:role}`)
- Scrollable `<TabStrip>` nav with IntersectionObserver-based edge-fade masking and `SlidingTabIndicator`
- Tabs defined in `finance/tabs.js` — slugs: overview, claims, expenses, accounts, reports (COMPANY_SECTIONS)
- Role-conditional panels:
  - TENANT_ADMIN/STAFF see: `<CompanyFinance>`, `<ClaimRegister>`, expenses section, `<PaymentAccountsSettings>`, reports
  - REGISTERED_AGENT sees: `<MyEarnings>`
- Each panel is a URL-search-driven section (`?tab=overview` etc.)
- Also mounts: `<AccountDocuments>`, `<EntitlementsPanel>`, `<InvoicesPanel>`

---

## StudentDetail (shared/StudentDetail.jsx)

**Structure:**
- 8 tab sections via `<SectionTabs>` (URL `?tab=`):
  1. Overview — `<WorkspaceOverview>`
  2. Profile — `<StudentProfilePanel>`
  3. Education and English — `<EducationEditor>`
  4. Applications — application list for this student
  5. Documents — `<DocumentUploadSection>` / profile docs
  6. Payment — `<EmgsPaymentCard>` + `<ApplicationPaymentSections>`
  7. Communication — `<StudentCommunication>`
  8. Activity — activity log
- `<StudentHeader>` — identity, status badge, Delete button (soft-delete with confirm dialog, admin-restorable)
- Delete dialog: "Their applications and documents leave the active lists. An administrator can restore them later from Restore."
- Workflow file fields tracked: offerLetterUrl, paymentProofUrl, emgsApprovalUrl, evalApprovalUrl, evisaUrl, flightTicketUrl, tuitionProofUrl

---

## Applications (shared/Applications.jsx)

**Structure:**
- `<PageHeader>` with New application button (for TENANT_ADMIN/STAFF/REGISTERED_AGENT/SUPER_ADMIN)
- Search bar (debounced 300ms, synced to URL `?q=`) + Stage filter Select + pagination
- Application list rows: student name, passport, reference, university, program, intake, stage badge, priority pill (HIGH/URGENT)
- Empty states: "No applications yet" vs "No matches" (distinct messaging)
- Live update listeners: `mashroute:statusChanged` and `mashroute:applicationCreated` custom events
- Pagination: PAGE_SIZE=15, previous/next controls

---

## Other Key Pages Found

| Path | Purpose |
|------|---------|
| `auth/ForgotPassword.jsx` | Password reset request |
| `auth/ResetPassword.jsx` | Reset confirmation |
| `public/CompanySignup.jsx` | Agency self-registration |
| `public/PendingApproval.jsx` | Awaiting super-admin approval |
| `public/RejectedAccount.jsx` | Rejected company account |
| `shared/ApplicationDetail.jsx` | Single application workspace |
| `shared/ApplicationForm.jsx` | Create/edit application |
| `shared/Analytics.jsx` | Analytics/reports page |
| `shared/Communications.jsx` | Comms centre |
| `shared/IntakeManagement.jsx` | Intake scheduling |
| `shared/Students.jsx` | Student list |
| `shared/StudentForm.jsx` | Create/edit student |
| `shared/Tasks.jsx` | Task management |
| `shared/Universities.jsx` | University list |
| `shared/UniversityDetail.jsx` | University detail |
| `shared/Users.jsx` | User management |
| `shared/Agents.jsx` | Agent management |
| `shared/Settings.jsx` | Tenant settings |
| `shared/Restore.jsx` | Soft-delete restore |
| `super-admin/SuperDashboard.jsx` | Platform operator dashboard |
| `super-admin/Tenants.jsx` | Tenant list |
| `super-admin/TenantDetail.jsx` | Tenant detail |
| `super-admin/CompanyApprovals.jsx` | Approve/reject registrations |
| `super-admin/ActivityLog.jsx` | Platform activity log |
| `agent/AgentCommissionDashboard.jsx` | Agent personal earnings |
