import {
  Prisma,
  type AuditLog,
  type UserRole,
} from "@/lib/generated/prisma/client";
import type { prisma } from "@/lib/prisma";

export type AuditPrismaClient = Prisma.TransactionClient | typeof prisma;

export type AuditAction =
  | "BRANCH_CREATED"
  | "BRANCH_UPDATED"
  | "BRANCH_SCHEDULE_UPDATED"
  | "EMPLOYEE_CREATED"
  | "EMPLOYEE_APPROVED"
  | "EMPLOYEE_SUSPENDED"
  | "PATIENT_CREATED"
  | "PATIENT_UPDATED"
  | "PATIENT_EDIT_REQUESTED"
  | "PATIENT_DATA_APPROVED_EDIT"
  | "PATIENT_DATA_REJECTED_EDIT"
  | "TOKEN_CREATED"
  | "TOKEN_STATUS_CHANGED"
  | "PATIENT_BRANCH_SHIFTED"
  | "PRESCRIPTION_CREATED"
  | "PRESCRIPTION_UPDATED"
  | "PRESCRIPTION_LOCKED"
  | "MEDICAL_REPORT_UPLOADED"
  | (string & {});

export type AuditEntityType =
  | "Branch"
  | "BranchSchedule"
  | "EmployeeProfile"
  | "PatientProfile"
  | "PatientEditRequest"
  | "Token"
  | "Prescription"
  | "MedicalReport"
  | "User"
  | (string & {});

export interface LogAuditParams {
  actorId: string;
  actorRole: UserRole;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  beforeState?: unknown;
  afterState?: unknown;
  ipAddress?: string | null;
}

function toAuditJson(
  value: unknown,
): Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return Prisma.JsonNull;
  }

  // Normalize Dates, BigInts, or class instances into plain JSON-compatible values.
  return JSON.parse(
    JSON.stringify(value, (_key, val) =>
      typeof val === "bigint" ? val.toString() : val,
    ),
  ) as Prisma.InputJsonValue;
}

/**
 * Writes an immutable AuditLog entry using the supplied Prisma transaction
 * client (`tx`) so audit records commit atomically with business mutations.
 */
export async function logAudit(
  tx: AuditPrismaClient,
  params: LogAuditParams,
): Promise<AuditLog> {
  return tx.auditLog.create({
    data: {
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      beforeState: toAuditJson(params.beforeState),
      afterState: toAuditJson(params.afterState),
      ipAddress: params.ipAddress ?? null,
    },
  });
}
