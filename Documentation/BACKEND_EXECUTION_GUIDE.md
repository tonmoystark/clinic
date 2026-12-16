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

### Phase 2: Shared Validation Layer (`src/lib/validations/`)
- [x] **`branch.schema.ts`** — `createBranchSchema`, `upsertScheduleSchema` (including optional paired `lunchStartTime` / `lunchEndTime` validation: `startTime < lunchStartTime < lunchEndTime < endTime`)
- [x] **`employee.schema.ts`** — `createEmployeeSchema`, `updateEmployeeStatusSchema`
- [x] **`patient.schema.ts`** — `createWalkInPatientSchema`, `updatePatientSchema`, `createEditRequestSchema`, `reviewEditRequestSchema`
- [x] **`token.schema.ts`** — `createTokenSchema`, `updateTokenStatusSchema`, `shiftBranchSchema`
- [x] **`prescription.schema.ts`** — `createPrescriptionSchema`, `updatePrescriptionSchema`
- [x] **`report.schema.ts`** — `signReportSchema`, `saveReportSchema`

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

---

## 3. Feature Enhancement Checklist: Lunch Break Timing (No Consultancy During Lunch)
Execute in order when implementing branch lunch hours so patients can never be scheduled during `[lunchStartTime, lunchEndTime)`:

- [ ] **Prisma Schema & Migration (`prisma/schema.prisma`)** — Add nullable `lunchStartTime String?` and `lunchEndTime String?` (`"HH:mm"`) to `BranchSchedule` and run migration.
- [ ] **Validation (`lib/validations/branch.schema.ts`)** — Extend `branchScheduleItemSchema` with `lunchStartTime` and `lunchEndTime` (require both or both `null`, and enforce `startTime < lunchStartTime < lunchEndTime < endTime`).
- [ ] **Schedule Slot Calculation (`lib/date.ts`)** — Update `computeScheduledTime()` to accept optional `lunchStartTime` / `lunchEndTime` and skip any consultation window overlapping `[lunchStartTime, lunchEndTime)` (resuming at `lunchEndTime`), plus add helper validation checking whether `scheduledTime` exceeds `endTime`.
- [ ] **Branches & Schedule APIs (`app/api/branches/**`)** — Return and upsert `lunchStartTime` / `lunchEndTime` in `GET /api/branches`, `GET /api/branches/[id]`, `GET /api/branches/[id]/schedule`, and `PUT /api/branches/[id]/schedule`.
- [ ] **Token Engine (`lib/token-helpers.ts`, `app/api/tokens/route.ts`, `app/api/tokens/[id]/shift-branch/route.ts`, `app/api/tokens/queue/route.ts`)** — Pass `schedule.lunchStartTime` / `schedule.lunchEndTime` into `computeScheduledTime()`, reject issuance (`409` / `400`) if a slot overlaps lunch hours or overflows `endTime`, and include `lunchStartTime` / `lunchEndTime` in `scheduleForDate` queue metadata.