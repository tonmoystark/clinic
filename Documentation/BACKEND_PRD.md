# Backend Product Requirements Document (PRD)
**Project:** Multi-Branch Doctor Chamber & Live Token Management System  
**Document Version:** 1.1
**Date:** December 29, 2026
**Architecture Style:** RESTful Next.js App Router Route Handlers (`app/api/**`) consumed via TanStack Query (No Server Actions)

> **Implementation status:** Core backend, in-app notifications, Pusher delivery, and all routes described in this document are implemented. WhatsApp is **not implemented** and is retained only as a future integration plan. The historical WhatsApp fields were removed from the database schema and migration `20261203141500_remove_whatsapp`.

---

## 1. Executive Summary & Objectives
The backend powers a multi-branch outpatient clinic system supporting three distinct personas: **Doctor (Admin)**, **Employee (Compounder/Receptionist)**, and **Patient**. The primary operational goals are:
1. **Zero-Collision Daily Token Queueing:** Concurrency-safe token issuance per branch per date, supporting both online self-booking and walk-in desk registration.
2. **Real-Time Waiting Room Synchronization:** Sub-second status transitions (`UPCOMING` â†’ `IN_ROOM` â†’ `CHECKED` | `ABSENT` | `FAILED`) pushed via Pusher to invalidate TanStack Query caches across all connected clients.
3. **Cross-Branch Mobility:** Instant patient/token shifting across clinic branches with recalculated queue positioning and real-time Pusher updates.
4. **Role-Scoped Governance & Compliance:** Strict RBAC via Better-Auth, supervisor approval workflows for employee edits to patient demographics, immutable prescription locking, and comprehensive audit logging.

---

## 2. Technology Stack & Infrastructure

| Layer | Technology | Responsibility |
| :--- | :--- | :--- |
| **Runtime & API** | Next.js App Router (`app/api/**`) | RESTful JSON endpoints with centralized error/auth wrappers |
| **Language** | TypeScript (Strict Mode) | End-to-end type safety across payloads, Prisma models, and responses |
| **Database & ORM** | PostgreSQL (Neon) + Prisma | Relational persistence, atomic `$transaction` locks, composite unique keys |
| **Authentication** | Better-Auth | Session management, role enforcement (`DOCTOR_ADMIN`, `EMPLOYEE`, `PATIENT`), user suspension (`banned`) |
| **Validation** | Zod | Shared request body, query param, and environment variable validation |
| **Real-Time Events** | Pusher Channels | Event broadcasting on `branch-{branchId}-{YYYY-MM-DD}` |
| **Media & Reports** | Cloudinary | Signed direct client uploads for diagnostic PDFs/images |
| **Notifications** | Prisma Notification Table + Pusher | In-app role-scoped notifications, unread counts, and real-time delivery |
| **WhatsApp Alerts (Planned)** | WhatsApp Cloud API / Twilio | Future optional booking, branch-shift, and 3-token proximity alerts; not implemented |
| **Observability** | Prisma `AuditLog` Table | Immutable trail of state mutations, actors, timestamps, and JSON diffs |

---

## 3. User Roles & Permission Matrix

| Capability / Endpoint Domain | `DOCTOR_ADMIN` | `EMPLOYEE` (Active) | `PATIENT` |
| :--- | :---: | :---: | :---: |
| Create / Update Branches & Schedules | Yes | No | No |
| Add, Approve, or Suspend Employees | Yes | No | No |
| View All Patients & Full History | Yes | No (Directory/contact only) | No (Self only) |
| Edit Patient Demographics Directly | Yes | No (Must submit request) | Self only |
| Approve / Reject Employee Edit Requests | Yes | No | No |
| View Detailed Daily Tokens (Names/Phones) | Yes | Yes | No (Masked queue only) |
| Create Online / Walk-In Token | Yes | Yes (Walk-in & Online) | Yes (Self online only) |
| Update Token Status (`IN_ROOM`, `CHECKED`, etc.) | Yes | Yes | No |
| Shift Patient Token to Another Branch | Yes | Yes | No |
| Create / Edit / Lock Prescriptions | Yes | No | Read-only (Self) |
| Upload / View Diagnostic Reports | View All | No | Upload & View Self |
| View System Audit Logs | Yes | No | No |

---

## 4. Functional Requirements

### FR-1: Authentication & Employee Lifecycle
- **FR-1.1:** Registration defaults new users to `PATIENT`. Staff registration creates an `EmployeeProfile` with `status = PENDING` and blocks staff endpoints until approved.
- **FR-1.2:** `DOCTOR_ADMIN` can directly create an active employee or approve/suspend existing employees. Suspending sets `EmployeeProfile.status = SUSPENDED` and `User.banned = true`, immediately revoking active Better-Auth sessions.

### FR-2: Branch & Chamber Schedule Management
- **FR-2.1:** Each branch defines `dailyTokenLimit` (default `40`), `avgConsultMins` (default `10`), and weekly operating windows (`BranchSchedule` by `dayOfWeek` `0â€“6` with `startTime`, `endTime`, and `isActive`).
- **FR-2.2:** Each `BranchSchedule` supports an optional **lunch break window** (`lunchStartTime` and `lunchEndTime` in 24-hour `"HH:mm"` format, e.g., `"13:30"`â€“`"14:30"`). Both fields must be provided together (or both `null`) and satisfy `startTime < lunchStartTime < lunchEndTime < endTime`.
- **FR-2.3:** Token booking requests for inactive branches or closed days of the week must return `400 Bad Request`.

### FR-3: Atomic Token Issuance & New/Old Detection
- **FR-3.1:** Token numbers increment sequentially starting at `1` per `(branchId, appointmentDate)`.
- **FR-3.2:** Issuance executes inside a `prisma.$transaction` enforcing `count(activeTokens) < branch.dailyTokenLimit`. Exceeding the cap returns `409 Conflict` (`DAILY_LIMIT_REACHED`).
- **FR-3.3:** On creation, the backend checks prior `CHECKED` tokens for `patientId`. Zero prior completed visits tags the token `visitType = NEW`; `>= 1` tags it `visitType = OLD`.
- **FR-3.4:** `scheduledTime` is calculated dynamically from `branchSchedule.startTime` in `avgConsultMins` increments while **excluding the lunch window (`[lunchStartTime, lunchEndTime)`)**:
  - **No patient consultation can be scheduled during lunch hours.** Any slot whose consultation window `[slotStart, slotStart + avgConsultMins)` would overlap `[lunchStartTime, lunchEndTime)` skips forward and resumes at `lunchEndTime`.
  - Pre-lunch slots fill `[startTime, lunchStartTime)` first (`preLunchSlots = floor((lunchStartMins - startMins) / avgConsultMins)`), and remaining tokens (`tokenNumber > preLunchSlots`) are scheduled starting at `lunchEndTime + (tokenNumber - preLunchSlots - 1) * avgConsultMins`.
- **FR-3.5:** If the remaining active chamber time (excluding lunch) cannot accommodate another slot within `endTime`, or if a requested consultation slot overlaps `[lunchStartTime, lunchEndTime)`, booking is rejected (`409 Conflict` / `400 Bad Request`). Branch and queue responses expose `lunchStartTime` and `lunchEndTime` so clients block lunch-hour consultancy scheduling.

### FR-4: Live Queue State Machine & Privacy Masking
- **FR-4.1:** Valid token statuses: `UPCOMING`, `IN_ROOM`, `CHECKED`, `ABSENT`, `FAILED`.
- **FR-4.2:** `GET /api/tokens` returns full patient metadata for `DOCTOR_ADMIN` and `EMPLOYEE`.
- **FR-4.3:** `GET /api/tokens/queue` (accessible to `PATIENT`) strips all PII (`fullName`, `phone`, `chiefComplaint`), returning only `tokenNumber`, `status`, `scheduledTime`, and `remainingTokensCount`.

### FR-5: Cross-Branch Patient Shifting
- **FR-5.1:** `PATCH /api/tokens/[id]/shift-branch` transfers an `UPCOMING` token from `sourceBranchId` to `targetBranchId` for a specified date.
- **FR-5.2:** Executed atomically: marks the original token `FAILED` (with audit reason), issues the next valid `tokenNumber` at `targetBranchId`, and triggers Pusher updates on **both** branch channels.

### FR-6: Supervised Patient Data Editing
- **FR-6.1:** Employees cannot mutate `PatientProfile` fields directly. They submit `POST /api/patients/edit-requests` containing `proposedData` (JSON) and `reason`.
- **FR-6.2:** `DOCTOR_ADMIN` reviews pending tickets via `PATCH /api/patients/edit-requests/[id]/review`. Approving merges `proposedData` into `PatientProfile` and logs before/after snapshots in `AuditLog`.

### FR-7: Prescriptions & Diagnostic Reports
- **FR-7.1:** A prescription links `1:1` to a `Token` (`prescriptionCode` formatted `RX-YYYY-XXXXX`) and stores structured `vitals` (JSON), `diagnosis`, `advice`, `recommendedTests`, `followUpDate`, and ordered `PrescriptionMedicine` rows.
- **FR-7.2:** Doctors can edit prescriptions until `isLocked = true` (auto-locked 24 hours after creation or manually locked).
- **FR-7.3:** Diagnostic reports use a two-step signed flow: `POST /api/reports/sign-upload` returns a short-lived Cloudinary signature; `POST /api/reports` persists the returned `cloudinaryUrl` and `cloudinaryPubId`.

### FR-8: Automated WhatsApp Alerts (Planned / Not Implemented)
- **FR-8.1:** This capability is deferred to a future phase. No WhatsApp provider, opt-in field, delivery state, route, or HTTP trigger is currently active.
- **FR-8.2:** When execution begins, triggers should fire asynchronously (non-blocking to the HTTP response) on three events after an opt-in capability is added:
  1. **Booking Confirmed:** Sends Token #, Branch, Date, and Estimated Time.
  2. **Queue Proximity:** When any token moves to `IN_ROOM` or `CHECKED`, finds the eligible `UPCOMING` token three positions ahead, sends a turn-approaching alert, and records provider-specific delivery state without reusing in-app notification deduplication.
  3. **Branch Shifted:** Sends updated branch name, address, and new token number.

### FR-9: In-App Notification System
- **FR-9.1:** A persisted notification is created for each eligible recipient and delivered in real time through Pusher. A notification includes `id`, `recipientUserId`, `recipientRole`, `type`, `title`, `message`, `entityType`, `entityId`, `payload`, `isRead`, `readAt`, and `createdAt`.
- **FR-9.2:** Patients receive notifications for:
  1. Token booked.
  2. Their token status changed to `IN_ROOM`.
  3. They are exactly three active tokens ahead of the current queue position.
  4. Their token status changed to `CHECKED`.
  5. Their token status changed to `ABSENT` or `FAILED`.
  6. Their token was shifted to another branch.
  7. A prescription was created for their token.
  8. A report was uploaded to their patient profile.
- **FR-9.3:** Active employees receive notifications for:
  1. Their employee account was approved.
  2. Their employee account was suspended.
  3. A branch schedule was changed for a branch assigned to them.
  4. A token was shifted into their assigned branch.
- **FR-9.4:** Doctors/Admins receive notifications for:
  1. A patient edit request was submitted.
  2. A branch reached its daily token capacity for a specific branch and date.
  3. A patient uploaded a report.
  4. A token was marked `ABSENT` or `FAILED`.
- **FR-9.5:** Notification creation must be atomic with the triggering database mutation where practical. Delivery failures must not fail or roll back the primary mutation.
- **FR-9.6:** Duplicate notifications must be prevented:
  - Status notifications must fire only when the status actually changes to the requested value.
  - The three-token-ahead in-app notification must be sent once per token and branch/date using the notification deduplication key; no WhatsApp delivery state is part of the current implementation.
  - The daily-capacity notification must be sent once per `(branchId, appointmentDate)`.
- **FR-9.7:** Suspension is an immediate employee status change. Approval and suspension notifications must target the employee's user account and remain persisted if the employee session is revoked.
- **FR-9.8:** Reading or deleting notifications must not expose another user's notifications. Each notification access is scoped to the authenticated recipient.

---
### FR-10: Doctor Analytics & Operational Reporting (No Payments Scope)
> **Scope note:** Payment and revenue analytics (collections, refunds, ARPU) are explicitly excluded until a payment module is activated. Analytics rely exclusively on operational queue, branch schedule, patient mix, prescription, report, edit-request, and audit data.

- **FR-10.1:** Analytics are split across two doctor-only (`DOCTOR_ADMIN`) surfaces:
  1. **`/doctor` (Live Operational Strip):** Single-day (`Asia/Dhaka`) summary (`booked`, `remaining`, `checked`, `newCount`, `oldCount`, `prescriptionsIssued`, pending edit-request count, pending employee count, and `CHECKED`-without-Rx count). Reuses real-time Pusher invalidation on `branch-{branchId}-{YYYY-MM-DD}`.
  2. **`/doctor/analytics` (Range-Based Analytics):** Multi-day trends, cross-branch comparisons, lunch-break impact, patient mix, shift volume, clinical completeness, and grouped `AuditLog` summaries. Does **not** subscribe to live queue Pusher channels.
- **FR-10.2:** All date-range parameters (`from`, `to`) must be normalized to UTC midnight (`YYYY-MM-DDT00:00:00.000Z`) in `Asia/Dhaka` (UTC+6). Default range is the last 7 days when omitted; maximum range is capped (e.g., 90 days) to protect Neon query latency.
- **FR-10.3:** Branch filtering supports both a single `branchId` and `"all"` (all active branches). `DOCTOR_ADMIN` is the only role permitted to query `/api/analytics/*`.
- **FR-10.4:** The overview endpoint returns aggregated metrics in a single response to avoid N+1 client requests:
  1. **KPI Totals:** Total booked, `CHECKED`, `ABSENT`, `FAILED`, `UPCOMING`, `IN_ROOM`, `NEW` vs. `OLD` counts, online vs. walk-in booking counts, and total prescriptions created.
  2. **Daily Time Series:** Per-day array grouped by `appointmentDate` (`booked`, `checked`, `absent`, `failed`, `newCount`, `oldCount`, `prescriptionsCreated`).
  3. **Branch Utilization & Capacity:** Per-branch `bookedCount`, `dailyTokenLimit`, utilization percentage, and count of days reaching `DAILY_LIMIT_REACHED` or `CHAMBER_SLOTS_FULL`.
  4. **Lunch-Break Impact:** Pre-lunch vs. post-lunch token counts for days with configured `[lunchStartTime, lunchEndTime)` windows.
  5. **Cross-Branch Mobility:** Incoming and outgoing `shift-branch` counts per branch pair (`fromBranchId` → `toBranchId`).
  6. **Clinical Completeness:** `CHECKED`-to-prescription conversion rate, count of `CHECKED` tokens missing a linked `Prescription`, and `MedicalReport` uploads grouped by type (`LAB`, `IMAGING`, `PREVIOUS_RX`).
  7. **Governance & Audit Rollup:** Pending `PatientEditRequest` count and oldest pending age, `PENDING` employee count, and grouped `AuditLog` counts by `actorRole`, `entityType`, and `action`.
- **FR-10.5:** Wait-time and consultation-duration metrics are deferred until explicit status-transition timestamps (`calledAt`, `checkedAt`) are added to `Token` via a future migration. Initial implementation uses status counts and capacity metrics only.
- **FR-10.6:** The existing live operational strip (`GET /api/tokens/stats`) must also expose `pendingEditRequestCount`, `pendingEmployeeCount`, and `checkedWithoutPrescriptionCount` for the selected branch/date. These values are included in the same response and invalidate through the existing branch Pusher channel.
- **FR-10.7:** Analytics queries must be read-only and must not emit Pusher events. Invalid or reversed ranges must return `400`; ranges exceeding 90 days must return `400` with a clear range-limit error.
- **FR-10.8:** For branch utilization, `capacityReachedCount` is derived from persisted operational data: a branch/date is counted when active token count reaches the effective daily capacity, where effective capacity is the lower of `Branch.dailyTokenLimit` and the configured schedule's calculable consultation slots after excluding lunch. If no operating schedule exists for that date, the branch/date is not counted.

## 5. API Specification

### 5.1 Standardized Response Envelope
All Route Handlers return consistent JSON envelopes and HTTP status codes:

```json
// Success (200 / 201)
{
  "success": true,
  "data": { ... },
  "meta": { "total": 40, "remaining": 14 }
}

// Error (400 / 401 / 403 / 404 / 409 / 500)
{
  "success": false,
  "error": {
    "code": "DAILY_LIMIT_REACHED",
    "message": "All 40 tokens for Uttara Branch on 2026-12-05 are booked.",
    "details": null
  }
}
5.2 Endpoint CatalogMethodEndpointAllowed RolesDescriptionALL/api/auth/[...all]PublicBetter-Auth login, register, logout, session endpointsGET/api/branchesAll AuthList active branches with weekly schedulesPOST/api/branchesDOCTOR_ADMINCreate a new clinic branchPUT/api/branches/[id]/scheduleDOCTOR_ADMINUpsert weekly chamber days/hours for a branchGET/api/employeesDOCTOR_ADMINList all employees filtered by status or branchIdPOST/api/employeesDOCTOR_ADMINDirectly register & activate an employee accountPATCH/api/employees/[id]/statusDOCTOR_ADMINApprove (ACTIVE) or suspend (SUSPENDED) employeeGET/api/patientsDOCTOR_ADMIN, EMPLOYEESearch patients by name, phone, or patientCodePOST/api/patientsDOCTOR_ADMIN, EMPLOYEECreate walk-in PatientProfile (without login user)GET/api/patients/mePATIENTFetch own profile, tokens, prescriptions, and reportsPATCH/api/patients/mePATIENTUpdate own demographic fields (name, age, address)GET/api/patients/[id]DOCTOR_ADMIN, EMPLOYEEFull patient dossier + visit historyPATCH/api/patients/[id]DOCTOR_ADMINDirect edit of patient personal dataGET/api/patients/edit-requestsDOCTOR_ADMIN, EMPLOYEEList demographic edit requests (PENDING, APPROVED, REJECTED)POST/api/patients/edit-requestsEMPLOYEERequest approval to edit a patient's personal dataPATCH/api/patients/edit-requests/[id]/reviewDOCTOR_ADMINApprove/reject edit request & apply JSON diffGET/api/tokensDOCTOR_ADMIN, EMPLOYEEFull token list with NEW/OLD badge, time, and patient infoGET/api/tokens/queueAll AuthPrivacy-masked live queue + tokensRemaining countGET/api/tokens/statsDOCTOR_ADMIN, EMPLOYEEDaily summary (total, remaining, checked, newCount, oldCount)POST/api/tokensAll AuthIssue new token (online self-booking or staff walk-in)PATCH/api/tokens/[id]/statusDOCTOR_ADMIN, EMPLOYEETransition token status + Pusher emitPATCH/api/tokens/[id]/shift-branchDOCTOR_ADMIN, EMPLOYEEReassign token to another branch + Pusher emitGET/api/prescriptionsDOCTOR_ADMIN, PATIENTList prescriptions (filtered by patientId or self)POST/api/prescriptionsDOCTOR_ADMINCreate structured prescription linked to a tokenGET/api/prescriptions/[id]DOCTOR_ADMIN, PATIENTFetch complete A4-ready prescription payloadPATCH/api/prescriptions/[id]DOCTOR_ADMINEdit unlocked prescription or toggle isLockedPOST/api/reports/sign-uploadDOCTOR_ADMIN, PATIENTGenerate Cloudinary signed upload parametersGET/api/reportsDOCTOR_ADMIN, EMPLOYEE, PATIENTList diagnostic reports for a patientPOST/api/reportsDOCTOR_ADMIN, PATIENTSave uploaded Cloudinary report metadataGET/api/audit-logsDOCTOR_ADMINPaginated audit trail filtered by actorId, entityType, or date### 5.3 Notification API
GET/api/analytics/overviewDOCTOR_ADMINRange-based analytics overview, grouped by branch and date within the allowed range### 5.3 Notification API
- `GET /api/notifications` â€” All Auth: paginated, recipient-scoped notifications with optional `isRead` filtering.
- `GET /api/notifications/unread-count` â€” All Auth: returns the authenticated recipient's unread notification count.
- `PATCH /api/notifications/[id]/read` â€” All Auth: marks only the caller's notification as read.
- `PATCH /api/notifications/read-all` â€” All Auth: marks all of the caller's notifications as read.

Notification API responses must include a current unread count in `meta.unreadCount` where applicable.

### 5.4 Real-Time Notification Contract
- Pusher private or presence channels may be used for role/user delivery. Channel naming must isolate recipients and must not broadcast role-targeted notifications on public queue channels.
- Event name: `notification:new`.
- Payload: `{ notificationId, type, title, message, entityType, entityId, payload, createdAt }`.
- Clients receiving `notification:new` must invalidate notification queries and increment the unread count without duplicating persisted notification records.

## 6. Database Schema & Indexing StrategyThe data layer uses PostgreSQL (Neon) managed via Prisma with the following core entities and performance indexes:User / Session / Account / Verification: Better-Auth core tables extended with role (DOCTOR_ADMIN | EMPLOYEE | PATIENT), phone, and banned.
Notification: Stores persisted recipient-scoped notifications with `recipientUserId`, `recipientRole`, `type`, `title`, `message`, `entityType`, `entityId`, `payload` JSON, `isRead`, `readAt`, and timestamps. Indexes cover `[recipientUserId, isRead, createdAt]` and `[recipientRole, createdAt]`. Notification deduplication fields must be present where required by trigger logic, such as one-time three-token-ahead and daily-capacity markers.Branch & BranchSchedule: Enforces @@unique([branchId, dayOfWeek]) to prevent overlapping daily schedules.EmployeeProfile: 1:1 with User, indexed on [branchId, status].PatientProfile: Optional 1:1 with User (userId nullable to support walk-ins), unique patientCode and phone.Token: Enforces @@unique([branchId, appointmentDate, tokenNumber]) and composite index @@index([branchId, appointmentDate, status]) for sub-10ms live queue reads.Prescription & PrescriptionMedicine: Stores vitals as Json, recommendedTests as String[], and ordered medicine rows with cascade delete.MedicalReport: Stores cloudinaryUrl and cloudinaryPubId (never binary blobs in Postgres).PatientEditRequest: Tracks proposedData (Json), status, requestedById, and reviewedById.AuditLog: Indexed on [entityType, entityId] and [actorId, createdAt], storing beforeState and afterState JSON snapshots.7. Real-Time Event Contract (Pusher)Channel Naming: branch-{branchId}-{YYYY-MM-DD} (e.g., branch-clx91a2b-2026-12-05)Events Emitted:token:created â€” Payload: { tokenId, tokenNumber, status, visitType }token:updated â€” Payload: { tokenId, tokenNumber, previousStatus, newStatus }token:shifted â€” Payload: { tokenId, fromBranchId, toBranchId, newTokenNumber }Client Handling: TanStack Query hooks subscribe to the active branch/date channel and call queryClient.invalidateQueries() on ['tokens', branchId, date], ['queue', branchId, date], and ['token-stats', branchId, date].8. Non-Functional Requirements & Edge CasesConcurrency & Race Conditions: Token creation and branch shifting must execute inside prisma.$transaction with retry handling for Prisma P2002 unique constraint conflicts so simultaneous online + walk-in requests never collide.Idempotency: Notification deduplication uses persisted `deduplicationKey` values for applicable triggers. WhatsApp deduplication remains a future implementation concern.Authorization Middleware (withAuth wrapper): Every Route Handler wraps execution in a reusable withAuth(req, allowedRoles) guard that validates the Better-Auth session, verifies user.banned === false, and confirms employeeProfile.status === 'ACTIVE' for EMPLOYEE callers.Timezone Consistency: All appointmentDate values are normalized to UTC midnight (YYYY-MM-DDT00:00:00.000Z) using the clinic's local timezone (Asia/Dhaka, UTC+6) before querying or inserting tokens.Audit Atomicity: Critical mutations (TOKEN_STATUS_CHANGED, PATIENT_BRANCH_SHIFTED, EMPLOYEE_SUSPENDED, PATIENT_DATA_APPROVED_EDIT, PRESCRIPTION_CREATED) write their AuditLog row inside the same database transaction as the primary write.9. Environment Variables RequiredCode snippet# Database (Neon)
DATABASE_URL="postgresql://user:pass@ep-xxx.aws.neon.tech/clinic?sslmode=require"

# Better-Auth
BETTER_AUTH_SECRET=""
BETTER_AUTH_URL="http://localhost:3000"

# Pusher
PUSHER_APP_ID=""
PUSHER_KEY=""
PUSHER_SECRET=""
PUSHER_CLUSTER="ap2"
NEXT_PUBLIC_PUSHER_KEY=""
NEXT_PUBLIC_PUSHER_CLUSTER="ap2"

# Cloudinary
CLOUDINARY_CLOUD_NAME=""
CLOUDINARY_API_KEY=""
CLOUDINARY_API_SECRET=""

# WhatsApp Alerts (Planned; not required by the current application)
# WHATSAPP_PROVIDER="meta"
# WHATSAPP_PHONE_NUMBER_ID=""
# WHATSAPP_ACCESS_TOKEN=""