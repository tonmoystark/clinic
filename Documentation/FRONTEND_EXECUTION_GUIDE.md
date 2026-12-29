# Frontend Execution & Implementation Guide
**Project:** Multi-Branch Doctor Chamber & Live Token Management System  
**Prerequisite Status:** Backend Phases 1–4 Complete (`app/api/**`), Auth (`/login`, `/signup`) & `components/ui/` Pre-Installed  
**Target Architecture:** Next.js App Router (`app/**`) + TanStack Query v5 + Zustand + Pusher Client + shadcn/ui + `react-to-print` (No Server Actions)

---

## 1. Golden Rule of Build Order
Never build feature pages before the shared data layer, state store, and role-protected layouts exist. Build from the **inside out** in 8 strict phases so every screen shares the same API client, TanStack Query keys, queue/Pusher invalidation, notification handling, bilingual helpers, and clinical design tokens:

1. **Phase 1:** Packages, Clinical Theme, Fonts, Client Store & Core Client Infrastructure (`lib/`, `stores/`, `components/providers/`)
2. **Phase 2 (Backend Layer 5):** Centralized Query Key Factory, TanStack Query Hooks & Real-Time Pusher Sync (`hooks/queries/`, `hooks/use-live-queue-sync.ts`)
3. **Phase 3:** Role-Based `<Suspense>` Guards, Role Router & Shared Authenticated Shell (`lib/require-auth.ts`, `app/(dashboard)/layout.tsx`, `components/layout/`)
4. **Phase 4:** Doctor Admin Setup — Branches, Weekly Schedules & Employees (`app/(dashboard)/doctor/branches`, `doctor/employees`)
5. **Phase 5:** Live Token Engine UI, Walk-In Desk & Waiting Room TV Display (`doctor`, `employee`, `queue-display/[branchId]`)
6. **Phase 6:** Patient Self-Service Portal (`patient`, `patient/book`, `patient/profile`, `patient/prescriptions`, `patient/reports`)
7. **Phase 7:** Split-Screen Consultation, A4 Prescription Print, Supervised Edit Approvals & Audit Logs (`doctor/consult/[tokenId]`, `doctor/patients`, `doctor/edit-requests`, `doctor/audit-logs`)
8. **Phase 8:** In-App Notification Center (shared top-header bell, unread count, read actions, and private Pusher notifications)
9. **Phase 9:** Doctor Analytics & Operational Reporting (`/doctor/analytics`, range filters, branch filters, read-only overview queries)

---

## 2. Step-by-Step Execution Checklist

### Phase 1: Foundation, Theme, Fonts & Client Infrastructure
Install packages and set up client-only infrastructure before writing hooks or pages:

- [x] **Install Frontend Packages:**
  ```bash
  npm install @tanstack/react-query @tanstack/react-query-devtools zustand pusher-js react-hook-form @hookform/resolvers react-to-print
  ```
  *(Note: `shadcn/ui` primitives, `lucide-react`, `date-fns`, `zod`, and Base UI `components/ui/toast.tsx` are already installed.)*
- [x] **Clinical Visual Theme & Typography (`app/globals.css`, `app/layout.tsx`):**
  - Load `Plus Jakarta Sans` (English) and `Hind Siliguri` (Bangla) via `next/font/google` in `app/layout.tsx`.
  - Tune semantic CSS tokens in `app/globals.css` to the "Calm Medical Precision" palette (Deep Clinical Teal `#0F766E` primary, Soft Alabaster `#F8FAFC` canvas, crisp `#FFFFFF` cards, `1px` `#E2E8F0` borders, Bangla `line-height: 1.65`).
- [x] **`lib/api-client.ts`** — Typed `apiFetch<T, M>(url, options)` wrapper over `fetch` (with `credentials: "include"`) that unwraps `{ success: true, data, meta }` and throws a typed `ApiClientError(code, message, status, details)` on `{ success: false, error }`.
- [x] **`lib/i18n.ts`** — Lightweight bilingual (`en` | `bn`) dictionary helper + `formatNumber(value, locale)` using `new Intl.NumberFormat("bn-BD")` for token numbers and KPIs.
- [x] **`lib/pusher-client.ts`** — Singleton browser `pusherClient` factory using `NEXT_PUBLIC_PUSHER_KEY` & `NEXT_PUBLIC_PUSHER_CLUSTER` (gracefully returns `null` when env vars are empty so local dev never crashes).
- [x] **`stores/use-app-store.ts`** — Persisted Zustand store containing **UI-only state** (never API data):
  - `activeBranchId: string | null`
  - `activeDate: string` (`YYYY-MM-DD`, initialized to today in `Asia/Dhaka`)
  - `locale: "en" | "bn"`
  - `soundEnabled: boolean` (optional chime on `IN_ROOM`)
  - `prescriptionDrafts: Record<string, DraftRxPayload>` (keyed by `tokenId`)
- [x] **`components/providers/QueryProvider.tsx`** — Wraps app in `QueryClientProvider` (with sensible `staleTime`, `retry: 1`, and dev-only `ReactQueryDevtools`) and mounts inside `app/layout.tsx`.

---

### Phase 2: Layer 5 — TanStack Query Hooks & Real-Time Sync (`hooks/`)
Build all query and mutation hooks once so UI components stay clean and declarative:

- [x] **`hooks/queries/keys.ts`** — Centralized `queryKeys` factory (`branches`, `branchDetail`, `branchSchedule`, `employees`, `patients`, `patientDetail`, `patientMe`, `editRequests`, `tokens`, `publicQueue`, `tokenStats`, `prescriptions`, `prescriptionDetail`, `reports`, `auditLogs`, `notifications`, `notificationUnreadCount`).
- [x] **Notification query hooks** — Implement typed hooks for `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/[id]/read`, and `PATCH /api/notifications/read-all`.
- [x] **`hooks/queries/use-branches.ts`** — `useBranches(date, includeInactive)`, `useBranchDetail(id, date)`, `useBranchSchedule(id)`, `useCreateBranch()`, `useUpdateBranch()`, `useUpsertBranchSchedule()`.
- [x] **`hooks/queries/use-employees.ts`** — `useEmployees(filters)`, `useCreateEmployee()`, `useUpdateEmployeeStatus()`.
- [x] **`hooks/queries/use-patients.ts`** — `usePatients(filters)`, `usePatientDetail(id)`, `usePatientMe()`, `useCreateWalkInPatient()`, `useUpdatePatientMe()`, `useUpdatePatient()`, `useEditRequests(filters)`, `useCreateEditRequest()`, `useReviewEditRequest()`.
- [x] **`hooks/queries/use-tokens.ts`** — `useTokens(branchId, date, status)`, `usePublicQueue(branchId, date)`, `useTokenStats(branchId, date)`, `useCreateToken()`, `useUpdateTokenStatus()`, `useShiftTokenBranch()`.
- [x] **`hooks/queries/use-prescriptions.ts`** — `usePrescriptions(filters)`, `usePrescriptionDetail(id)`, `useCreatePrescription()`, `useUpdatePrescription()`.
- [x] **`hooks/queries/use-reports.ts`** — `useReports(filters)` + `useUploadReport()` (3-step orchestrated mutation: `POST /api/reports/sign-upload` → direct XHR/fetch upload to Cloudinary with progress callback → `POST /api/reports`).
- [x] **`hooks/queries/use-audit-logs.ts`** — `useAuditLogs(filters)`.
- [x] **`hooks/use-live-queue-sync.ts`** — Subscribes to Pusher `branch-${branchId}-${date}` on `token:created`, `token:updated`, and `token:shifted`; invalidates `tokens`, `publicQueue`, `tokenStats`, and `branches` queries, and plays an optional audio chime on `IN_ROOM`.
- [x] **`hooks/use-live-notifications.ts`** — Subscribes to private Pusher channel `private-notifications-${userId}` for `notification:new`; invalidates notification list/unread-count queries and shows a concise toast.

### Phase 3: Role Guards, Role Router & Shared App Shell
Wire authentication, role isolation (compatible with Next.js 16 `cacheComponents: true`), and the persistent layout shell:

- [x] **Upgrade `lib/require-auth.ts`** — Load fresh `User` (`role`, `banned`, `employeeProfile.status`, `patientProfile`) from Prisma, add `requireRole(allowedRoles)` and `getRoleHomePath(role)` (`DOCTOR_ADMIN` → `/doctor`, `EMPLOYEE` → `/employee`, `PATIENT` → `/patient`).
- [x] **Update `app/dashboard/page.tsx`** — Redirect authenticated users straight to their role home (or `/pending-approval` if `EMPLOYEE` is `PENDING`; show suspended screen if `banned === true`).
- [x] **Create `app/pending-approval/page.tsx`** — Clean holding page for unapproved `EMPLOYEE` accounts with `<LogoutButton />`.
- [x] **Create Role Layouts (with `<Suspense>` guards):**
  - `app/(dashboard)/layout.tsx` — Authenticated shell mounting `AppSidebar`, `TopHeader`, `LiveQueueSyncProvider`, and `PatientSearchCommand`.
  - `app/(dashboard)/doctor/layout.tsx` — Enforces `DOCTOR_ADMIN` only.
  - `app/(dashboard)/employee/layout.tsx` — Enforces active `EMPLOYEE` only.
  - `app/(dashboard)/patient/layout.tsx` — Enforces `PATIENT` only.
- [x] **Shared Layout Components (`components/layout/`):**
  - `AppSidebar.tsx` — Role-filtered navigation links + active route highlight + mobile drawer.
  - `TopHeader.tsx` — Persistent Branch Switcher (`useBranches` + auto-select first active branch in Zustand), Date Picker, Language Toggle (`EN` / `বাংলা`), `Ctrl+K` quick-search trigger (staff/doctor only), and User Menu with `<LogoutButton />`.
  - `LiveQueueSyncProvider.tsx` — Mounts queue `useLiveQueueSync(activeBranchId, activeDate)` and private `useLiveNotifications(userId)` synchronization globally for `(dashboard)`.
- [x] **`components/patients/PatientSearchCommand.tsx`** — Global `Ctrl+K` / `Cmd+K` shadcn `<Command />` palette searching `GET /api/patients?search=...` by name, phone, or `PT-YYYY-XXXX` code and jumping straight to the patient dossier.

---

### Phase 4: Admin Setup — Branches, Schedules & Employees (`DOCTOR_ADMIN`)
Build the doctor's setup pages first so real branches, schedules, and staff exist before testing live queues:

- [x] **`app/(dashboard)/doctor/branches/page.tsx`**
  - Displays branch cards with today's capacity bar (`bookedCount / dailyTokenLimit`, `remainingTokens`, `isOpenOnDate`, active staff count).
  - **Create / Edit Branch Dialog** (`createBranchSchema` / `updateBranchSchema` → `POST /api/branches`, `PATCH /api/branches/[id]`).
  - **7-Day Weekly Schedule Sheet/Dialog** (`Sun–Sat` active toggles + 24h `startTime`/`endTime` pickers + live estimated weekly capacity → `PUT /api/branches/[id]/schedule`).
- [x] **`app/(dashboard)/doctor/employees/page.tsx`**
  - Status filter tabs (`All`, `Pending`, `Active`, `Suspended`) using `meta.counts` badges + branch filter & search.
  - **Add Employee Dialog** (`createEmployeeSchema` → `POST /api/employees`).
  - **Approve / Assign Branch Dialog** & **Suspend Confirmation Dialog** (warning about immediate Better-Auth session revocation → `PATCH /api/employees/[id]/status`).

---

### Phase 5: Live Token Desk, Walk-In Flow & Waiting Room Display
Build the highest-priority real-time queue workspace shared between `DOCTOR_ADMIN` and `EMPLOYEE`:

- [x] **Shared Token Components (`components/tokens/`):**
  - `TokenStatusBadge.tsx` — Semantic badges (`UPCOMING` with next-in-line pulse dot, `IN_ROOM`, `CHECKED`, `ABSENT`, `FAILED`) + `NEW`/`OLD` pill.
  - `StaffTokenTable.tsx` — Actionable queue table with status filters, highlighted `IN_ROOM` row ring, quick status transition buttons (`PATCH /api/tokens/[id]/status`), **Shift Branch** action, and Doctor-only **Consult** button.
  - `WalkInTokenModal.tsx` — Phone/name/code lookup (`GET /api/patients?search=...`); if found, calls `POST /api/tokens`; if new walk-in, chains `POST /api/patients` → `POST /api/tokens`.
  - `ShiftBranchModal.tsx` — Target branch & date selector showing live remaining capacity (`GET /api/branches?date=...`) before calling `PATCH /api/tokens/[id]/shift-branch`.
  - `MaskedQueueBoard.tsx` — Privacy-safe waiting room board rendering `GET /api/tokens/queue` (zero PII).
- [x] **`app/(dashboard)/doctor/page.tsx`** — Daily KPI strip (`GET /api/tokens/stats`: Booked, Remaining, Checked, New vs. Old, Prescriptions Issued) + `StaffTokenTable` + Walk-In button.
- [ ] **Live Operational Strip completion** — Extend the doctor dashboard to consume `pendingEditRequestCount`, `pendingEmployeeCount`, and `checkedWithoutPrescriptionCount` from `GET /api/tokens/stats`; retain existing branch/date Pusher invalidation.
- [x] **`app/(dashboard)/employee/page.tsx`** — High-speed Reception Queue Board + KPI bar + `WalkInTokenModal` + `ShiftBranchModal`.
- [x] **`app/(dashboard)/employee/patients/page.tsx`** — Patient search directory for registration and demographic edit requests only. Staff cannot access dossiers, visit history, prescriptions, or diagnostic reports.
- [x] **`app/queue-display/[branchId]/page.tsx`** — Full-screen Waiting Room TV/Kiosk display (authenticated session) showing large **"Now Serving: Token #XX"**, next 5 upcoming tokens, bilingual numerals, optional sound chime, and live Pusher updates via `useLiveQueueSync`.

---

### Phase 6: Patient Self-Service Portal (`PATIENT`)
Build the patient-facing onboarding, booking, live queue, prescriptions, and report upload experience:

- [x] **`app/(dashboard)/patient/profile/page.tsx`** — Consumes `GET /api/patients/me`; renders first-time profile setup (`createSelfPatientSchema`) when `profile === null` or demographic edit form (`updateSelfPatientSchema`) via `PATCH /api/patients/me`.
- [x] **`app/(dashboard)/patient/page.tsx`** — Onboarding banner if `!meta.profileCompleted`, Hero Active Token Card (`Your Token`, `Currently Inside`, `Patients Ahead`, `Estimated Turn`, branch address), Quick Book CTA, and live `MaskedQueueBoard`.
- [x] **`app/(dashboard)/patient/book/page.tsx`** — Step-by-step flow: Select Branch → Pick Date (disabling closed weekdays where `BranchSchedule.isActive === false` and past dates) → Show remaining tokens → Optional chief complaint → Confirm (`POST /api/tokens`).
- [x] **`app/(dashboard)/patient/prescriptions/page.tsx`** — Patient's digital prescription history (`GET /api/prescriptions`) + A4 Print Sheet modal (`GET /api/prescriptions/[id]` + `react-to-print`).
- [x] **`app/(dashboard)/patient/reports/page.tsx`** — `components/reports/ReportUploadDropzone.tsx` (drag-and-drop PDF/image, upload progress bar, `useUploadReport()` mutation) + filterable report gallery (`LAB`, `IMAGING`, `PREVIOUS_RX`) with PDF/image preview modal.

---

### Phase 7: Consultation Workspace, A4 Rx Print, Approvals & Audit Logs (`DOCTOR_ADMIN`)
Complete the doctor's clinical and governance workflows:

- [x] **`components/prescriptions/PrescriptionBuilder.tsx`**
  - Vitals bar (`BP`, `Pulse`, `Temp`, `Weight`, `Height`, `SpO2`).
  - Symptoms, Diagnosis, Recommended Tests tag input, Advice, Follow-up date picker.
  - Dynamic Medicine rows with one-click dosage/meal/duration chips (`1+0+1`, `1+1+1`, `0+0+1`, `After Meal / খাবারের পর`, `Before Meal / খাবারের আগে`, `7 Days`, `15 Days`, `Continue`) and reorder/remove controls.
  - Auto-saves unsaved edits to Zustand `prescriptionDrafts[tokenId]` and clears on submit.
  - Enforces & displays `effectiveIsLocked` / 24-hour `autoLockAt` lock status + **"Save & Lock"** button.
- [x] **`components/prescriptions/PrescriptionPrintA4.tsx`** — Clean A4 print-only clinical letterhead (chamber branch info, `RX-YYYY-XXXXX`, patient demographics, vitals, diagnosis, English medicine table for pharmacy safety, tests, advice, follow-up) triggered via `react-to-print`.
- [x] **`app/(dashboard)/doctor/consult/[tokenId]/page.tsx`** — 40/60 split-screen workspace: Left panel loads patient dossier, chronic allergy alert banner, past prescriptions timeline, and Cloudinary report previews (`GET /api/patients/[id]`); Right panel mounts `PrescriptionBuilder` + one-click **Save & Print A4** + **Mark Checked** (`PATCH /api/tokens/[id]/status`).
- [x] **`app/(dashboard)/doctor/patients/page.tsx` & `app/(dashboard)/doctor/patients/[id]/page.tsx`** — Full patient directory + direct demographic edit dialog (`PATCH /api/patients/[id]`) + Doctor report upload (`ReportUploadDropzone`).
- [x] **`app/(dashboard)/doctor/edit-requests/page.tsx` & `components/patients/EditDiffReviewCard.tsx`** — Pending/Approved/Rejected tabs (`meta.counts`), side-by-side **Current vs. Proposed** diff table, employee reason, optional `reviewNote`, and **Approve / Reject** actions (`PATCH /api/patients/edit-requests/[id]/review`).
- [x] **`app/(dashboard)/doctor/audit-logs/page.tsx`** — Paginated compliance viewer (`GET /api/audit-logs`) with `actorRole`, `entityType`, `action`, and `Asia/Dhaka` date-range filters, summary KPI cards (`meta.summary`), and expandable JSON `beforeState` / `afterState` diff drawer.

### Phase 8: In-App Notification Center
Build the notification experience after the existing dashboard shell and shared Pusher infrastructure are stable:

- [x] **Shared Notification Types (`hooks/queries/types.ts`)** — Add notification type, payload, read state, entity reference, timestamps, pagination metadata, and unread-count response types.
- [x] **`hooks/queries/use-notifications.ts`** — Implement:
  - `useNotifications(filters)` → `GET /api/notifications`
  - `useUnreadNotificationCount()` → `GET /api/notifications/unread-count`
  - `useMarkNotificationRead()` → `PATCH /api/notifications/[id]/read`
  - `useMarkAllNotificationsRead()` → `PATCH /api/notifications/read-all`
- [x] **`components/layout/NotificationCenter.tsx`** — Add a top-header notification bell with unread badge, filterable list/drawer, relative timestamps, unread styling, entity/status indicators, pagination, and **Mark all as read**.
- [x] **Private Pusher Integration** — Complete recipient-private channel authorization and subscribe the authenticated dashboard shell to `private-notifications-${userId}`.
- [x] **Live Cache & Toast Behavior** — Handle `notification:new` by invalidating notification list/unread-count queries and showing a concise Base UI toast without duplicating persisted rows.
- [x] **Role-Specific Entry State** — Render the same notification center in doctor, employee, and patient shells; adapt no route permissions and show only server-scoped recipient notifications.
- [x] **Verification** — Test unread count, individual read, mark-all-read, private-channel isolation, Pusher fallback, and notification appearance for each role trigger.

### Phase 9: Doctor Analytics & Operational Reporting
Build after the existing dashboard shell and live operational strip:

- [ ] **Analytics types & query hooks** — Add typed `GET /api/analytics/overview` data types, centralized query keys, and a TanStack Query hook with `from`, `to`, and `branchId` filters.
- [ ] **Doctor Analytics Route** — Add `app/(dashboard)/doctor/analytics/page.tsx`, protected by the existing `DOCTOR_ADMIN` layout.
- [ ] **Range and Branch Filters** — Default to the last 7 inclusive Asia/Dhaka dates; allow `branchId` or `"all"`; validate reversed ranges and show the backend's 90-day limit error.
- [ ] **Analytics Visualizations** — Render KPI totals, daily time series, branch utilization/capacity, lunch impact, cross-branch mobility, clinical completeness, and governance/audit rollups.
- [ ] **No Live Pusher Subscription** — The analytics page must not subscribe to queue Pusher channels or invalidate analytics queries from live queue events; refresh explicitly or by normal query invalidation.
- [ ] **Deferred Metrics** — Do not render wait-time or consultation-duration metrics until backend `calledAt` and `checkedAt` timestamps exist.
- [ ] **Verification** — Verify doctor-only access, 7-day default, 90-day limit, reversed-range handling, branch `"all"` behavior, responsive charts/tables, and no Pusher dependency.

---

## 3. Quality & Verification Gate (Run After Each Phase)
Before moving to the next phase, confirm:
1. `npx tsc --noEmit` exits with **0 errors**.
2. `npx eslint` passes with **0 errors and 0 warnings** on all new/modified files.
3. **Role isolation check:** Verify `DOCTOR_ADMIN`, `EMPLOYEE`, and `PATIENT` cannot access each other's route groups and redirect cleanly.
4. **Bilingual & responsive check:** Toggle `EN` ↔ `বাংলা` and test mobile (`375px`) + desktop (`1280px+`) layouts.
5. **Real-time check (Phases 5+):** Open Doctor/Employee desk and Patient portal side-by-side in two browsers to confirm Pusher events invalidate queues live.
6. **Notification check (Phase 8):** Trigger one patient, employee, and doctor/admin notification and verify private-channel delivery, unread count, individual read, mark-all-read, and persisted REST retrieval.
7. **Analytics check (Phase 9):** Verify the doctor-only analytics route, 7-day default, 90-day limit, reversed-range handling, branch `"all"` behavior, range-based charts/tables, and absence of live Pusher dependency.

---

## 4. Feature Enhancement Checklist: Lunch Break Timing UI
Build sequentially after the 5-step backend lunch-break API is in place so doctors can configure lunch hours and patients see them across booking & live queues:

- [x] **Shared Query Types (`hooks/queries/types.ts`)** — Add `lunchStartTime: string | null` and `lunchEndTime: string | null` to `BranchScheduleItem` and `PublicQueueMeta["scheduleForDate"]`.
- [x] **Doctor Schedule Editor (`components/branches/BranchScheduleSheet.tsx` & `app/(dashboard)/doctor/branches/page.tsx`)** — Add `lunchStartTime` / `lunchEndTime` time inputs per weekday (plus clear/disable lunch toggle), validate with `upsertScheduleSchema`, subtract lunch break duration from live weekly hours/capacity preview, and display lunch hours on branch schedule cards.
- [x] **Patient Booking Flow (`app/(dashboard)/patient/book/page.tsx`)** — Display configured lunch breaks on branch cards and the booking summary, and show actionable `LUNCH_BREAK_CONFLICT` / `CHAMBER_SLOTS_FULL` error messages.
- [x] **Masked Queue & Patient Dashboard (`components/tokens/MaskedQueueBoard.tsx` & `app/(dashboard)/patient/page.tsx`)** — Display chamber hours and configured lunch-break notice on the patient queue and active-token dashboard.

### Phase 10: WhatsApp Alerts (Planned / Not Implemented)
Build this only after backend/provider approval:

- [ ] Add patient opt-in and WhatsApp preference UI.
- [ ] Add WhatsApp delivery-status presentation and retry/error handling if the product requires user-visible feedback.
- [ ] Add booking, branch-shift, and turn-proximity alert triggers through the backend integration.
- [ ] Verify consent, provider configuration, deduplicated delivery, fallback behavior, and privacy controls.
