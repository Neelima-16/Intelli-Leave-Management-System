# Intelli Leave Management System — Complete Frontend Architecture & Technical Documentation

> **Institution:** DVR & Dr. HS MIC College of Technology (Autonomous)  
> **Project Scope:** Final-Year B.Tech Web Application — Client-Side Single-Page Application (CSE III-Year Dataset & Multi-Role Workflow)  
> **Documentation Version:** Synchronized with Vite 8.4.4 build, Sem V & Sem VI timetables, 6-day CL + 8-day SCL balance engines, UI design system, and motion architecture (`Dec 2026`).

---

## 1. Executive Summary

The **Intelli Leave Management System** is a role-based institutional frontend portal built to digitize faculty leave requests, conflict-free class cover coordination, departmental timetable administration, HOD verification, and Principal final sanctioning for **DVR & Dr. HS MIC College of Technology (Autonomous)**.

Implemented in **React 18**, **React Router v7**, and **Vite 8.4.4**, the application separates concerns across three distinct user roles (**Faculty**, dual-role **HOD · Teaching Faculty**, and **Principal**) alongside public landing and team recognition routes, all backed by a centralized in-browser persistence engine (`localStorage` / `sessionStorage`) and institutional demonstration datasets.

### Highlights of Current Implementation
- **Public Showcase & Contributors (`/`, `/developers`):** Centered MIC campus hero, institutional metrics, tabbed module explorer, carousel workflow guide, helpdesk contact form, and a Team Recognition page (`/developers`).
- **Role-Based Authentication & Web Crypto OTP Reset (`/login`, `/forgot-password`, `/reset-password`):** Automatic role derivation from account records, salted SHA-256 password overrides, account creation/soft-delete sync, and browser `crypto.getRandomValues` 6-digit OTP reset flow.
- **Semester Leave Quota Engines (`6-day CL` & `8-day SCL`):** Dedicated live trackers on Faculty Dashboard ([`SemesterLeaveBalancePanel.jsx`](../src/components/dashboard/SemesterLeaveBalancePanel.jsx)), Apply Leave, and HOD/Principal application review ([`ClEntitlementSummaryPanel.jsx`](../src/components/dashboard/ClEntitlementSummaryPanel.jsx)).
- **3-Tier Conflict-Free Cover & Timetable Coupling:** Semester-scoped lookup (`5th` vs. `6th Semester`) across `402` seeded timetable entries, ranked substitute recommendations, `100%` class-cover submission gating, and dynamic SheetJS `.xlsx`/`.xls` import/export.
- **Accessible Design System & Motion:** Dual Dark (`#0F172A`/`#1E293B`) and Light themes toggled via View Transitions ink wipe, collapsible flush-left persistent sidebar (`SidebarMotionContext` Web Animations API glider), native top-layer `<dialog>` modals, and GPU-composited micro-interactions.

---

## 2. System Architecture Diagrams

### 2.1 Layered Frontend SPA Architecture

![Intelli Leave Management — Frontend SPA Architecture](./images/system-architecture.jpg)

1. **Entry (`index.html`, `src/main.jsx`, `src/App.jsx`):** Inline script in `index.html` restores `html.dark`/`html.light` before first paint to prevent Flash of Unstyled Content (FOUC), then mounts `ThemeProvider -> ToastProvider -> AuthProvider -> LeaveManagementProvider -> BrowserRouter`.
2. **Routing & Guarding (`RouteMotion` + `ProtectedRoute`):** Public routes (`/`, `/developers`, `/login`, `/forgot-password`, `/reset-password`) render directly; `/faculty/*`, `/hod/*`, and `/principal/*` branch through `ProtectedRoute` into portal route groups (`FacultyPortalRoutes`, `HodPortalRoutes`, `PrincipalPortalRoutes`).
3. **UI & Business Layer:** Shared `DashboardShell` chrome, reusable interactive widgets/modals, domain engines (`leaveHelpers.js`, `timetableHelpers.js`, `otpHelpers.js`, `passwordResetHelpers.js`), and on-demand dynamic `import('xlsx')`.
4. **Client Persistence:** Coordinated storage keys across `localStorage` and `sessionStorage`.

---

### 2.2 End-to-End Leave, Class-Cover & Two-Tier Approval Pipeline

![End-to-End Leave, Class-Cover & Two-Tier Approval Workflow](./images/leave-workflow-pipeline.jpg)

1. **Application Creation:** Faculty creates single-day or multi-day leave drafts selecting `Casual Leave` (`6d` CL limit with excess salary-deduction acknowledgement), `Special Casual Leave` (`8d` SCL tracking balance without blocking or salary deduction), or `Leave with Salary Deduction`.
2. **Timetable Slot Extraction:** Queries active timetable schedules (strictly scoped by inferred/selected semester `5th Semester` vs `6th Semester`) across the selected date range.
3. **3-Tier Substitute Engine:** Filters same-department colleagues with zero timetable overlap and zero existing accepted cover locks, ranking **Priority 1 – Same Section**, **Priority 2 – Same Subject**, and **Priority 3 – Other Available CSE Faculty**.
4. **100% Class-Cover Gate:** Submission remains locked until all affected classes achieve `Accepted` peer cover status (or `0` affected classes).
5. **HOD Review & Independent Self-Leave Bypass:** HOD verifies live cover integrity against current timetables before selecting `Approve & Forward to Principal`, `Return for Modification`, or `Reject`. Self-applications by a Teaching HOD set `requiresIndependentReview = true` and bypass HOD self-approval straight to the Principal queue (`Awaiting Independent Review`).
6. **Principal Final Sanction:** Final `Approved by Principal`, `Returned for Modification`, or `Rejected by Principal` updates live 6d CL / 8d SCL snapshots, appends `approvalHistory`, and notifies both Faculty and HOD.

---

### 2.3 Client State Store, RBAC & Persistence Model

![Client State Store, RBAC & Persistence Model](./images/client-state-rbac-model.jpg)

---

## 3. Technology Stack & Build Configuration

Verified directly from [`package.json`](../package.json), [`index.html`](../index.html), and [`vite.config.js`](../vite.config.js):

| Layer | Technology / Dependency | Version / Config | Purpose |
| :--- | :--- | :--- | :--- |
| **UI Runtime** | `react`, `react-dom` | `^18.3.1` | Component UI tree, hooks, `flushSync`, portals/contexts |
| **Client Routing** | `react-router-dom` | `^7.1.5` | SPA routing, `<NavLink>` active states, portal sub-routers |
| **Icons** | `lucide-react` | `^0.475.0` | Crisp SVG institutional & dashboard iconography (`icons-vendor` chunk) |
| **Excel Processing** | `xlsx` (SheetJS) | `^0.18.5` | Lazy dynamically imported (`await import('xlsx')`) `.xlsx`/`.xls` parsing & export (`xlsx-vendor` chunk) |
| **Build Tool & Dev Server** | `vite`, `@vitejs/plugin-react` | `^8.4.4`, `^6.3.1` | HMR dev server on `0.0.0.0:5173` (`host: true`, `strictPort: true`), preview on `4173`, Rolldown bundler |
| **Styling & Motion** | Custom CSS Properties + WAAPI | `variables.css`, `global.css`, `interactions.css` | Dual themes, superellipse corner hints, View Transitions, Web Animations API |
| **Typography** | Google Fonts (`Inter`, `Playfair Display`) | Loaded in `index.html` | Sans-serif UI metrics & tabular numbers paired with editorial headings |

### Vite Chunk-Splitting Strategy (`vite.config.js`)
Rolldown groups stable dependencies separately from route bundles:
- `react-vendor`: `react`, `react-dom`, `react-router`, `react-router-dom`
- `icons-vendor`: `lucide-react`
- `xlsx-vendor`: `xlsx` (excluded from initial entry preload; loaded only when downloading a template or uploading an Excel timetable)
- Portal chunks: `FacultyPortalRoutes`, `HodPortalRoutes`, and `PrincipalPortalRoutes` (`createLazyRoutes` in `src/utils/portalPrefetch.js`), keeping in-portal sidebar navigation synchronous with zero `<Suspense>` flashes while idle-prefetching companion portals for dual-role HOD+Faculty accounts.

---

## 4. Complete Project Folder Structure

```text
Intelli leave Management/
├── index.html                                  # Dark/light FOUC bootstrapper, viewport & meta tags, Google Fonts
├── package.json                                # React 18, Router v7, SheetJS, Lucide, Vite 8 scripts (vite --host)
├── vite.config.js                              # Host networking (:5173), preview (:4173), Rolldown code-splitting groups
├── README.md                                   # Quick overview, demo credentials & run commands
├── docs/
│   ├── FRONTEND_DOCUMENTATION.md               # This architectural & technical reference
│   ├── Intelli_Leave_Frontend_QA_Guide.pdf     # QA walkthrough reference
│   └── images/                                 # Generated dark-slate PNG/JPG architecture diagrams
│       ├── system-architecture.jpg
│       ├── leave-workflow-pipeline.jpg
│       └── client-state-rbac-model.jpg
├── public/
│   ├── mic-campus.jpg                          # MIC College campus backdrop (Hero & DashboardShell)
│   └── mic-logo.png                            # Official MIC College crest emblem
└── src/
    ├── main.jsx                                # React root mounting CSS layers + <App />
    ├── App.jsx                                 # Root provider tree, <RouteMotion> + skeleton RouteFallback, top-level routes
    ├── portals/
    │   ├── FacultyPortalRoutes.jsx             # Synchronous portal sub-routes for /faculty/*
    │   ├── HodPortalRoutes.jsx                 # Synchronous portal sub-routes for /hod/*
    │   └── PrincipalPortalRoutes.jsx           # Synchronous portal sub-routes for /principal/*
    ├── styles/
    │   ├── variables.css                       # Dark (#0F172A/#1E293B) & Light theme tokens, role/action gradients, easing curves
    │   ├── global.css                          # Reset, skip-link, accessibility focus states, landing reveals, shared UI primitives
    │   └── interactions.css                    # 8 UI motion primitives (ink wipe, odometer, checkmark, avatar fan, toast stack, swipe, drag, collapse)
    ├── context/
    │   ├── ThemeContext.jsx                    # Global dark/light state, View Transitions API root circle wipe, storage sync
    │   ├── ToastContext.jsx                    # Non-blocking notification toast queue (max 5, hover pause/resume timers)
    │   ├── AuthContext.jsx                     # Seeded + custom user auth, SHA-256 overrides, user CRUD, RBAC sanitization
    │   └── LeaveManagementContext.jsx          # Centralized operational store & business actions across all portals
    ├── data/
    │   ├── institutionalData.js                # CSE dept metadata, 38 faculty directory members, 402 timetables, seed applications
    │   ├── mockUsers.js                        # 36 seeded demo accounts (Principal, Teaching HOD, 34 active CSE faculty)
    │   ├── landingData.js                      # Nav links, landing metrics, features, workflow stages, DEVELOPERS_LIST
    │   └── dashboardMockData.js                # Early reference summary datasets
    ├── utils/
    │   ├── leaveHelpers.js                     # CL (6d) & SCL (8d) calculators, date/semester resolvers, CSV escaping, category validation
    │   ├── timetableHelpers.js                 # Working days, Sem V/VI inference, 3-tier substitute matcher, lazy XLSX parser/template
    │   ├── otpHelpers.js                       # Web Crypto rejection-sampled 6-digit OTP generator, 5-min expiry, 30s resend, 5 attempts
    │   ├── passwordResetHelpers.js             # RFC-6234 pure-JS fallback + Web Crypto salted SHA-256 digests, strength rules, custom user storage
    │   ├── portalPrefetch.js                   # Lazy route factory + idle companion portal prefetcher
    │   └── interactiveFx.js                    # Input modality detection (keyboard vs pointer) on documentElement
    ├── components/
    │   ├── common/
    │   │   ├── AnimatedCheckmark.jsx           # SVG stroke-draw verification emblem
    │   │   ├── AvatarFanOut.jsx                # Monogram avatar stack fanning outward on hover/focus
    │   │   ├── BrandLogo.jsx                   # Institutional MIC crest + lockup adapting to light/dark/hero contrast
    │   │   ├── Button.jsx                      # Shared polymorphic anchor/Link/button component
    │   │   ├── CollapseTd.jsx                  # Animated grid wrapper for smooth table row deletion collapse
    │   │   ├── DragReorderPanel.jsx            # Accessible drag-and-drop & arrow-key reorderable dashboard priority cards
    │   │   ├── LiquidCopyPill.jsx              # One-click clipboard copy badge with confirmation morph & toast feedback
    │   │   ├── Modal.jsx / Modal.css           # Native HTML <dialog> modal with light-dismiss & Escape/backdrop handling
    │   │   ├── OdometerNumber.jsx              # Vertical digit reel odometer for KPI metrics
    │   │   ├── RouteMotion.jsx                 # SidebarMotionContext + Web Animations API page entrance & height-adaptive sidebar transitions
    │   │   ├── SectionHeader.jsx               # Reusable landing section header
    │   │   ├── SwipeActionRow.jsx              # Touch/drag swipe-to-reveal action row
    │   │   ├── TextDecode.jsx                  # Controlled character-resolve animation for headlines
    │   │   ├── ThemeToggleButton.jsx           # Sun/Moon toggle invoking ThemeContext ink wipe from button center
    │   │   └── ToastStack.jsx                  # Expanding/compressing live region toast stack
    │   ├── layout/
    │   │   ├── Navbar.jsx / Navbar.css         # Sticky header, passive IntersectionObserver scroll-spy, /developers icon, mobile drawer
    │   │   └── Footer.jsx / Footer.css         # Institutional footer links & team attribution
    │   ├── landing/
    │   │   ├── HeroSection.jsx / .css          # Centered single-column campus hero + endless horizontal department marquee
    │   │   ├── AboutSection.jsx / .css         # Institutional governance highlights & metrics
    │   │   ├── FeaturesSection.jsx / .css      # Interactive vertical tab rail with GPU translate3d+scaleY glider
    │   │   ├── WorkflowSection.jsx / .css      # Carousel depth card stack showcasing 5 workflow stages
    │   │   └── ContactSection.jsx / .css       # Institutional contact details & demo inquiry form
    │   ├── auth/
    │   │   ├── LoginForm.jsx / .css            # Employee ID / email login with show/hide password & Remember Me
    │   │   ├── DemoCredentials.jsx / .css      # Collapsible CSS grid accordion with one-click demo account autofill
    │   │   ├── ProtectedRoute.jsx              # Auth + allowedRoles gate rendering <AccessDenied /> on mismatch
    │   │   └── AccessDenied.jsx / .css         # Unauthorized role screen with direct return-to-portal CTA
    │   ├── dashboard/
    │   │   ├── DashboardShell.jsx / .css       # Persistent collapsible desktop sidebar / swipe-to-close mobile drawer + 1-shot FLIP toggle + WAAPI nav glider
    │   │   ├── SemesterLeaveBalancePanel.jsx   # Shared 6d CL and 8d SCL balance progress card
    │   │   ├── ClEntitlementSummaryPanel.jsx   # HOD/Principal CL & SCL balance verification card
    │   │   ├── CalendarDayLeavesModal.jsx      # Multi-faculty day absence modal with direct Inspect links
    │   │   ├── DirectoryAccountModals.jsx      # Create User/Intern/HOD, Edit Password & Delete User modals + safeguards
    │   │   ├── facultyNav.js                   # Dynamic Faculty menu config (live cover & notification badges)
    │   │   ├── hodNav.js                       # Dynamic HOD menu config (live approval & notification badges)
    │   │   └── principalNav.js                 # Dynamic Principal menu config (live final-approval & notification badges)
    │   └── timetable/
    │       └── ExcelTimetableImport.jsx        # SheetJS preview, row diagnostics, valid/duplicate/invalid filtering & confirmation
    └── pages/
        ├── LandingPage.jsx                     # Public entry assembling Hero, About, Features, Workflow & Contact with one-shot IntersectionObserver reveals
        ├── DevelopersPage.jsx / .css           # Public /developers team showcase with SVG circular orbital emblem
        ├── LoginPage.jsx / .css                # Dedicated sign-in wrapper + ThemeToggleButton + DemoCredentials
        ├── ForgotPasswordPage.jsx / .css       # Multi-step email lookup -> OTP generation/verification (with inline Demo OTP notice) -> grant issue
        ├── ResetPasswordPage.jsx               # Password strength meter & salted SHA-256 override persistence
        └── dashboards/
            ├── FacultyDashboard.jsx            # Faculty KPIs, 6d CL & 8d SCL tables, active cover tracker, recent applications
            ├── HODDashboard.jsx                # Dept KPIs, dual HOD/Faculty workspace switch, approval queue, reorderable priorities
            ├── PrincipalDashboard.jsx          # Institutional KPIs, Pending Final Approval queue, department breakdown, trends
            ├── faculty/                        # 9 Faculty sub-pages (Apply, Requests Modal, Class Cover, Timetable, Incoming Cover, Notifications, History, Reports, AI Assistant)
            ├── hod/                            # 9 HOD sub-pages (Dept Requests, Pending Approvals, App Details, Cover Verification, Directory + User CRUD, Timetable + CRUD/Excel, Calendar Popup, Reports, Notifications)
            └── principal/                      # 10 Principal sub-pages (Pending Final Approvals, App Details, All Apps, Dept Overview, Directory + User CRUD, Institutional Timetable, Calendar Popup, Approval History, Reports, Notifications)
```

---

## 5. Routing, Lazy Loading & Role-Based Access Control (RBAC)

Configured in [`src/App.jsx`](../src/App.jsx), [`src/utils/portalPrefetch.js`](../src/utils/portalPrefetch.js), and [`src/portals/`](../src/portals/):

### 5.1 Guard & Prefetch Behavior
- **Strict Role Derivation:** User roles come exclusively from authenticated account objects (`MOCK_USERS` + persisted `customUsers`), never from client-selectable role dropdowns during login.
- **Dual-Role Support:** `Dr. D. Prasad` (`1382`) holds `roles: ['HOD', 'Faculty']` (`isTeachingHod: true`), permitting seamless switching between `/hod/*` and `/faculty/*` via the sidebar **Switch Responsibility Workspace** tabs. Idle prefetching preloads the sibling portal bundle automatically.
- **Route Transitions:** `<RouteMotion>` wraps all routes in a portal-level `<Suspense>` boundary (`key={pathname.split('/')[1]}`), displaying `<RouteFallback />` skeleton placeholders only when switching into an uncached portal/auth bundle.

### 5.2 Complete Route Registry (36 Routes)

| Scope | Route Path | Component | Core Capabilities |
| :--- | :--- | :--- | :--- |
| **Public** | `/` | `LandingPage` | Campus hero, governance stats, tabbed features, 5-step carousel, contact form |
| **Public** | `/developers` | `DevelopersPage` | Developer Spotlight featuring **Kakulapati Neelima (Team Lead)** with orbital SVG emblem |
| **Public** | `/login` | `LoginPage` | Validated sign-in form + collapsible CSE Demo Credentials autofill |
| **Public** | `/forgot-password` | `ForgotPasswordPage` | Email/Employee ID lookup + Web Crypto 6-digit OTP verification + demo OTP display |
| **Public** | `/reset-password` | `ResetPasswordPage` | Real-time 5-rule strength meter + single-use OTP-granted salted SHA-256 reset |
| **Faculty** | `/faculty/dashboard` | `FacultyDashboard` | 6 KPI odometers, **6d CL Balance** + **8d SCL Balance** tables, cover & notification feed |
| **Faculty** | `/faculty/apply-leave` | `ApplyLeavePage` | Single/multi-day leave application, Sem V/VI selector, CL/SCL previews, file metadata |
| **Faculty** | `/faculty/leave-requests` | `MyLeaveRequestsPage` | Compact ledger + **Show Details** `<Modal>` popup + withdraw/cancel confirmation |
| **Faculty** | `/faculty/class-cover` | `ClassCoverPage` | Slot-by-slot substitute assignment, 3-tier recommendations, returned-app edit, 100% gate submit |
| **Faculty** | `/faculty/timetable` | `FacultyTimetablePage` | Personal weekly timetable grouped across `Monday`–`Saturday` (read-only) |
| **Faculty** | `/faculty/incoming-cover` | `IncomingCoverPage` | Accept or decline peer cover requests (auto-creates/releases `coverAssignments`) |
| **Faculty** | `/faculty/notifications` | `NotificationsPage` | Alert list with read status and Mark All Read |
| **Faculty** | `/faculty/history` | `LeaveHistoryPage` | Chronological audit log scoped to applicant actions & decisions |
| **Faculty** | `/faculty/reports` | `ReportsPage` | Application/cover summary KPIs, sanitized CSV export & print layout |
| **Faculty** | `/faculty/ai-assistant` | `AiAssistantPage` | Deterministic local assistant (status summary, available peers, approval SOP, draft letter) |
| **HOD** | `/hod/dashboard` | `HODDashboard` | CSE KPIs, drag-reorderable HOD priorities, pending queue, recent applications |
| **HOD** | `/hod/leave-requests` | `DepartmentLeaveRequestsPage` | Searchable/filterable departmental leave explorer |
| **HOD** | `/hod/pending-approvals` | `PendingApprovalsPage` | Filtered queue of `Awaiting HOD Approval` applications (`SwipeActionRow` enabled) |
| **HOD** | `/hod/application/:appId` | `HodApplicationDetailsPage` | Live `verifyApplicationCoverIntegrity`, CL/SCL panel, Forward / Return / Reject actions |
| **HOD** | `/hod/cover-verification` | `ClassCoverVerificationPage` | Departmental audit scanning every submitted leave cover against latest timetables |
| **HOD** | `/hod/faculty-directory` | `FacultyDirectoryPage` | Dept roster, **Create New User / Intern**, **Edit Password**, **Delete User** (+ Restore) |
| **HOD** | `/hod/timetable` | `DepartmentTimetablePage` | Paginated (`25`/page) table & weekly schedule CRUD, Delete modal, SheetJS Excel import/export |
| **HOD** | `/hod/leave-calendar` | `LeaveCalendarPage` | Monthly calendar; clicking any day opens `CalendarDayLeavesModal` with all absentees |
| **HOD** | `/hod/reports` | `DepartmentReportsPage` | Dept leave analytics, breakdown table, CSV export & print |
| **HOD** | `/hod/notifications` | `HodNotificationsPage` | Departmental notifications & mark-read actions |
| **Principal** | `/principal/dashboard` | `PrincipalDashboard` | College-wide KPIs, pending final approvals, department summary & monthly volume |
| **Principal** | `/principal/pending-approvals` | `PrincipalPendingApprovalsPage` | Filtered `Forwarded to Principal` & `Awaiting Independent Review` applications |
| **Principal** | `/principal/application/:appId` | `PrincipalApplicationDetailsPage` | Full multi-stage audit timeline, CL/SCL verification & Final Approve / Return / Reject |
| **Principal** | `/principal/all-applications` | `PrincipalAllApplicationsPage` | Read-only college-wide leave registry with department/status filters |
| **Principal** | `/principal/department-overview` | `PrincipalDepartmentOverviewPage` | Department-level roster, cover rate & approval metrics |
| **Principal** | `/principal/faculty-directory` | `PrincipalFacultyDirectoryPage` | All-department directory with **Create New User** (Faculty/Intern/HOD), **Edit Password** & **Delete** |
| **Principal** | `/principal/timetable` | `PrincipalTimetablePage` | Paginated (`25`/page) read-only institutional timetable explorer with semester/faculty filters |
| **Principal** | `/principal/leave-calendar` | `PrincipalLeaveCalendarPage` | Institution-wide calendar opening multi-faculty `CalendarDayLeavesModal` on day click |
| **Principal** | `/principal/approval-history` | `PrincipalApprovalHistoryPage` | Immutable system-wide audit trail with decision attribution |
| **Principal** | `/principal/reports` | `PrincipalReportsPage` | Institutional summary analytics, CSV export & print |
| **Principal** | `/principal/notifications` | `PrincipalNotificationsPage` | Institutional notifications |

---

## 6. Global Contexts & Browser Persistence Architecture

### 6.1 Complete Storage Key Map

| Key Name | Storage Mechanism | Owner Module | Purpose |
| :--- | :--- | :--- | :--- |
| `intelli-leave-theme` | `localStorage` | `ThemeContext.jsx`, `index.html` | Persists `'dark'` (default) or `'light'` mode across sessions & tabs |
| `intelli_leave_demo_session` | `localStorage` (Remember Me) or `sessionStorage` | `AuthContext.jsx` | Sanitized active user session profile & role claims |
| `intelli_leave_demo_password_overrides` | `localStorage` | `passwordResetHelpers.js` | Per-account salted SHA-256 digests (`saltHex`, `hashHex`, `updatedAt`) |
| `intelli_leave_demo_custom_users` | `localStorage` | `passwordResetHelpers.js` | Newly created Faculty, Intern, Staff, or HOD login records |
| `intelli_leave_demo_deleted_users` | `localStorage` | `passwordResetHelpers.js` | Soft-deleted non-primary user account markers (supports restoration) |
| `intelli_leave_phase3_store_v1` | `localStorage` | `LeaveManagementContext.jsx` | Master state: directory, timetables, leaves, covers, notifications, audit log, deleted IDs |
| `intelli_leave_accounts_reconciled_v1` | `localStorage` | `AuthContext.jsx` | Ensures legacy backup accounts stay merged and protected accounts cannot drop |
| `intelli_leave_dir_reconciled_v1` | `localStorage` | `LeaveManagementContext.jsx` | Ensures seeded Sem V/Sem VI timetables & directory reconciliation runs safely once |
| `intelli_leave_sidebar_collapsed` | `localStorage` | `DashboardShell.jsx` | Remembers desktop hamburger sidebar expanded/collapsed preference |
| Dynamic `storageKey` (per panel) | `sessionStorage` | `DragReorderPanel.jsx` | Preserves custom dashboard priority card order per browser session |

### 6.2 Context API Responsibilities
- **`ThemeContext` (`useTheme()`):** Synchronizes `document.documentElement` class (`dark`/`light`), `style.colorScheme`, and `<meta name="theme-color">`, driving the circular ink-wipe transition via `document.startViewTransition` when supported cleanly (`prefers-reduced-motion` falls back to zero-transition toggle).
- **`ToastContext` (`useToast()`):** Manages a max-5 live toast stack with auto-dismiss timers (`4200ms`), pause/resume on hover/focus, and severity styling.
- **`AuthContext` (`useAuth()`):** Reconciles seeded `MOCK_USERS` with `customUsers` and `deletedAccounts` (preventing deletion of primary `1382` CSE HOD and `MIC-PRI-001` Principal), verifies passwords against both salted SHA-256 overrides and demo passwords, updates passwords, activates `Pending Employee ID` directory entries, creates/deletes/restores accounts, and enforces reset authorization grants (`useResetGrant` single-use tokens).
- **`LeaveManagementContext` (`useLeaveManagement()`):** Houses reactive data slices and pure business mutations across portals (`createLeaveDraft`, `sendCoverRequest`, `respondToCoverRequest`, `submitLeaveToHOD`, `updateReturnedApplication`, `withdrawLeaveApplication`, `hodReviewApplication`, `principalReviewApplication`, timetable CRUD/import, directory member CRUD/restore, notification read actions, and `getFacultyClSummary` / `getFacultySclSummary`). Notice every store normalization merges new seeded data (`reconcileSeedTimetables`, `reconcileFacultyDirectory`) safely if a user upgrades cleanly over older `localStorage`.

---

## 7. Domain Rules & Business Logic Engines

### 7.1 Semester Quotas: Casual Leave (`6d`) & Special Casual Leave (`8d`)
Configured in [`src/utils/leaveHelpers.js`](../src/utils/leaveHelpers.js):
- **Configured Semester (`SEMESTER_CONFIGS`):** `CSE-III-2026-27` (`14 Dec 2026 – 14 May 2027`, sections `III-A`..`III-F` & `III/VI-A`..`III/VI-D`).
- **Casual Leave (`CL_ENTITLEMENT_PER_SEMESTER = 6`):**
  - Pending CL applications (`pendingDays`, `pendingCount`) do **not** reduce `remainingDays` until **Approved by Principal**.
  - Requesting CL days exceeding `remainingDays` splits the snapshot (`coveredClDays` + `excessSalaryDeductionDays`) and requires explicit salary-deduction checkbox acknowledgement (`salaryDeductionAcknowledged`).
- **Special Casual Leave (`SCL_ENTITLEMENT_PER_SEMESTER = 8`):**
  - Managed through unified `calculateSemesterLeaveSummary` -> `calculateFacultySclSummary`.
  - Pending SCL requests display live `pendingDays` (`pendingCount`) without deducting remaining balance until Principal approval; approved SCL days track against **8 days** (`usedDays`, `remainingDays`, `usagePercent`) and **do not deduct from the 6-day Casual Leave balance**.
  - Exceeding 8 days records `overQuotaDays` in `sclEntitlementSnapshot` for visibility and audit tracking **without blocking submission or triggering a salary-deduction prompt**.
- **Leave with Salary Deduction:** Reduces neither CL nor SCL balances; requires explicit acknowledgement at submission.

### 7.2 Timetable Governance, Semester Isolation & 3-Tier Substitute Engine
Implemented in [`src/utils/timetableHelpers.js`](../src/utils/timetableHelpers.js):
- **`WORKING_DAYS`:** `Monday`–`Saturday`.
- **`inferYearAndSemester(className, rawEntry)`:** Isolates **5th Semester** (`CSE III-A`..`III-F`) from **6th Semester** (`CSE III/VI-A`..`III/VI-D`) across validation, substitute availability, affected class lookups, and `verifyApplicationCoverIntegrity`.
- **Conflict Prevention (`validateTimetableEntry`):** Checks department scope, directory membership (requiring non-pending `Employee ID`), normalized 24h time (`endTime > startTime`), exact slot uniqueness, and intra-semester time interval overlaps (`startA < endB && startB < endA`).
- **`buildSubstituteRecommendations` Tiers:** Evaluates every same-department colleague who has no overlapping scheduled class and no accepted substitute cover lock on that date/time window:
  1. `Priority 1 – Same Section`
  2. `Priority 2 – Same Subject`
  3. `Priority 3 – Other Available CSE Faculty`
- **Lazy SheetJS Pipeline:** Both `downloadSampleTimetableTemplate()` and `parseTimetableExcelFile(file, options)` dynamically `await import('xlsx')`, supporting `.xlsx`/`.xls` files, Excel fractional time serial conversion, column verification (`Department`, `Faculty ID`, `Faculty Name`, `Day`, `Start Time`, `End Time`, `Subject`, `Section`, `Room` + optional `Semester`), and row-by-row valid/duplicate/invalid classification.

### 7.3 Security, CSV & Cryptographic Helpers
- **OTP Lifecycle (`src/utils/otpHelpers.js`):** Uses `crypto.getRandomValues` with rejection sampling (zero modulo bias) to create 6-digit numeric OTPs (`OTP_EXPIRY_MS = 5m`, `OTP_RESEND_COOLDOWN_MS = 30s`, `OTP_MAX_ATTEMPTS = 5`), invalidating compromised codes automatically. (Because there is no backend SMTP server, valid registered emails display a Demo OTP banner inline on Forgot Password for QA testing.)
- **Salted SHA-256 Digest (`src/utils/passwordResetHelpers.js`):** Prefers Web Crypto `crypto.subtle.digest('SHA-256', ...)` and gracefully falls back to an RFC-6234 pure-JavaScript SHA-256 implementation if loaded over plain HTTP LAN IP where `crypto.subtle` is restricted!
- **CSV Formula-Injection Guard (`escapeCsvCell`):** Prefixes cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'` before CSV quoting.

---

## 8. Design System, Accessibility & 60fps Motion Architecture

- **Institutional Palette (`src/styles/variables.css`):**
  - **Dark Theme (`html.dark`, default):** Primary canvas `#0F172A`, elevated panels `#1E293B`, hairline borders `#334155`, primary headings `#F8FAFC`, metadata `#94A3B8`, sky-blue accent `#38BDF8`, and gradient semantic role pills (`Principal`, `HOD · Faculty`, `Faculty`, `Teaching Intern`).
  - **Light Theme (`html.light`):** Clean slate gradient canvas (`#ffffff` -> `#eaf1fa`), crisp `#ffffff` surfaces, navy primary `#0a4174`, high-contrast body text `#0f172a` / `#475569`.
- **Responsive Viewport Breakpoints:** Scales from ultra-wide desktop monitors (`>=1680px` / `>=2200px`), standard laptops (`1024px–1440px`), tablets (`<=1020px`), down to compact phones (`390×844` with `0px` horizontal overflow and swipe-left mobile drawer dismissal).
- **Navigation & Body Choreography:**
  - `DashboardShell.jsx` maintains a persistent left navigation rail (`264px`) that collapses cleanly on desktop via a **1-shot GPU FLIP** animation (`translate3d` — never transitioning CSS grid tracks) while marking hidden nav content `inert`.
  - `SidebarMotionContext` + `playMotion` measure active `li` coordinates (`DOMMatrixReadOnly`) across route changes and smoothly glide `.dash-nav-glider` vertically (`250ms cubic-bezier(0.22, 1, 0.36, 1)`) using pure GPU `transform`.
  - `RouteMotion` applies lightweight page entrance opacity/translate transitions per workspace, while paginated timetable tables (`25` rows/page) keep DOM paint cost bounded.
- **Accessibility:** `.skip-link`, clear `2px` `:focus-visible` outlines, semantic ARIA roles/regions/progressbars, reduced-motion media query handling across CSS and WAAPI, native top-layer `<dialog>` (`Modal.jsx`), and print CSS (`no-print`).

---

## 9. Demonstration Dataset & Credentials Summary

Verified from `src/data/mockUsers.js`, `src/data/institutionalData.js`, and `src/data/landingData.js`:

- **Seeded Login Accounts (`MOCK_USERS`):** **36 accounts** total:
  - **Principal (`MIC-PRI-001`):** `Dr. T. Vamsee Kiran` · `principal@mictech.edu.in` / `Principal@123` → `/principal/dashboard`
  - **Dual-Role CSE HOD + Teaching Faculty (`1382`):** `Dr. D. Prasad` · `prasad.1382@mictech.edu.in` / `CSE@1382` → `/hod/dashboard` (with sidebar switch to `/faculty/dashboard`)
  - **34 Active CSE III-Year Faculty Logins:** Sample `2159` (`Ms. Ch. Sai Sirisha` · `saisirisha.2159@mictech.edu.in` / `CSE@2159`; password pattern `CSE@<employeeId>`)
- **Institutional Faculty Directory (`FACULTY_DIRECTORY`):** **38 members** in `Computer Science and Engineering` (**35** with active Employee IDs + **3** flagged `Pending Employee ID` activatable from Faculty Directory modals).
- **Timetables (`TIMETABLES`):** **402 class entries** covering CSE 3rd Year (`234` 5th-Semester slots across `III-A`..`III-F` + `168` 6th-Semester slots across `III/VI-A`..`III/VI-D`).
- **Seeded Leave Applications (`INITIAL_LEAVE_APPLICATIONS`):** **5** applications (`LV-2026-029` Approved, `LV-2026-036` Awaiting HOD Approval, `LV-2026-038` Forwarded to Principal, etc.).
- **Developer Spotlight (`DEVELOPERS_LIST`):** Configured cleanly for extensibility with Team Lead **Kakulapati Neelima** (Portfolio, GitHub, LinkedIn).

---

## 10. Known Frontend-Only Boundaries & Backend Migration Path

1. **Same-Browser Persistence Only:** Operational records in `intelli_leave_phase3_store_v1` and custom/modified demo accounts persist inside a single browser profile (`localStorage`), not across separate physical devices or concurrent network users.
2. **Client-Side RBAC & Demo Passwords:** `ProtectedRoute` and `MOCK_USERS` simulate authorization for demonstration only. Production deployment requires backend authentication (JWT / HTTP-only session cookies) and server-side RBAC enforcement on all APIs.
3. **File Attachment Metadata:** `ApplyLeavePage` validates `.pdf`, `.jpg`, `.png` metadata locally without uploading file binaries; integrate multipart upload + object storage (e.g. S3) in backend phase.
4. **Deterministic Local Assistant:** `AiAssistantPage` generates responses strictly from local context state without external LLM calls.
5. **Drop-In API Adapter Seam:** Because every view communicates strictly through `useAuth()` and `useLeaveManagement()`, backend integration only requires swapping mutations and hydration inside `AuthContext.jsx` and `LeaveManagementContext.jsx` for REST/GraphQL calls without rewriting page components.
