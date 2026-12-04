import { formatDhakaDateString } from "@/lib/date";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { prisma } from "@/lib/prisma";

type PrismaLike = Prisma.TransactionClient | typeof prisma;

/**
 * Generates the next sequential patient code for the current Asia/Dhaka year,
 * formatted as `PT-YYYY-XXXX` (e.g., `PT-2026-0001`).
 *
 * Call inside a transaction with P2002 retry handling on `patientCode`.
 */
export async function generateNextPatientCode(
  tx: PrismaLike,
): Promise<string> {
  const year = formatDhakaDateString().slice(0, 4);
  const prefix = `PT-${year}-`;

  const latest = await tx.patientProfile.findFirst({
    where: {
      patientCode: {
        startsWith: prefix,
      },
    },
    orderBy: {
      patientCode: "desc",
    },
    select: {
      patientCode: true,
    },
  });

  let nextNumber = 1;
  if (latest?.patientCode) {
    const suffix = latest.patientCode.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextNumber = parsed + 1;
    }
  }

  return `${prefix}${String(nextNumber).padStart(4, "0")}`;
}

export function isPatientCodeUniqueConflict(
  error: unknown,
): boolean {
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
    return target.includes("patientCode");
  }

  if (typeof target === "string") {
    return target.includes("patientCode");
  }

  return false;
}
