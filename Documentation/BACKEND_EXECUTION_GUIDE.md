# Backend Execution & Implementation Guide
**Project:** Multi-Branch Doctor Chamber & Live Token Management System  
**Prerequisite Status:** Prisma Schema pushed to Neon + Better-Auth configured  
**Target Architecture:** RESTful Next.js Route Handlers (`src/app/api/**`) + TanStack Query (No Server Actions)

---

## 1. Golden Rule of Build Order
Never jump straight into writing `/api/tokens` or `/api/prescriptions` first. Build from the **inside out** in 5 strict layers so every route handler reuses the same auth guard, response envelope, Zod schemas, and transaction helpers:

1. **Layer 1:** Core Utilities (`src/lib/*` — Response wrapper, `withAuth` RBAC guard, Audit helper, Date normalizer, Pusher, Cloudinary)
2. **Layer 2:** Shared Zod Validation Schemas (`src/lib/validations/*`)
3. **Layer 3:** Seed Script (`prisma/seed.ts` — 1 `DOCTOR_ADMIN`, 1 `Branch`, 1 `BranchSchedule`)
4. **Layer 4:** Route Handlers in dependency order (Branches → Employees → Patients → Tokens → Prescriptions → Reports → Audit Logs)
5. **Layer 5:** Client API Fetchers & TanStack Query Hooks (`src/hooks/queries/*`)

---

## 2. Step-by-Step Execution Checklist

### Phase 1: Core Infrastructure (`src/lib/`)
Create these files first before touching `src/app/api/`:

- [x] **`src/lib/api-response.ts`** — Standardized `{ success, data, meta }` and `{ success, error: { code, message, details } }` helpers.
- [x] **`src/lib/date.ts`** — Normalize all `appointmentDate` inputs to UTC midnight (`YYYY-MM-DDT00:00:00.000Z`) in `Asia/Dhaka` (UTC+6) and compute `scheduledTime` (skipping configured lunch break `[lunchStartTime, lunchEndTime)` so no consultancy falls inside lunch time).
- [x] **`src/lib/auth-guard.ts`** — Reusable `withAuth(req, allowedRoles)` wrapper that checks Better-Auth session, blocks `user.banned === true`, and verifies `employeeProfile.status === 'ACTIVE'` when `role === 'EMPLOYEE'`.
- [x] **`src/lib/audit.ts`** — `logAudit(tx, params)` function accepting a Prisma transaction client (`tx`) so audit logs commit atomically with business writes.
- [x] **`src/lib/pusher-server.ts`** — Singleton `pusherServer` instance + `broadcastBranchEvent(branchId, dateStr, event, payload)`.
- [x] **`src/lib/cloudinary.ts`** — Cloudinary v2 config and `generateUploadSignature()` helper.
- [x] **Notification utility module** — Persist recipient-scoped records, prevent duplicate trigger delivery, and publish `notification:new` after the primary mutation succeeds.
- [ ] **Analytics query utility** — Add date normalization, inclusive range validation (default 7 days, maximum 90), and branch `"all"` resolution. Analytics must remain read-only and DOCTOR_ADMIN-only.

### Phase 2: Shared Validation Layer (`src/lib/validations/`)
- [x] **`branch.schema.ts`** — `createBranchSchema`, `upsertScheduleSchema` (including optional paired `lunchStartTime` / `lunchEndTime` validation: `startTime < lunchStartTime < lunchEndTime < endTime`)
- [x] **`employee.schema.ts`** — `createEmployeeSchema`, `updateEmployeeStatusSchema`
- [x] **`patient.schema.ts`** — `createWalkInPatientSchema`, `updatePatientSchema`, `createEditRequestSchema`, `reviewEditRequestSchema`
- [x] **`token.schema.ts`** — `createTokenSchema`, `updateTokenStatusSchema`, `shiftBranchSchema`
- [x] **`prescription.schema.ts`** — `createPrescriptionSchema`, `updatePrescriptionSchema`
- [x] **`report.schema.ts`** — `signReportSchema`, `saveReportSchema`
- [ ] **`analytics.schema.ts`** — Validate `from`, `to`, `branchId` (single branch or `"all"`), inclusive date ranges, and the 90-day maximum.

### Phase 3: Seed Initial Admin & Branch (`prisma/seed.ts`)
- [x] Seed 1 `DOCTOR_ADMIN` user (or promote your registered test user in Neon Studio to `role = 'DOCTOR_ADMIN'`).
- [x] Seed 1 default `Branch` and active `BranchSchedule` so you can immediately test token issuance without building the branch UI first.

### Phase 4: Build Route Handlers in Dependency Order
Build and test each module in Postman / Thunder Client / REST Client before moving to the next:

1. **Module A — Branches & Schedules:** *(Completed)*
   - `GET /api/branches` & `POST /api/branches`
   - `GET /api/branches/[id]` & `PATCH /api/branches/[id]`
   - `GET /api/branches/[id]/schedule` & `PUT /api/branches/[id]/schedule`
2. **Module B — Employees:** *(Completed)*
   - `GET /api/employees` & `POST /api/employees`
   - `PATCH /api/employees/[id]/status` (Approve `ACTIVE` or Suspend `SUSPENDED` + set `User.banned = true` + write `AuditLog`)
3. **Module C — Patients & Supervised Edit Requests:** *(Completed)*
   - `GET /api/patients` & `POST /api/patients` (Walk-in profile creation with auto-generated `PT-2026-XXXX`)
   - `GET /api/patients/me` & `PATCH /api/patients/me`
   - `GET /api/patients/[id]` & `PATCH /api/patients/[id]` (`DOCTOR_ADMIN` direct edit)
   - `GET /api/patients/edit-requests` & `POST /api/patients/edit-requests` (`EMPLOYEE` request)
   - `PATCH /api/patients/edit-requests/[id]/review` (`DOCTOR_ADMIN` approve/reject + merge `proposedData`)
4. **Module D — Core Token Engine (Highest Priority):** *(Completed)*
   - `POST /api/tokens` (Atomic `$transaction`, daily cap check, `NEW`/`OLD` check, `P2002` retry, Pusher broadcast)
   - `GET /api/tokens` (Staff full view) & `GET /api/tokens/queue` (Patient PII-masked view) & `GET /api/tokens/stats`
   - `PATCH /api/tokens/[id]/status` (Status transitions + Pusher broadcast + audit log)
   - `PATCH /api/tokens/[id]/shift-branch` (Atomic cross-branch transfer + dual Pusher emit)
5. **Module E — Prescriptions & Diagnostic Reports:** *(Completed)*
   - `POST /api/prescriptions` & `GET /api/prescriptions`
   - `GET /api/prescriptions/[id]` & `PATCH /api/prescriptions/[id]` (Enforce `isLocked` check)
   - `POST /api/reports/sign-upload` & `GET /api/reports` & `POST /api/reports`
6. **Module F — Audit Logs:** *(Completed)*
   - `GET /api/audit-logs` (`DOCTOR_ADMIN` paginated viewer)

7. **Module G — In-App Notifications:** *(Completed)*
   - [x] Add Prisma `Notification` model and migration with recipient, role, type, message, entity reference, read state, payload, timestamps, and deduplication key.
   - [x] Add Zod notification query/filter schemas.
   - [x] Implement `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/[id]/read`, and `PATCH /api/notifications/read-all`.
   - [x] Subscribe authenticated clients to a recipient-private Pusher channel and handle `notification:new`.
   - [x] Add role-targeted trigger delivery:
     - Patient: token booked, `IN_ROOM`, three-token-ahead, `CHECKED`, `ABSENT`/`FAILED`, token shifted, prescription created, report uploaded.
     - Employee: approved/suspended, assigned branch schedule changed, token shifted into assigned branch.
     - Doctor/Admin: edit request submitted, daily capacity reached, patient report uploaded, token `ABSENT`/`FAILED`.
   - [x] Store notification delivery atomically with triggering mutations where practical and ensure Pusher/Audit delivery failures do not rollback the primary mutation.
   - [x] Add duplicate guards for status changes, three-token-ahead delivery, and one-time `(branchId, appointmentDate)` daily-capacity delivery.

8. **Module H — WhatsApp Alerts:** *(Planned / Not Implemented)*
   - Add the provider-neutral WhatsApp integration only after product approval.
   - Reintroduce opt-in and delivery-state fields through a reviewed Prisma migration.
   - Implement provider configuration, templates, consent handling, retry/dead-letter behavior, and deduplicated booking, branch-shift, and three-token-ahead delivery.
   - Keep WhatsApp failures non-blocking and do not use in-app notification deduplication fields as WhatsApp delivery state.

9. **Module I — Doctor Analytics & Operational Reporting:** *(Completed; wait/consultation timing deferred)*
   - [x] Extend `GET /api/tokens/stats` for the live operational strip with `pendingEditRequestCount`, `pendingEmployeeCount`, and `checkedWithoutPrescriptionCount` without changing the existing Pusher invalidation contract.
   - [x] Implement `GET /api/analytics/overview` with `DOCTOR_ADMIN` authorization only.
   - [x] Normalize `from` and `to` to Asia/Dhaka UTC-midnight dates, default to the last 7 days, reject reversed ranges and ranges longer than 90 days, and support `branchId` or `"all"`.
   - [x] Aggregate the overview in bounded Prisma queries: KPI totals, daily time series, per-branch utilization/capacity, lunch impact, cross-branch mobility, clinical completeness, and governance/audit rollups.
   - [x] Derive `capacityReachedCount` from persisted token and schedule data: count a branch/date only when active token count reaches effective capacity, defined as the lower of `dailyTokenLimit` and calculable schedule slots after lunch; omit branch/dates without an operating schedule.
   - [x] Defer wait-time and consultation-duration metrics until explicit `calledAt` and `checkedAt` token timestamps exist.
   - [x] Verify no analytics request emits Pusher events and no analytics response triggers N+1 queries.

---

## 3. Feature Enhancement Checklist: Lunch Break Timing (No Consultancy During Lunch)
Execute in order when implementing branch lunch hours so patients can never be scheduled during `[lunchStartTime, lunchEndTime)`:

- [x] **Prisma Schema & Migration (`prisma/schema.prisma`)** — Add nullable `lunchStartTime String?` and `lunchEndTime String?` (`"HH:mm"`) to `BranchSchedule` and run migration.
- [x] **Validation (`lib/validations/branch.schema.ts`)** — Extend `branchScheduleItemSchema` with `lunchStartTime` and `lunchEndTime` (require both or both `null`, and enforce `startTime < lunchStartTime < lunchEndTime < endTime`).
- [x] **Schedule Slot Calculation (`lib/date.ts`)** — Update `computeScheduledTime()` to accept optional `lunchStartTime` / `lunchEndTime` and skip any consultation window overlapping `[lunchStartTime, lunchEndTime)` (resuming at `lunchEndTime`), plus add helper validation checking whether `scheduledTime` exceeds `endTime`.
- [x] **Branches & Schedule APIs (`app/api/branches/**`)** — Return and upsert `lunchStartTime` / `lunchEndTime` in `GET /api/branches`, `GET /api/branches/[id]`, `GET /api/branches/[id]/schedule`, and `PUT /api/branches/[id]/schedule`.
- [x] **Token Engine (`lib/token-helpers.ts`, `app/api/tokens/route.ts`, `app/api/tokens/[id]/shift-branch/route.ts`, `app/api/tokens/queue/route.ts`)** — Pass `schedule.lunchStartTime` / `schedule.lunchEndTime` into `computeScheduledTime()`, reject issuance (`409` / `400`) if a slot overlaps lunch hours or overflows `endTime`, and include `lunchStartTime` / `lunchEndTime` in `scheduleForDate` queue metadata.