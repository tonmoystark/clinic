# Frontend Product Requirements Document (PRD)
**Project:** Multi-Branch Doctor Chamber & Live Token Management System  
**Document Version:** 1.1
**Date:** December 29, 2026
**Target Stack:** Next.js (App Router), React, TypeScript, TanStack Query, Zustand, Pusher Client, shadcn/ui, Tailwind CSS, `react-to-print`

> **Implementation status:** The frontend features described in this document are implemented for the current scope, including in-app notifications. WhatsApp is **planned but not implemented**; no WhatsApp opt-in, preference, provider, or alert UI is currently part of the application.

---

## 1. Executive Summary & Frontend Vision
The frontend is a high-speed, bilingual (**English & বাংলা**), role-adaptive clinical web application connecting directly to the RESTful Next.js Route Handlers (`app/api/**`) via **TanStack Query** (no Server Actions). 

It serves three distinct user experiences under a unified design system:
1. **Doctor / Admin Command Center (`DOCTOR_ADMIN`):** Rapid clinical consultation workspace, live multi-branch queue control, structured prescription builder with one-click A4 printing, employee governance, demographic edit approvals, audit log inspection, and range-based operational analytics.
2. **Staff / Compounder Reception Desk (`EMPLOYEE`):** High-throughput walk-in token registration, live waiting room queue triage (`IN_ROOM`, `CHECKED`, `ABSENT`), cross-branch patient transfers, demographic edit-request submission, and role-specific account/branch notifications.
3. **Patient Self-Service Portal (`PATIENT`):** Frictionless online appointment booking, privacy-masked live queue tracker ("How many patients ahead of me?"), diagnostic report uploader (Cloudinary), digital prescription archive, and real-time token/clinical notifications.

---

## 2. Frontend Architecture & State Boundaries

### 2.1 Technology & Responsibility Matrix
| Layer | Tool / Library | Strict Responsibility |
| :--- | :--- | :--- |
| **Routing & Layouts** | Next.js App Router | Role-based route groups (`(auth)`, `(dashboard)`) with `<Suspense>` Server Component layout session & role guards (Next.js 16 `cacheComponents` compatible) |
| **UI Component System** | **shadcn/ui** + Lucide Icons | Pre-installed accessible primitives in `components/ui/` (Dialogs, Drawers, Data Tables, Command Palette, Badges, Base UI Toasts) |
| **Server State & Cache** | **TanStack Query v5** | All `GET` queries and `POST/PATCH/PUT` mutations against `/api/**`; optimistic updates & cache invalidation |
| **Real-Time Sync** | **Pusher JS (`pusher-js`)** | Subscribes to public queue channels and recipient-private notification channels; invalidates queue and notification TanStack Query keys |
| **Analytics** | TanStack Query + Recharts | Fetches read-only range/branch aggregates from `/api/analytics/overview`; no live queue Pusher subscription |
| **Notifications** | TanStack Query + Pusher + Base UI Toast | Displays persisted recipient-scoped notifications, unread counts, mark-read actions, and live `notification:new` toasts |
| **Client & Draft State** | **Zustand** (with `persist`) | Active `selectedBranchId`, `selectedDate`, bilingual `locale` (`en` \| `bn`), sidebar state, and unsaved Prescription Builder drafts |
| **Forms & Validation** | React Hook Form + **Zod** | Reuses backend Zod schemas (`lib/validations/*`) for instant client-side field validation |
| **Printing & Exports** | **`react-to-print`** | Renders clean, A4-formatted bilingual clinical prescriptions without browser chrome |
| **File Uploads** | **Cloudinary Direct Upload** | Fetches signature from `POST /api/reports/sign-upload`, uploads directly to Cloudinary, then saves metadata via `POST /api/reports` |

### 2.2 State Separation Rule
- **Never duplicate API data in Zustand.** TanStack Query is the single source of truth for tokens, patients, branches, prescriptions, audit logs, and notifications.
- **Zustand stores only browser-local UI state:**
  - `activeBranchId: string | null`
  - `activeDate: string` (`YYYY-MM-DD`)
  - `locale: 'en' | 'bn'`
  - `prescriptionDraft: Record<tokenId, DraftRxPayload>` (prevents accidental data loss if the doctor closes a modal mid-consultation)

---

## 3. UI/UX Design Direction & Aesthetic Upgrades

To stand out from generic admin templates and feel trustworthy in a Bangladeshi clinical environment, follow these UI/UX principles:

### 3.1 Clinical Visual Identity ("Calm Medical Precision")
- **Color Palette:**
  - **Primary Accent:** Deep Clinical Teal (`#0F766E` / Tailwind `teal-700`) — conveys medical trust and reduces eye strain during long chamber hours.
  - **Canvas Background:** Soft Alabaster / Slate-50 (`#F8FAFC`) with crisp white cards (`#FFFFFF`) and subtle `1px` borders (`#E2E8F0`).
  - **Semantic Token Status Badges (High Scannability):**
    - `UPCOMING`: `bg-sky-50 text-sky-700 border-sky-200` (with subtle pulse dot if next in line)
    - `IN_ROOM`: `bg-amber-50 text-amber-800 border-amber-300` (highlighted row ring so staff immediately spot who is inside)
    - `CHECKED`: `bg-emerald-50 text-emerald-700 border-emerald-200`
    - `ABSENT`: `bg-orange-50 text-orange-700 border-orange-200`
    - `FAILED`: `bg-rose-50 text-rose-700 border-rose-200`
  - **Patient Type Pill:** `NEW` (`bg-violet-100 text-violet-800`) vs. `OLD` (`bg-slate-100 text-slate-700`).

### 3.2 High-Impact UX Enhancements
1. **Top-Bar Branch & Date Context Switcher:** Place a persistent branch selector (`Uttara Chamber`, `Dhanmondi Chamber`) and date picker in the top header. Changing the branch instantly updates Zustand and triggers TanStack Query + Pusher resubscription across the entire dashboard.
2. **Split-Screen Consultation Mode (Doctor):** When a doctor clicks **"Start Consultation"** on an `IN_ROOM` token, open a clean two-column view:
   - **Left Panel (40%):** Patient dossier, chronic allergy alerts banner, past prescriptions timeline, and uploaded Cloudinary lab reports (with inline PDF/image preview modal).
   - **Right Panel (60%):** Fast keyboard-navigable Prescription Builder (`Vitals` → `Diagnosis` → `Medicines` → `Tests` → `Advice` → `Save & Print`).
3. **One-Click Medicine Presets & Dosage Chips:** Instead of typing `"1 + 0 + 1"` and `"খাবারের পর"` repeatedly, give the doctor clickable chips (`1+0+1`, `1+1+1`, `0+0+1`, `After Meal / খাবারের পর`, `Before Meal / খাবারের আগে`, `7 Days`, `15 Days`, `Continue`).
4. **Waiting Room TV / Kiosk View (`/queue-display/[branchId]`):** Include a clean, distraction-free full-screen view (run under an authenticated staff/kiosk session against `GET /api/tokens/queue`) showing **"Now Serving: Token #04"** in large typography alongside the next 5 upcoming tokens—ready to cast to a waiting room monitor with zero PII exposed.
5. **Bilingual Typography & Bangla Numerals (`en` / `bn`):**
   - Pair `Plus Jakarta Sans` (English) with `Hind Siliguri` (Bangla) with `line-height: 1.65` in Bangla mode.
   - Format token numbers and stats using `new Intl.NumberFormat('bn-BD')` when Bangla is active (`টোকেন #১২`), while keeping medicine brand names (`Tab. Napa Extend 665mg`) in English on printed prescriptions for pharmacy safety.
6. **Command Palette (`Ctrl+K` / `Cmd+K`):** Using shadcn's `<Command />` component, allow Doctor and Staff to search any patient by phone number (`017...`) or patient code (`PT-2026-...`) from anywhere in the app.
7. **Notification Center:** Every authenticated role has a bell control in the top header showing the live unread count, paginated recent notifications, read/unread styling, and a **Mark all as read** action.
8. **WhatsApp Alerts (Future Phase):** WhatsApp booking, branch-shift, and turn-proximity alerts are intentionally out of the current implementation. They require a later product-approved opt-in and backend-provider design.

---

## 4. Information Architecture & Route Map

```text
app/
├── (auth)/
│   ├── login/page.tsx                    # Email + Password login (Better-Auth)
│   └── signup/page.tsx                   # Patient self-registration with Gmail email verification (Better-Auth)
│
├── (dashboard)/                          # Shared authenticated shell (Sidebar + Topbar + PusherSync)
│   ├── layout.tsx                        # <Suspense> session/role guard, role-based nav items, Branch/Date switcher
│   │
│   ├── doctor/                           # Role: DOCTOR_ADMIN
│   │   ├── page.tsx                      # Overview KPIs, live queue control, quick consultation launch
│   │   ├── consult/[tokenId]/page.tsx    # Split-screen Dossier + Prescription Builder + Print
│   │   ├── patients/page.tsx             # All patients directory + search/filters
│   │   ├── patients/[id]/page.tsx        # Full patient profile, direct edit, Rx & report history
│   │   ├── edit-requests/page.tsx        # Approve/reject Employee demographic edit diffs
│   │   ├── branches/page.tsx             # Manage branches, daily limits & weekly schedules
│   │   ├── employees/page.tsx            # Create staff accounts, approve/reactivate, assign branches, suspend/ban
│   │   ├── audit-logs/page.tsx           # Filterable compliance & activity log table
│   │   └── analytics/page.tsx            # Range-based operational reporting (DOCTOR_ADMIN)
│   │
│   ├── employee/                         # Role: EMPLOYEE (ACTIVE)
│   │   ├── page.tsx                      # Reception Live Queue Board + Walk-in Token Modal
│   │   ├── patients/page.tsx             # Patient lookup + "Request Data Edit" drawer
│   │
│   └── patient/                          # Role: PATIENT
│       ├── page.tsx                      # My Active Token card, Live Masked Queue, Quick Book CTA
│       ├── book/page.tsx                 # Step-by-step Branch -> Chamber Day -> Confirm Booking
│       ├── prescriptions/page.tsx        # Digital Rx list + A4 Print Sheet modal
│       ├── reports/page.tsx              # Cloudinary drag-and-drop report uploader & gallery
│       └── profile/page.tsx              # First-time onboarding & edit personal demographics
│
└── queue-display/[branchId]/page.tsx     # Full-screen Waiting Room Display Board (Authenticated kiosk, Masked PII)
```

---

## 5. Screen-by-Screen Functional Requirements

### 5.1 Doctor / Admin Workspace (`DOCTOR_ADMIN`)
1. **Live Queue & Daily KPIs (`/doctor`):**
   - **KPI Strip:** Total Booked Today, Tokens Remaining, Checked Count, New vs. Old Patient Ratio, Prescriptions Issued, pending edit requests, pending employees, and `CHECKED` tokens without a prescription.
   - **Interactive Token Table:** Filter by status (`ALL`, `UPCOMING`, `IN_ROOM`, `CHECKED`, `ABSENT`, `FAILED`). Quick action buttons to move `UPCOMING` → `IN_ROOM`, open **Consult**, or **Shift Branch**.
2. **Doctor Analytics (`/doctor/analytics`):**
   - Date range defaults to the last 7 inclusive Asia/Dhaka dates and accepts a maximum 90-day range.
   - Supports a single branch or `"all"` active branches.
   - Renders KPI totals, daily time series, branch utilization/capacity, lunch impact, cross-branch mobility, clinical completeness, and governance/audit rollups.
   - Uses `GET /api/analytics/overview` only and does not subscribe to live queue Pusher channels.
   - Wait-time and consultation-duration views are deferred until backend `calledAt` and `checkedAt` timestamps exist.
2. **Consultation & Prescription Builder (`/doctor/consult/[tokenId]`):**
   - Resolves the active token from the current branch/date `GET /api/tokens` query cache (using its `patientId` to load `GET /api/patients/[id]` dossier, past prescriptions, and reports).
   - **Vitals Bar:** BP (`120/80`), Pulse, Temp, Weight, Height, SpO2.
   - **Dynamic Medicine Rows:** Add/reorder/remove medicines with dosage chips, meal relation, duration, and special notes (`POST /api/prescriptions` or `PATCH /api/prescriptions/[id]`).
   - **Locking & Printing:** Displays `effectiveIsLocked` / 24-hour auto-lock status (`autoLockAt`), button to **"Save & Lock Prescription"** (`PATCH /api/prescriptions/[id]` with `{ isLocked: true }`), and **"Print A4 Rx"** via `react-to-print`.
3. **Employee Governance (`/doctor/employees`):**
   - **"Add Employee"** dialog (`POST /api/employees`) for direct account creation & branch assignment.
   - Tabs for `All`, `Pending`, `Active`, and `Suspended` (with badge counts from `GET /api/employees` `meta.counts`).
   - One-click **Approve / Reactivate & Assign Branch** or **Suspend** (`PATCH /api/employees/[id]/status`, with confirmation dialog explaining immediate session revocation).
4. **Edit-Access Approval Queue (`/doctor/edit-requests`):**
   - Side-by-side visual diff showing **Current Value** vs. **Proposed Value** (e.g., `Phone: 01711... → 01819...`) alongside the employee's reason, with **Approve** and **Reject** actions.
5. **Branch & Schedule Manager (`/doctor/branches`):**
   - Create/edit branch details (`dailyTokenLimit`, `avgConsultMins`) and a 7-day toggle grid (`Sun–Sat`) for chamber start/end hours plus optional daily lunch break windows (`lunchStartTime`–`lunchEndTime`), automatically excluding lunch minutes from estimated weekly capacity.

### 5.2 Employee Reception Desk (`EMPLOYEE`)
1. **Reception Queue Board (`/employee`):**
   - Real-time synced token list showing `Token #`, `Patient Name`, `Phone`, `NEW/OLD` badge, `Estimated Time`, and `Status`.
   - **Walk-In Token Dialog:** Search existing patient by phone/name/code (`GET /api/patients?search=...`) and issue a token (`POST /api/tokens`), or register a new walk-in patient (`POST /api/patients`) and immediately chain `POST /api/tokens` with the returned `patientId`.
   - **Shift Branch Dialog:** Select target branch and date (`PATCH /api/tokens/[id]/shift-branch`), displaying live remaining capacity before confirming.
2. **Supervised Patient Edit Drawer (`/employee/patients`):**
   - Employees see only directory/contact fields. They cannot view dossiers, visit history, prescriptions, or diagnostic reports. A **"Request Edit"** button submits `proposedData` + `reason` to `POST /api/patients/edit-requests`.

### 5.3 Patient Portal (`PATIENT`)
1. **Dashboard & Live Queue Tracker (`/patient`):**
   - **Hero Token Card (if booked today):** Displays `Your Token: #14`, `Currently Inside: #09`, `Patients Ahead: 4`, `Estimated Turn: 5:40 PM`, and Branch address.
   - **Privacy-Masked Queue List:** Renders `GET /api/tokens/queue` showing only `Token #` and `Status` badges—zero PII from other patients—alongside chamber hours and any active lunch break window (`No consultations scheduled during lunch`).
2. **Appointment Booking Flow (`/patient/book`):**
   - Select Branch → Select Date (calendar disables days where `BranchSchedule.isActive === false`) → Shows chamber hours, configured lunch break window (when no consultations are scheduled), and remaining token count → Enter optional chief complaint → Confirm (`POST /api/tokens`).
3. **Prescriptions & Reports (`/patient/prescriptions` & `/patient/reports`):**
   - View past prescriptions and print clean A4 copies anytime.
   - Upload lab PDFs/images via drag-and-drop dropzone (progress bar during direct Cloudinary upload, followed by `POST /api/reports` mutation).

### 5.4 Notification Center (All Roles)
1. **Shared Top-Header Experience:**
   - The notification bell loads the unread count from `GET /api/notifications/unread-count`.
   - Opening the center loads `GET /api/notifications?page=...&limit=...` with optional `isRead=true|false` and `type` filters.
   - Individual notifications can be marked read through `PATCH /api/notifications/[id]/read`.
   - **Mark all as read** calls `PATCH /api/notifications/read-all`.
   - Rows show unread styling, title, message, locale-aware time, and a relevant entity/status badge.
2. **Role-Specific Notifications:**
   - Doctor/Admin: edit requests, daily capacity reached, patient report uploads, and `ABSENT`/`FAILED` tokens.
   - Employee: approval/suspension, assigned-branch schedule changes, and tokens shifted into their branch.
   - Patient: booking, `IN_ROOM`, three-token-ahead, `CHECKED`, `ABSENT`/`FAILED`, branch shift, prescription, and report events.
3. **Real-Time Behavior:**
   - Clients subscribe to private Pusher channel `private-notifications-{userId}` and handle `notification:new`.
   - The event invalidates notification list/unread-count queries and shows a concise toast.
   - REST APIs remain the source of truth, so Pusher outages do not affect persisted notification retrieval.

---

## 6. TanStack Query & Pusher Integration Specification

### 6.1 Centralized Query Key Factory (`hooks/queries/keys.ts`)
```typescript
export const queryKeys = {
  branches: (date?: string, includeInactive?: boolean) =>
    ['branches', date ?? 'today', Boolean(includeInactive)] as const,
  branchDetail: (id: string, date?: string) =>
    ['branches', 'detail', id, date ?? 'today'] as const,
  branchSchedule: (id: string) => ['branches', 'schedule', id] as const,
  employees: (filters?: Record<string, string | number | undefined>) =>
    ['employees', filters] as const,
  patients: (filters?: Record<string, string | number | undefined>) =>
    ['patients', filters] as const,
  patientDetail: (id: string) => ['patients', 'detail', id] as const,
  patientMe: ['patients', 'me'] as const,
  editRequests: (filters?: Record<string, string | number | undefined>) =>
    ['edit-requests', filters] as const,
  tokens: (branchId: string, date: string, status?: string) =>
    ['tokens', branchId, date, status ?? 'ALL'] as const,
  publicQueue: (branchId: string, date: string) => ['queue', branchId, date] as const,
  tokenStats: (branchId?: string, date?: string) =>
    ['token-stats', branchId ?? 'all', date ?? 'today'] as const,
  prescriptions: (filters?: Record<string, string | number | undefined>) =>
    ['prescriptions', filters] as const,
  prescriptionDetail: (id: string) => ['prescriptions', 'detail', id] as const,
  reports: (filters?: Record<string, string | number | undefined>) =>
    ['reports', filters] as const,
  auditLogs: (filters?: Record<string, string | number | undefined>) =>
    ['audit-logs', filters] as const,
  notifications: (filters?: Record<string, string | number | undefined>) =>
    ['notifications', filters] as const,
  notificationUnreadCount: ['notifications', 'unread-count'] as const,
};
```

### 6.2 Real-Time Queue Sync Hook (`useLiveQueueSync`)
Mounted inside `(dashboard)/layout.tsx` and `/queue-display/[branchId]`:
- Subscribes to Pusher channel `branch-${activeBranchId}-${activeDate}`.
- Listens to `token:created`, `token:updated`, and `token:shifted`.
- On any event, invalidates `queryKeys.tokens`, `queryKeys.publicQueue`, and `queryKeys.tokenStats`, and plays a subtle, optional audio chime on the Reception/Waiting Room screen when a token transitions to `IN_ROOM`.

### 6.3 Real-Time Notification Hook (`useLiveNotifications`)
Mounted inside the authenticated dashboard shell:
- Subscribes through Pusher private-channel authentication to `private-notifications-${userId}`.
- Listens to `notification:new`.
- Invalidates `queryKeys.notifications` and `queryKeys.notificationUnreadCount`.
- Displays a short toast using the event title/message.
- Does not append duplicate notification rows itself; the REST notification list remains the persisted source of truth.

---

## 7. Component Directory Structure (`components/`)

```text
components/
├── ui/                           # shadcn/ui primitives (button, dialog, table, badge, command, etc.)
├── layout/
│   ├── AppSidebar.tsx            # Role-filtered navigation links
│   ├── TopHeader.tsx             # Branch switcher, Date picker, Language toggle (EN/বাংলা), User menu
│   ├── NotificationCenter.tsx    # Unread bell, notification list, and read actions
│   └── LiveQueueSyncProvider.tsx # Queue + private notification Pusher listeners
├── tokens/
│   ├── TokenStatusBadge.tsx      # Semantic color-coded status + NEW/OLD pill
│   ├── StaffTokenTable.tsx       # Doctor & Employee actionable queue table
│   ├── MaskedQueueBoard.tsx      # Patient & TV display privacy-safe queue grid
│   ├── WalkInTokenModal.tsx      # Phone lookup + instant walk-in booking form
│   └── ShiftBranchModal.tsx      # Cross-branch transfer dialog
├── prescriptions/
│   ├── PrescriptionBuilder.tsx   # Vitals + dynamic medicine list + dosage quick-chips
│   └── PrescriptionPrintA4.tsx   # Print-only A4 chamber letterhead layout (react-to-print)
├── patients/
│   ├── PatientSearchCommand.tsx  # Ctrl+K global patient lookup
│   ├── EditRequestModal.tsx      # Employee demographic change proposal form
│   └── EditDiffReviewCard.tsx    # Doctor side-by-side approval card
└── reports/
    └── ReportUploadDropzone.tsx  # Signed Cloudinary direct uploader + PDF/Image viewer
```

---

## 8. Frontend Implementation Phases

1. **Phase 1 — App Shell, Auth & State Foundation:**
   - Install frontend runtime packages (`@tanstack/react-query`, `zustand`, `pusher-js`, `react-hook-form`, `@hookform/resolvers`, `react-to-print`; shadcn/ui primitives & Base UI toast are already installed in `components/ui/`), configure `Plus Jakarta Sans` + `Hind Siliguri` fonts, set up `QueryClientProvider`, Zustand `useAppStore` (`branchId`, `date`, `locale`), and `<Suspense>` role-protected layouts.
2. **Phase 2 — Branch & Employee Management (Doctor):**
   - Build `/doctor/branches` (with 7-day schedule toggles) and `/doctor/employees` (approve/suspend flows) so live branch data populates the top header switcher.
3. **Phase 3 — Live Token Board & Pusher Real-Time Sync:**
   - Build `/employee` and `/doctor` queue tables, `WalkInTokenModal`, `ShiftBranchModal`, and wire `LiveQueueSyncProvider` with Pusher.
4. **Phase 4 — Patient Booking & Masked Queue Portal:**
   - Build `/patient`, `/patient/book`, and `/queue-display/[branchId]` with real-time "Patients Ahead" calculation.
5. **Phase 5 — Consultation, A4 Prescription Print & Cloudinary Reports:**
   - Build `/doctor/consult/[tokenId]`, `PrescriptionPrintA4` with `react-to-print`, `ReportUploadDropzone`, `/doctor/edit-requests`, and `/doctor/audit-logs`.