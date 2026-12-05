import { formatDhakaDateString } from "@/lib/date";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { prisma } from "@/lib/prisma";

type PrismaLike = Prisma.TransactionClient | typeof prisma;

export const MAX_RX_RETRY_ATTEMPTS = 5;
export const PRESCRIPTION_AUTO_LOCK_MS = 24 * 60 * 60 * 1000;

export const prescriptionDetailSelect = {
  id: true,
  prescriptionCode: true,
  tokenId: true,
  patientId: true,
  branchId: true,
  vitals: true,
  symptoms: true,
  diagnosis: true,
  advice: true,
  recommendedTests: true,
  followUpDate: true,
  isLocked: true,
  createdAt: true,
  updatedAt: true,
  medicines: {
    orderBy: { sortOrder: "asc" as const },
    select: {
      id: true,
      medicineName: true,
      dosage: true,
      mealRelation: true,
      duration: true,
      notes: true,
      sortOrder: true,
    },
  },
  patient: {
    select: {
      id: true,
      patientCode: true,
      fullName: true,
      phone: true,
      age: true,
      gender: true,
      bloodGroup: true,
      address: true,
      chronicNotes: true,
    },
  },
  branch: {
    select: {
      id: true,
      name: true,
      address: true,
      city: true,
      contactPhone: true,
    },
  },
  token: {
    select: {
      id: true,
      tokenNumber: true,
      appointmentDate: true,
      scheduledTime: true,
      status: true,
      visitType: true,
      chiefComplaint: true,
    },
  },
} as const;

export function getPrescriptionLockInfo(prescription: {
  isLocked: boolean;
  createdAt: Date;
}) {
  const autoLockAt = new Date(
    prescription.createdAt.getTime() + PRESCRIPTION_AUTO_LOCK_MS,
  );
  const isAutoLocked = Date.now() >= autoLockAt.getTime();
  const effectiveIsLocked = prescription.isLocked || isAutoLocked;
  const lockReason: "MANUAL" | "AUTO_24H" | null = prescription.isLocked
    ? "MANUAL"
    : isAutoLocked
      ? "AUTO_24H"
      : null;

  return {
    effectiveIsLocked,
    lockReason,
    autoLockAt,
  };
}

/**
 * Generates the next sequential prescription code for the current Asia/Dhaka
 * year, formatted as `RX-YYYY-XXXXX` (e.g., `RX-2026-00001`).
 */
export async function generateNextPrescriptionCode(
  tx: PrismaLike,
): Promise<string> {
  const year = formatDhakaDateString().slice(0, 4);
  const prefix = `RX-${year}-`;

  const latest = await tx.prescription.findFirst({
    where: {
      prescriptionCode: {
        startsWith: prefix,
      },
    },
    orderBy: {
      prescriptionCode: "desc",
    },
    select: {
      prescriptionCode: true,
    },
  });

  let nextNumber = 1;
  if (latest?.prescriptionCode) {
    const suffix = latest.prescriptionCode.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextNumber = parsed + 1;
    }
  }

  return `${prefix}${String(nextNumber).padStart(5, "0")}`;
}

export function isPrescriptionCodeUniqueConflict(error: unknown): boolean {
  if (
    typeof error !== "object" ||
    error === null ||
    !("code" in error) ||
    (error as { code: unknown }).code !== "P2002"
  ) {
    return false;
  }

  const meta = (error as { meta?: { target?: unknown } }).meta;
  const target = meta?.target;

  if (Array.isArray(target)) {
    return target.includes("prescriptionCode");
  }

  if (typeof target === "string") {
    return target.includes("prescriptionCode");
  }

  return false;
}
