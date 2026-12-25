# Intelli Leave Management System

> **Institution:** DVR & Dr. HS MIC College of Technology (Autonomous)  
> **Scope:** Final-Year B.Tech Web Application — Role-Based Faculty Leave, Peer Class-Cover Coordination & Two-Tier Approval Portal  
> **Stack:** React 18 · React Router v7 · Vite 8.4.4 · SheetJS (`xlsx`) · Lucide React · Dual-Mode REST/Mock Hooks (`OpenAPI 3.0`)

An institutional frontend platform built to digitize faculty leave workflows, conflict-free substitute class-cover arrangements, departmental timetable administration (Sem V & Sem VI), Head of Department (HOD) verification, and Principal final sanctioning — complete with **6-day Casual Leave (CL)** & **8-day Special Casual Leave (SCL)** balance engines and a pluggable **Backend API Hook & Service Layer**.

---

## Table of Contents

- [1. Executive Summary & Key Capabilities](#1-executive-summary--key-capabilities)
- [2. System Architecture Diagrams](#2-system-architecture-diagrams)
- [3. Technology Stack & Build Configuration](#3-technology-stack--build-configuration)
- [4. Running Locally & Scripts](#4-running-locally--scripts)
- [5. Demonstration Accounts](#5-demonstration-accounts)
- [6. Project Folder Structure](#6-project-folder-structure)
- [7. Routing, Lazy Loading & RBAC Registry (36 Routes)](#7-routing-lazy-loading--rbac-registry-36-routes)
- [8. Global Contexts & Browser Persistence](#8-global-contexts--browser-persistence)
- [9. Domain Rules & Business Logic Engines](#9-domain-rules--business-logic-engines)
- [10. Backend Integration, Hooks & API Contract](#10-backend-integration-hooks--api-contract)
- [11. Design System, Accessibility & Motion Architecture](#11-design-system-accessibility--motion-architecture)
- [12. Project Documentation Files](#12-project-documentation-files)
- [13. Standalone Demo Boundaries](#13-standalone-demo-boundaries)

---

## 1. Executive Summary & Key Capabilities

The **Intelli Leave Management System** separates responsibilities across three institutional roles (**Faculty**, dual-role **HOD · Teaching Faculty**, and **Principal**) alongside public landing and team recognition routes:

- **Public Showcase & Contributors (`/`, `/developers`):** Centered MIC College campus hero, institutional governance highlights, tabbed module explorer, carousel workflow guide, async helpdesk contact form, and the **Team Recognition (`/developers`)** page.
- **Role-Based Authentication & Web Crypto OTP Reset (`/login`, `/forgot-password`, `/reset-password`):** Automatic role derivation strictly from matched user records (`MOCK_USERS` + persisted accounts), salted SHA-256 password overrides (with pure-JS fallback over non-HTTPS LAN origins), account creation/soft-delete sync, and browser `crypto.getRandomValues` 6-digit OTP reset flow.
- **Semester Leave Quota Engines (`6-day CL` & `8-day SCL`):** Separate live entitlement trackers on Faculty Dashboard ([`SemesterLeaveBalancePanel.jsx`](./src/components/dashboard/SemesterLeaveBalancePanel.jsx)), Apply Leave ([`ApplyLeavePage.jsx`](./src/pages/dashboards/faculty/ApplyLeavePage.jsx)), and HOD/Principal application review ([`ClEntitlementSummaryPanel.jsx`](./src/components/dashboard/ClEntitlementSummaryPanel.jsx)).
- **3-Tier Conflict-Free Cover & Timetable Coupling:** Semester-scoped schedule lookup (`5th Semester` vs. `6th Semester`) across `402` seeded CSE III-Year entries, ranked substitute recommendations, a strict **100% class-cover submission gate**, and dynamic SheetJS `.xlsx`/`.xls` import & template export.
- **Dual-Mode Frontend Hooks (`mockmode=true|false` / `auto` | `mock` | `api`):** Works out of the box in standalone browser demonstration mode (`localStorage` / `sessionStorage`) and switches cleanly to a REST + SSE/WebSocket backend via environment variables (`mockmode=false`, `VITE_DATA_SOURCE`, `VITE_API_BASE_URL`, `VITE_PROXY_TARGET`).
- **Accessible Design System & Motion:** Dual Dark (`#0F172A`/`#1E293B`) and Light themes with View Transitions ink-wipe toggle, flush-left collapsible persistent sidebar (Web Animations API glider), native top-layer `<dialog>` modals, and GPU-composited micro-interactions.

---

## 2. System Architecture Diagrams

### 2.1 Layered Frontend SPA Architecture

![Intelli Leave Management — Frontend SPA Architecture](./docs/images/system-architecture.jpg)

1. **Entry (`index.html`, `src/main.jsx`, `src/App.jsx`):** Pre-paint script in `index.html` restores `html.dark`/`html.light` before first render to prevent FOUC, then mounts `ThemeProvider -> ToastProvider -> AuthProvider -> LeaveManagementProvider -> BrowserRouter`.
2. **Routing & Guarding (`RouteMotion` + `ProtectedRoute`):** Public routes (`/`, `/developers`, `/login`, `/forgot-password`, `/reset-password`) render directly; `/faculty/*`, `/hod/*`, and `/principal/*` branch through `ProtectedRoute` into portal sub-routers (`FacultyPortalRoutes`, `HodPortalRoutes`, `PrincipalPortalRoutes`).
3. **UI, Services & Domain Layer:** Shared `DashboardShell` chrome, reusable widgets/modals, domain engines (`leaveHelpers.js`, `timetableHelpers.js`, `otpHelpers.js`, `passwordResetHelpers.js`), dual-mode service adapters (`src/services/*`), custom domain hooks (`src/hooks/*`), and on-demand dynamic `import('xlsx')`.
4. **Persistence / Transport:** Seamless switch between browser `localStorage`/`sessionStorage` (Standalone Demo Mode) and REST + SSE/WebSocket endpoints (Connected Backend Mode).

---

### 2.2 End-to-End Leave, Class-Cover & Two-Tier Approval Pipeline

![End-to-End Leave, Class-Cover & Two-Tier Approval Workflow](./docs/images/leave-workflow-pipeline.jpg)

1. **Application Creation:** Faculty creates single-day or multi-day leave drafts selecting `Casual Leave` (`6d` CL limit with excess salary-deduction acknowledgement), `Special Casual Leave` (`8d` SCL tracking balance without blocking or salary deduction), or `Leave with Salary Deduction`.
2. **Timetable Slot Extraction:** Queries active timetable schedules (strictly scoped by inferred/selected semester `5th Semester` vs. `6th Semester`) across the selected date range.
3. **3-Tier Substitute Engine:** Filters same-department colleagues with zero timetable overlap and zero existing accepted cover locks, ranking **Priority 1 – Same Section**, **Priority 2 – Same Subject**, and **Priority 3 – Other Available CSE Faculty**.
4. **100% Class-Cover Gate:** Submission remains locked until all affected classes achieve `Accepted` peer cover status (or `0` affected classes).
5. **HOD Review & Independent Self-Leave Bypass:** HOD verifies live cover integrity against current timetables before selecting `Approve & Forward to Principal`, `Return for Modification`, or `Reject`. Self-applications by a Teaching HOD set `requiresIndependentReview = true` and bypass HOD self-approval straight to the Principal queue (`Awaiting Independent Review`).
6. **Principal Final Sanction:** Final `Approved by Principal`, `Returned for Modification`, or `Rejected by Principal` updates live 6d CL / 8d SCL snapshots, appends `approvalHistory`, and notifies both Faculty and HOD.

---

### 2.3 Client State Store, RBAC & Persistence Model

![Client State Store, RBAC & Persistence Model](./docs/images/client-state-rbac-model.jpg)

---

## 3. Technology Stack & Build Configuration

Verified from [`package.json`](./package.json), [`index.html`](./index.html), and [`vite.config.js`](./vite.config.js):

| Layer | Technology / Dependency | Version / Config | Purpose |
| :--- | :--- | :--- | :--- |
| **UI Runtime** | `react`, `react-dom` | `^18.3.1` | Component UI tree, hooks, `flushSync`, portals/contexts |
| **Client Routing** | `react-router-dom` | `^7.1.5` | SPA routing, `<NavLink>` active states, portal sub-routers |
| **Icons** | `lucide-react` | `^0.475.0` | Crisp SVG institutional & dashboard iconography (`icons-vendor` chunk) |
| **Excel Processing** | `xlsx` (SheetJS) | `^0.18.5` | Lazy dynamically imported (`await import('xlsx')`) `.xlsx`/`.xls` parsing & export (`xlsx-vendor` chunk) |
| **Build Tool & Dev Server** | `vite`, `@vitejs/plugin-react` | `^8.4.4`, `^6.3.1` | HMR dev server (`vite --host`, `port: 5173`, `strictPort: true`), `/api` proxy, preview (`4173`), Rolldown bundler |
| **Styling & Motion** | Custom CSS Properties + WAAPI | `variables.css`, `global.css`, `interactions.css` | Dual themes, superellipse hints, View Transitions, Web Animations API |
| **Typography** | Google Fonts (`Inter`, `Playfair Display`) | Loaded in `index.html` | Sans-serif UI metrics & tabular numbers paired with editorial headings |

### Vite Chunk-Splitting & Network Proxy (`vite.config.js`)
- **Manual Vendor Groups (`rolldownOptions.output.codeSplitting`):** Splits `react-vendor`, `icons-vendor`, and lazy `xlsx-vendor` separately from `FacultyPortalRoutes`, `HodPortalRoutes`, and `PrincipalPortalRoutes`.
- **LAN Hosting (`host: true`):** `npm run dev` (`vite --host`) binds on port `5173` across local network interfaces so mobile/tablet testing works directly over LAN.
- **Zero-CORS Backend Dev Proxy:** `/api` requests forward automatically to `VITE_PROXY_TARGET` (default `http://localhost:8080`, WebSocket upgrades enabled via `ws: true`).

---

## 4. Running Locally & Scripts

```bash
# 1. Install dependencies
npm install

# 2. Start local & LAN dev server on http://localhost:5173
npm run dev

# 3. Verify production bundle
npm run build

# 4. Preview built bundle locally/over LAN (port 4173)
npm run preview
```

To connect a local or staging backend API instead of standalone `localStorage` demo mode, copy `.env.example` to `.env.local` (see [Section 10](#10-backend-integration-hooks--api-contract)).

---

## 5. Demonstration Accounts

Verified from [`src/data/mockUsers.js`](./src/data/mockUsers.js) and [`src/data/institutionalData.js`](./src/data/institutionalData.js) (**36 seeded login accounts** across **38 CSE directory members** and **402 seeded timetable entries**):

| Role | Employee ID | Email | Password | Portal Entry |
| :--- | :--- | :--- | :--- | :--- |
| **Principal** | `MIC-PRI-001` | `principal@mictech.edu.in` | `Principal@123` | `/principal/dashboard` |
| **CSE HOD + Teaching Faculty** | `1382` | `prasad.1382@mictech.edu.in` | `CSE@1382` | `/hod/dashboard` *(with sidebar toggle to `/faculty/dashboard`)* |
| **CSE Faculty (Sample)** | `2159` | `saisirisha.2159@mictech.edu.in` | `CSE@2159` | `/faculty/dashboard` |

All **34 seeded active CSE III-Year Faculty** accounts follow the demo credential pattern `CSE@<employeeId>` (one-click fill cards are built into `/login`). **3 additional CSE directory members** start as `Pending Employee ID` and can be activated directly from Faculty Directory modals.

---

## 6. Project Folder Structure

```text
Intelli leave Management/
├── .env.example                                  # Standalone vs. API mode configuration template
├── index.html                                    # Dark/light FOUC bootstrapper, viewport & meta tags, Google Fonts
├── package.json                                  # React 18, Router v7, SheetJS, Lucide, Vite 8 scripts (vite --host)
├── vite.config.js                                # Host networking (:5173), /api proxy, preview (:4173), Rolldown code-splitting
├── README.md                                     # Complete project README & architecture reference
├── docs/
│   ├── BACKEND_API_CONTRACT.md                   # Backend integration guide, rules, SSE frames & curl smoke checks
│   ├── FRONTEND_DOCUMENTATION.md                 # Architectural & technical frontend reference
│   ├── Intelli_Leave_Frontend_Documentation.docx # Shareable DOCX system specification
│   ├── Intelli_Leave_Frontend_QA_Guide.pdf       # QA walkthrough reference
│   ├── api/
│   │   └── openapi.yaml                          # Full OpenAPI 3.0.3 REST contract (1,160 lines)
│   └── images/
│       ├── system-architecture.jpg               # Layered SPA architecture diagram
│       ├── leave-workflow-pipeline.jpg           # End-to-end leave & cover approval pipeline
│       └── client-state-rbac-model.jpg           # Client state store & RBAC diagram
├── public/
│   ├── mic-campus.jpg                            # MIC College campus backdrop (Hero & DashboardShell)
│   └── mic-logo.png                              # Official MIC College crest emblem
└── src/
    ├── main.jsx                                  # React root mounting CSS layers + <App />
    ├── App.jsx                                   # Root provider tree, <RouteMotion> + skeleton RouteFallback, routes
    ├── portals/
    │   ├── FacultyPortalRoutes.jsx               # Synchronous sub-routes for /faculty/*
    │   ├── HodPortalRoutes.jsx                   # Synchronous sub-routes for /hod/*
    │   └── PrincipalPortalRoutes.jsx             # Synchronous sub-routes for /principal/*
    ├── services/                                 # Dual-mode HTTP/REST transport & endpoint service adapters
    │   ├── apiClient.js                          # Fetch wrapper, JWT refresh, cookie/CSRF handling, error normalization
    │   ├── authService.js                        # Login, logout, refresh, OTP request/verify, password reset
    │   ├── coverService.js                       # Cover requests, peer responses, slot submission
    │   ├── directoryService.js                   # Directory listing, user creation, password updates, delete/restore
    │   ├── leaveService.js                       # Workspace bootstrap, CL/SCL summary, drafts, submit, review, withdraw
    │   ├── notificationService.js                # Notification feed & read acknowledgements
    │   ├── supportService.js                     # Public landing helpdesk inquiry & feedback delivery
    │   ├── timetableService.js                   # Timetable listing, CRUD, bulk SheetJS import commit
    │   └── index.js                              # Service barrel exports
    ├── hooks/                                    # Reusable React data & realtime hooks
    │   ├── useApiMutation.js                     # Loading/error/reset mutation wrapper with toast option
    │   ├── useBackendStatus.js                   # Active mode (`api` vs `mock`) & health probe monitor
    │   ├── useDomainHooks.js                     # Action/query selectors grouped by domain (Auth, Leave, Cover, Directory...)
    │   ├── useRealtimeEvents.js                  # Automatic SSE (`EventSource`) / WebSocket push subscriber
    │   └── index.js                              # Hook barrel exports
    ├── styles/
    │   ├── variables.css                         # Dark (#0F172A/#1E293B) & Light theme tokens, role gradients, easing curves
    │   ├── global.css                            # Reset, skip-link, focus rings, landing reveals, shared UI primitives
    │   └── interactions.css                      # 8 UI motion primitives (ink wipe, odometer, checkmark, avatar fan, toast stack...)
    ├── context/
    │   ├── ThemeContext.jsx                      # Global dark/light state, View Transitions API root circle wipe, storage sync
    │   ├── ToastContext.jsx                      # Non-blocking notification toast queue (max 5, hover pause/resume timers)
    │   ├── AuthContext.jsx                       # Dual-mode auth/RBAC, SHA-256 overrides, user CRUD, reset grant tracking
    │   └── LeaveManagementContext.jsx            # Centralized operational store, dual-mode mutations & quota engines
    ├── data/
    │   ├── institutionalData.js                  # CSE dept metadata, 38 faculty directory members, 402 timetables, seed apps
    │   ├── mockUsers.js                          # 36 seeded demo accounts (Principal, Teaching HOD, 34 active CSE faculty)
    │   ├── landingData.js                        # Nav links, landing metrics, features, workflow stages, DEVELOPERS_LIST
    │   └── dashboardMockData.js                  # Initial reference summary fixtures
    ├── utils/
    │   ├── leaveHelpers.js                       # CL (6d) & SCL (8d) calculators, date/semester resolvers, CSV escaping
    │   ├── timetableHelpers.js                   # Working days, Sem V/VI inference, 3-tier substitute matcher, lazy XLSX parser
    │   ├── otpHelpers.js                         # Web Crypto rejection-sampled 6-digit OTP generator & lockout guard
    │   ├── passwordResetHelpers.js               # RFC-6234 pure-JS fallback + Web Crypto salted SHA-256 digests, strength rules
    │   ├── portalPrefetch.js                     # Lazy route factory + idle companion portal prefetcher
    │   └── interactiveFx.js                      # Input modality detection (keyboard vs pointer)
    ├── components/
    │   ├── common/                               # Modal (<dialog>), BrandLogo, Button, RouteMotion, OdometerNumber, ToastStack, etc.
    │   ├── layout/                               # Navbar.jsx/.css, Footer.jsx/.css
    │   ├── landing/                              # HeroSection, AboutSection, FeaturesSection, WorkflowSection, ContactSection
    │   ├── auth/                                 # LoginForm, DemoCredentials, ProtectedRoute, AccessDenied
    │   ├── dashboard/                            # DashboardShell, SemesterLeaveBalancePanel, ClEntitlementSummaryPanel, Modals, nav configs
    │   └── timetable/                            # ExcelTimetableImport.jsx
    └── pages/
        ├── LandingPage.jsx                       # Public entry assembling Hero, About, Features, Workflow & Contact
        ├── DevelopersPage.jsx / .css             # Team spotlight page (/developers)
        ├── LoginPage.jsx / .css                  # Dedicated sign-in wrapper + DemoCredentials
        ├── ForgotPasswordPage.jsx / .css         # Multi-step email -> OTP -> grant flow
        ├── ResetPasswordPage.jsx                 # Password strength meter & salted SHA-256 override persistence
        └── dashboards/
            ├── FacultyDashboard.jsx              # Faculty KPIs, 6d CL & 8d SCL balance panels, active cover & history feed
            ├── HODDashboard.jsx                  # Dept KPIs, HOD/Faculty workspace switch, approval queue & priority reorder
            ├── PrincipalDashboard.jsx            # Institutional KPIs, pending final approvals, department summary
            ├── faculty/                          # 9 Faculty sub-pages (Apply, Requests Modal, Cover, Timetable, Incoming Cover, etc.)
            ├── hod/                              # 9 HOD sub-pages (Requests, Approvals, App Details, Directory CRUD, Timetable, Calendar)
            └── principal/                        # 10 Principal sub-pages (Pending Approvals, All Apps, Dept Overview, Directory, Calendar, etc.)
```

---

## 7. Routing, Lazy Loading & RBAC Registry (36 Routes)

Configured in [`src/App.jsx`](./src/App.jsx), [`src/utils/portalPrefetch.js`](./src/utils/portalPrefetch.js), and [`src/portals/`](./src/portals/):

### Guard & Prefetch Behavior
- **Strict Role Derivation:** User roles come exclusively from authenticated account records, never from client-selectable role dropdowns during login.
- **Dual-Role Workspace Switching:** `Dr. D. Prasad` (`1382`) holds `roles: ['HOD', 'Faculty']` (`isTeachingHod: true`), enabling instant sidebar switching between `/hod/*` and `/faculty/*` while idle-prefetching the companion portal bundle.
- **Portal-Scoped Suspense:** `<RouteMotion>` wraps route transitions (`key={pathname.split('/')[1]}`), displaying skeleton `<RouteFallback />` placeholders only when loading an uncached portal chunk.

### Complete Route Registry

| Scope | Route Path | Component | Core Capabilities |
| :--- | :--- | :--- | :--- |
| **Public** | `/` | `LandingPage` | Campus hero, governance stats, tabbed features, 5-step carousel, async contact form |
| **Public** | `/developers` | `DevelopersPage` | Developer Spotlight featuring **Kakulapati Neelima (Team Lead)** with orbital SVG emblem |
| **Public** | `/login` | `LoginPage` | Validated sign-in form + collapsible CSE Demo Credentials autofill |
| **Public** | `/forgot-password` | `ForgotPasswordPage` | Email/Employee ID lookup + Web Crypto 6-digit OTP verification + demo OTP notice |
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
| **Principal** | `/principal/dashboard` | `PrincipalDashboard` | College-wide KPIs, pending final approvals, department summary & trends |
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

## 8. Global Contexts & Browser Persistence

### Complete Storage Key Map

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

### Context API Responsibilities
- **`ThemeContext` (`useTheme()`):** Synchronizes `document.documentElement` class (`dark`/`light`), `style.colorScheme`, and `<meta name="theme-color">`, driving a circular ink-wipe transition via `document.startViewTransition` when enabled (`prefers-reduced-motion` falls back gracefully).
- **`ToastContext` (`useToast()`):** Manages a max-5 live toast stack with auto-dismiss timers (`4200ms`), pause/resume on hover/focus, and severity variants.
- **`AuthContext` (`useAuth()`):** Reconciles seeded `MOCK_USERS` with custom/deleted users (protecting primary `1382` CSE HOD and `MIC-PRI-001` Principal), authenticates in either mock or API mode, updates passwords, activates `Pending Employee ID` directory entries, and enforces single-use OTP reset grants.
- **`LeaveManagementContext` (`useLeaveManagement()`):** Provides reactive operational slices and async-ready actions (`createLeaveDraft`, `sendCoverRequest`, `respondToCoverRequest`, `submitLeaveToHOD`, `updateReturnedApplication`, `withdrawLeaveApplication`, `hodReviewApplication`, `principalReviewApplication`, timetable CRUD/import, directory member CRUD/restore, notifications, and `getFacultyClSummary` / `getFacultySclSummary`).

---

## 9. Domain Rules & Business Logic Engines

### 9.1 Semester Quotas: Casual Leave (`6d`) & Special Casual Leave (`8d`)
Configured in [`src/utils/leaveHelpers.js`](./src/utils/leaveHelpers.js):
- **Configured Semester (`SEMESTER_CONFIGS`):** `CSE-III-2026-27` (`14 Dec 2026 – 14 May 2027`, sections `III-A`..`III-F` & `III/VI-A`..`III/VI-D`).
- **Casual Leave (`CL_ENTITLEMENT_PER_SEMESTER = 6`):**
  - Pending CL applications (`pendingDays`, `pendingCount`) never deduct from `remainingDays` until **Approved by Principal**.
  - Requesting CL days exceeding `remainingDays` splits the snapshot (`coveredClDays` + `excessSalaryDeductionDays`) and requires explicit `salaryDeductionAcknowledged` confirmation.
- **Special Casual Leave (`SCL_ENTITLEMENT_PER_SEMESTER = 8`):**
  - Managed through `calculateSemesterLeaveSummary` -> `calculateFacultySclSummary`.
  - Pending SCL requests show separately (`pendingDays`, `pendingCount`); approved SCL days deduct against **8 days** (`usedDays`, `remainingDays`, `usagePercent`) and **never deduct from the 6-day Casual Leave balance**.
  - Requests exceeding 8 days compute `overQuotaDays` in `sclEntitlementSnapshot` for visibility and review **without blocking submission or requiring salary deduction**.
- **Leave with Salary Deduction:** Reduces neither CL nor SCL balances; requires explicit acknowledgement at submission.

### 9.2 Timetable Governance, Semester Isolation & 3-Tier Substitute Engine
Implemented in [`src/utils/timetableHelpers.js`](./src/utils/timetableHelpers.js):
- **`WORKING_DAYS`:** `Monday`–`Saturday`.
- **`inferYearAndSemester(className, rawEntry)`:** Isolates **5th Semester** (`CSE III-A`..`III-F`) from **6th Semester** (`CSE III/VI-A`..`III/VI-D`) across validation, substitute availability, affected class lookups, and `verifyApplicationCoverIntegrity`.
- **Conflict Prevention (`validateTimetableEntry`):** Enforces department scope, non-pending directory membership, normalized 24h time (`endTime > startTime`), exact slot uniqueness, and intra-semester interval overlap checks.
- **`buildSubstituteRecommendations` Tiers:** Ranks same-department conflict-free colleagues without overlapping classes or accepted cover locks:
  1. `Priority 1 – Same Section`
  2. `Priority 2 – Same Subject`
  3. `Priority 3 – Other Available CSE Faculty`
- **Lazy SheetJS Pipeline:** `downloadSampleTimetableTemplate()` and `parseTimetableExcelFile(file, options)` dynamically `await import('xlsx')`, supporting `.xlsx`/`.xls` files, Excel fractional time serial conversion, column checks (`Department`, `Faculty ID`, `Faculty Name`, `Day`, `Start Time`, `End Time`, `Subject`, `Section`, `Room`, plus optional `Semester`), and row-by-row valid/duplicate/invalid classification.

### 9.3 Security, CSV & Cryptographic Helpers
- **OTP Lifecycle (`src/utils/otpHelpers.js`):** Rejection-sampled `crypto.getRandomValues` 6-digit numeric OTPs (`OTP_EXPIRY_MS = 5m`, `OTP_RESEND_COOLDOWN_MS = 30s`, `OTP_MAX_ATTEMPTS = 5`).
- **Salted SHA-256 Digest (`src/utils/passwordResetHelpers.js`):** Prefers Web Crypto `crypto.subtle.digest('SHA-256', ...)` with automatic RFC-6234 pure-JS fallback over non-HTTPS LAN IPs.
- **CSV Formula-Injection Guard (`escapeCsvCell`):** Prefixes cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'` before CSV quoting.

---

## 10. Backend Integration, Hooks & API Contract

The frontend ships with a complete REST client, typed domain services, React hooks, and an OpenAPI 3.0.3 schema so a backend service (Node/Express, NestJS, Fastify, Django, or Spring Boot) can plug in with **zero changes to page components**.

### Environment Configuration (`.env.example` → `.env.local`)

| Variable | Standalone Default | Connected Backend Value | Purpose |
| :--- | :--- | :--- | :--- |
| `mockmode` | `true` | `false` | Primary mock/live toggle (`true` = local demo, `false` = backend `/api/v1`) |
| `VITE_DATA_SOURCE` | `auto` | `auto` (with `mockmode=false`) or `api` | Switches between mock store (`mock`) and REST endpoints (`api`) |
| `VITE_API_BASE_URL` | *(empty)* | `/api/v1` (or full URL) | Base URL for all `apiClient` requests |
| `VITE_PROXY_TARGET` | `http://localhost:8080` | Backend origin | Target for Vite dev server `/api` proxy |
| `VITE_AUTH_STRATEGY` | `hybrid` | `hybrid`, `bearer`, or `cookie` | Supports JWT Bearer refresh and/or HTTP-only cookies + CSRF |
| `VITE_CSRF_COOKIE_NAME` | `XSRF-TOKEN` | Cookie name | Auto-read CSRF token cookie |
| `VITE_CSRF_HEADER_NAME` | `X-XSRF-TOKEN` | Header name | Auto-attached header on state-changing HTTP methods |
| `VITE_REALTIME_TRANSPORT` | `sse` | `sse`, `ws`, or `off` | Push event transport (`/api/v1/events` SSE or `VITE_WS_URL`) |

### Hook & Service Layer Highlights
- **HTTP Transport ([`src/services/apiClient.js`](./src/services/apiClient.js)):** Handles JSON and `multipart/form-data` (for file attachments on `POST /api/v1/leaves`), single-flight JWT refresh (`POST /api/v1/auth/refresh` on `401`), session timeout handling, and `{ code, message, details }` error normalization.
- **Modular Services (`src/services/`):** `authService`, `leaveService`, `coverService`, `timetableService`, `directoryService`, `notificationService`, and `supportService`.
- **Custom React Hooks (`src/hooks/`):** `useApiMutation`, `useBackendStatus`, `useRealtimeEvents`, plus grouped domain hooks in `useDomainHooks.js` (`useAuthActions`, `useLeaveActions`, `useCoverActions`, `useApprovalActions`, `useTimetableActions`, `useDirectoryActions`, `useNotificationActions`, `useSupportActions`).
- **Workspace Hydration (`GET /api/v1/workspace/bootstrap`):** Loads role-scoped operational state on boot (automatically falling back to parallel `GET /directory`, `GET /timetable`, `GET /leaves`, and `GET /notifications` calls if `/workspace/bootstrap` is omitted).
- **Live Push Events:** SSE endpoint `GET /api/v1/events` (or WebSocket) supporting `leave.updated`, `cover.updated`, `notification.created`, `timetable.updated`, `directory.updated`, and `sync.required`.

### Backend Quick Start (`backend/`)

The repository includes an Express 5 backend implementing all **39/39 OpenAPI routes** (`backend/`) with configurable dual database support (**PostgreSQL + Prisma 7** by default via `DB_PROVIDER=postgres`, or **MongoDB** via `DB_PROVIDER=mongodb`).

```bash
# 1. Configure environment templates
cp backend/.env.example backend/.env   # set DB_PROVIDER (postgres | mongodb), DATABASE_URL / MONGODB_URI, and openssl rand -hex 32 JWT secrets
cp .env.example .env.local             # set mockmode=false (or VITE_DATA_SOURCE=api, VITE_API_BASE_URL=/api/v1)

# 2a. Install, migrate, and seed PostgreSQL (default DB_PROVIDER=postgres)
npm --prefix backend install
npm --prefix backend run prisma:migrate
npm --prefix backend run db:seed

# 2b. Or configure MongoDB (set DB_PROVIDER=mongodb and MONGODB_URI in backend/.env) and seed:
npm --prefix backend run db:seed
# Optional Docker Compose MongoDB profile: docker compose --profile mongo up -d mongo

# 3. Start both frontend (:5173) and backend (:8080) from repo root
npm run dev:all                        # or `npm run dev:api` for backend only
```

#### Optional Backend Environment Flags (`backend/.env`)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `DB_PROVIDER` | `postgres` | Database backend selector: `postgres` (Prisma 7 + PostgreSQL) or `mongodb` (native MongoDB driver) |
| `MONGODB_URI`, `MONGODB_DB_NAME` | *(empty)* / `intelli_leave` | Connection string and database name used when `DB_PROVIDER=mongodb` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | *(empty — dev console OTP)* | Nodemailer SMTP delivery for password-reset OTPs (compatible with Gmail App Passwords) |
| `LLM_PROVIDER` | `none` | `none` (local DB-grounded replies), `openai` (any OpenAI-compatible endpoint), `nim`, or `gemini` |
| `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`, `LLM_TIMEOUT_MS` | *(empty / `8000`)* | External LLM credentials & overrides (falls back cleanly to local replies on error/timeout) |
| `UPLOADS_DIR` | `backend/uploads` | Custom filesystem path for uploaded leave supporting documents (`.pdf`, `.jpg`, `.png`, max 5 MB) |

- **Tests:** `npm --prefix backend test` runs all Vitest suites against PostgreSQL; `npm --prefix backend run test:mongo` runs all suites against an ephemeral `mongodb-memory-server`.

- **Real-Time Transports:** SSE (`GET /api/v1/events`, default) and optional WebSocket (`ws://localhost:8080/api/v1/events/ws` when `VITE_REALTIME_TRANSPORT=ws` and `VITE_WS_URL` are set). Both scope delivery by `recipientId` and `department` (`Principal` receives all).

See [`docs/BACKEND_API_CONTRACT.md`](./docs/BACKEND_API_CONTRACT.md), [`docs/DATABASE_SCHEMA.md`](./docs/DATABASE_SCHEMA.md), and [`docs/api/openapi.yaml`](./docs/api/openapi.yaml) for full endpoint payloads, ERD, server enforcement rules, and `curl` smoke tests.

---

## 11. Design System, Accessibility & Motion Architecture

- **Institutional Palette ([`src/styles/variables.css`](./src/styles/variables.css)):**
  - **Dark Theme (`html.dark`, default):** Primary canvas `#0F172A`, elevated panels `#1E293B`, hairline borders `#334155`, primary headings `#F8FAFC`, metadata `#94A3B8`, sky-blue accent `#38BDF8`, and gradient role badges (`Principal`, `HOD · Faculty`, `Faculty`, `Teaching Intern`).
  - **Light Theme (`html.light`):** Clean slate gradient (`#ffffff` -> `#eaf1fa`), crisp `#ffffff` surfaces, navy primary `#0a4174`, high-contrast typography (`#0f172a` / `#475569`).
- **Responsive Breakpoints:** Designed cleanly across large monitors (`>=1680px`), laptops (`1024px–1440px`), tablets (`<=1020px`), and compact phones (`390×844` with zero horizontal overflow and swipe-to-close navigation drawer).
- **60fps Navigation & Body Choreography:**
  - `DashboardShell.jsx` maintains a flush-left persistent navigation rail (`264px`) collapsing smoothly via a **1-shot GPU FLIP** (`translate3d` — avoiding CSS grid track transitions) and marking collapsed nav regions `inert`.
  - `SidebarMotionContext` measures active navigation coordinates across route changes and glides `.dash-nav-glider` vertically (`250ms cubic-bezier(0.22, 1, 0.36, 1)`) via Web Animations API GPU `transform`.
  - Paginated timetable views (`25` rows/page) keep layout and paint workloads minimal.
- **Accessibility:** `.skip-link`, clear `2px` `:focus-visible` focus rings, native top-layer `<dialog>` modals ([`Modal.jsx`](./src/components/common/Modal.jsx)), ARIA live toast/status regions, `prefers-reduced-motion` support, and clean print stylesheets (`no-print`).

---

## 12. Project Documentation Files

| Document | Path | Audience |
| :--- | :--- | :--- |
| **Frontend Architecture & Technical Documentation** | [`docs/FRONTEND_DOCUMENTATION.md`](./docs/FRONTEND_DOCUMENTATION.md) | Developers & reviewers |
| **Backend Integration & API Contract Guide** | [`docs/BACKEND_API_CONTRACT.md`](./docs/BACKEND_API_CONTRACT.md) | Backend engineers |
| **Database Schema & ERD** | [`docs/DATABASE_SCHEMA.md`](./docs/DATABASE_SCHEMA.md) | Backend engineers & reviewers |
| **OpenAPI 3.0.3 Schema** | [`docs/api/openapi.yaml`](./docs/api/openapi.yaml) | Swagger / Postman / API codegen |
| **Word Specification Document (`.docx`)** | [`docs/Intelli_Leave_Frontend_Documentation.docx`](./docs/Intelli_Leave_Frontend_Documentation.docx) | Institutional & academic submission |
| **Frontend QA Guide (`.pdf`)** | [`docs/Intelli_Leave_Frontend_QA_Guide.pdf`](./docs/Intelli_Leave_Frontend_QA_Guide.pdf) | Manual testing & demo walkthrough |

---

## 13. Standalone Demo Boundaries

When running without a backend (`mockmode=true` or `VITE_DATA_SOURCE=auto` with empty `VITE_API_BASE_URL`):
1. **Single-Browser Persistence:** Records in `localStorage`/`sessionStorage` stay scoped to that browser profile and do not sync across separate physical devices until connected to the backend API.
2. **Client-Side Demonstration Auth:** `ProtectedRoute` and `MOCK_USERS` model role boundaries locally; live deployment should enable `VITE_DATA_SOURCE=api` with server-verified JWT/HTTP-only cookies and backend RBAC checks.
3. **File Attachment Metadata:** In offline demo mode, `ApplyLeavePage` validates `.pdf`/`.jpg`/`.png` metadata locally; when backend API mode is active, attachments submit as `multipart/form-data`.
4. **Local AI Assistant:** [`AiAssistantPage.jsx`](./src/pages/dashboards/faculty/AiAssistantPage.jsx) answers queries deterministically from loaded context state without external LLM API keys.
