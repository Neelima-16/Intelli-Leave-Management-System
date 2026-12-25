# Backend Integration & API Contract Guide

> **For Backend Teammate** — Everything required to connect a Node/Express, Fastify, NestJS, Django, or Spring Boot backend to the Intelli Leave Management React frontend cleanly without modifying React UI components.

---

## 1. Quick Start & Frontend Connection Switch

The frontend ships with a **dual-mode data adapter** (`src/services/*` + `src/hooks/*`):

| Variable | Standalone Demo Default | Connected Backend Mode |
| :--- | :--- | :--- |
| `mockmode` | `true` (browser `localStorage`) | `false` (connects to `/api/v1`) |
| `VITE_DATA_SOURCE` | `auto` | `auto` (respects `mockmode`) or `api` |
| `VITE_API_BASE_URL` | *(empty)* → uses browser `localStorage` | `/api/v1` (via Vite proxy) or `http://localhost:8080/api/v1` |
| `VITE_PROXY_TARGET` | `http://localhost:8080` | Your running backend port (`npm run dev` proxies `/api/*` automatically) |
| `VITE_AUTH_STRATEGY` | `hybrid` | `hybrid` (Bearer + Cookie), `bearer`, or `cookie` |
| `VITE_CSRF_COOKIE_NAME` | `XSRF-TOKEN` | Cookie name if using cookie+CSRF protection |
| `VITE_CSRF_HEADER_NAME` | `X-XSRF-TOKEN` | Header sent automatically on `POST`/`PATCH`/`PUT`/`DELETE` |
| `VITE_REALTIME_TRANSPORT` | `sse` | `sse` (`/api/v1/events`), `ws` (`VITE_WS_URL`), or `off` |

Copy `.env.example` to `.env.local` in the project root:
```bash
mockmode=false
VITE_DATA_SOURCE=auto
VITE_API_BASE_URL=/api/v1
VITE_PROXY_TARGET=http://localhost:8080
VITE_AUTH_STRATEGY=hybrid
VITE_REALTIME_TRANSPORT=sse
```
Run `npm run dev` (`vite --host` on port `5173`): every `/api/...` request forwards to `http://localhost:8080/api/...` with zero CORS errors.

---

## 2. Frontend Hook & Service Layers Already Wired

- **HTTP Core:** [`src/services/apiClient.js`](../src/services/apiClient.js)
  - Handles JSON and `multipart/form-data` automatically (`FormData` for leave supporting attachments).
  - Attaches `Authorization: Bearer <accessToken>`, `credentials: 'include'`, and CSRF header cleanly.
  - Performs single-flight token refresh (`POST /api/v1/auth/refresh`) on HTTP `401`; clears session via `subscribeUnauthorized` if refresh fails.
  - Normalizes server errors from `{ code, message, details }`.
- **Feature Services (`src/services/`):**
  - `authService.js`, `leaveService.js`, `coverService.js`, `timetableService.js`, `directoryService.js`, `notificationService.js`, `supportService.js`
- **React Hooks (`src/hooks/`):**
  - `useAuth()`, `useLeaveManagement()`, `useApiMutation()`, `useBackendStatus()`, `useRealtimeEvents()`, plus composable `useAuthActions()`, `useLeaveActions()`, `useCoverActions()`, `useApprovalActions()`, `useTimetableActions()`, `useDirectoryActions()`, `useNotificationActions()`, `useSupportActions()`.
- **Full OpenAPI Schema:** [`docs/api/openapi.yaml`](./api/openapi.yaml)
- **Database Provider Configuration (`backend/.env`):** Defaults to PostgreSQL + Prisma 7 (`DB_PROVIDER=postgres`, `DATABASE_URL`). Set `DB_PROVIDER=mongodb` with `MONGODB_URI` and `MONGODB_DB_NAME` to run all endpoints unchanged against MongoDB; `GET /api/v1/health` reports the active `provider`.

---

## 3. Authentication & Error Response Format

### 3.1 Normalized Error Payload (Required on HTTP `4xx`/`5xx`)
All client error banners expect JSON in this shape:
```json
{
  "code": "INVALID_PASSWORD",
  "message": "Incorrect password for this account. Please verify and try again.",
  "details": {}
}
```

### 3.2 Supported Auth Modes
1. **JWT Bearer (`accessToken` + `refreshToken`):** Return `{ accessToken, refreshToken, user, redirectTo }` from `POST /api/v1/auth/login`. Frontend stores tokens matching `rememberMe` (`localStorage` vs `sessionStorage`) and calls `POST /api/v1/auth/refresh` on `401`.
2. **HTTP-only Cookies (`credentials: 'include'`):** Set HTTP-only session/refresh cookies on login response and return `{ user, redirectTo }` cleanly. Optionally issue an `XSRF-TOKEN` readable cookie; frontend reads it automatically and sends `X-XSRF-TOKEN`.

---

## 4. Critical Server Business Rules to Enforce

1. **Workspace Hydration (`GET /api/v1/workspace/bootstrap`):**
   Returns `{ facultyDirectory, timetables, leaveApplications, coverRequests, coverAssignments, approvalHistory, notifications }` scoped to the signed-in role (`Faculty`: own dept peers/requests; `HOD`: own dept; `Principal`: institution-wide). If `/workspace/bootstrap` is omitted (`404`), the frontend automatically falls back cleanly to parallel `GET /directory`, `GET /timetable`, `GET /leaves`, and `GET /notifications` calls!
2. **Semester Leave Balances (Authoritative on Server):**
   - **Casual Leave (CL):** `6 days / semester` (`CSE-III-2026-27`). Pending CL applications never deduct from `remainingDays` until `Approved by Principal`. Excess CL requires `salaryDeductionAcknowledged: true`.
   - **Special Casual Leave (SCL):** `8 days / semester`. Pending requests display separately (`pendingDays`), approved days deduct against `8`, **never reduce CL balance**, and requests exceeding `8` days are **allowed without blocking or salary deduction** (tracked cleanly in `sclEntitlementSnapshot.overQuotaDays`).
   - **Withdraw / Cancel (`POST /api/v1/leaves/:id/withdraw`):** Cancelled approved leaves must restore CL/SCL balances and release `coverAssignments`, notifying assigned substitutes.
3. **100% Class Cover Gate & Same-Department Verification:**
   - Extract `affectedClasses` cleanly from the applicant's active semester timetable (`5th Semester` vs `6th Semester` isolated strictly!).
   - Reject `POST /api/v1/leaves/:id/submit` and final approvals if any affected period lacks an `Accepted` conflict-free substitute in the same department.
4. **Two-Tier Review & HOD Self-Approval Bypass:**
   - Normal Faculty leaves: `Awaiting HOD Approval` → HOD approves (`Forwarded to Principal`) → Principal approves (`Approved by Principal`).
   - Teaching HOD self-leaves (`Dr. D. Prasad`, `roles: ['HOD', 'Faculty']`): Submitting transitions directly to **`Awaiting Independent Review`**, bypassing HOD review so HOD cannot self-approve! Only `Principal` can decide.
5. **Protected Primary Accounts on Delete (`DELETE /api/v1/directory/:memberId`):**
   - Reject deletions targeting signed-in caller, `MIC-PRI-001` (Principal), or `1382` (`prasad.1382@mictech.edu.in`), and restrict HOD deletion scope to their own department (`Faculty`/`Intern`/`Staff` only).
6. **File Attachment Uploads (`POST /api/v1/leaves`):**
   - Accept BOTH `application/json` (when no file attached) AND `multipart/form-data` (`supportingFile` field + form string fields) when a supporting document (`.pdf`, `.jpg`, `.png`) is selected.

---

## 5. Real-Time Push Events (`SSE` / `WebSocket`)

Emit events cleanly so connected dashboards auto-refresh without polling:

- **SSE endpoint:** `GET /api/v1/events` (`Content-Type: text/event-stream`)
- **Supported Event Names:**
  - `leave.updated`
  - `cover.updated`
  - `notification.created`
  - `timetable.updated`
  - `directory.updated`
  - `sync.required`

Example SSE frame:
```text
event: notification.created
data: {"recipientId":"2159","leaveApplicationId":"LV-2026-046"}

```

---

## 6. Quick Backend Smoke Test (`curl`)

```bash
# 1. Health check
curl -i http://localhost:8080/api/v1/health

# 2. Login
curl -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"identifier":"prasad.1382@mictech.edu.in","password":"CSE@1382","rememberMe":true}'

# 3. Bootstrap workspace (pass accessToken from login)
curl http://localhost:8080/api/v1/workspace/bootstrap \
  -H "Authorization: Bearer <ACCESS_TOKEN>"

# 4. Helpdesk contact form inquiry
curl -X POST http://localhost:8080/api/v1/support/inquiries \
  -H "Content-Type: application/json" \
  -d '{"name":"Faculty Tester","department":"CSE","email":"test@mictech.edu.in","message":"API check"}'
```
