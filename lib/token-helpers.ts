import { ApiError } from "@/lib/api-response";
import {
  computeScheduledTime,
  getDhakaDayOfWeek,
  isScheduledSlotWithinChamberHours,
  isWithinLunchWindow,
  ScheduledTimeOverflowError,
  toAppointmentDateString,
} from "@/lib/date";
import type {
  BookingSource,
  Prisma,
  VisitType,
} from "@/lib/generated/prisma/client";

export const MAX_TOKEN_RETRY_ATTEMPTS = 5;

export const tokenDetailSelect = {
  id: true,
  tokenNumber: true,
  appointmentDate: true,
  scheduledTime: true,
  status: true,
  visitType: true,
  source: true,
  chiefComplaint: true,
  branchId: true,
  patientId: true,
  createdById: true,
  checkedInAt: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
  branch: {
    select: {
      id: true,
      name: true,
      city: true,
      address: true,
      contactPhone: true,
      dailyTokenLimit: true,
      avgConsultMins: true,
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
    },
  },
  createdBy: {
    select: {
      id: true,
      name: true,
      role: true,
    },
  },
} as const;

export function isTokenNumberUniqueConflict(error: unknown): boolean {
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
    return target.includes("tokenNumber");
  }

  if (typeof target === "string") {
    return target.includes("tokenNumber");
  }

  return true;
}

export interface IssueTokenInTxParams {
  branchId: string;
  patientId: string;
  appointmentDate: Date;
  source: BookingSource;
  chiefComplaint?: string | null;
  createdById: string;
  excludeTokenId?: string;
}

/**
 * Shared atomic token issuance logic used by both `POST /api/tokens`
 * and `PATCH /api/tokens/[id]/shift-branch`.
 */
export async function issueTokenInTx(
  tx: Prisma.TransactionClient,
  params: IssueTokenInTxParams,
) {
  const {
    branchId,
    patientId,
    appointmentDate,
    source,
    chiefComplaint,
    createdById,
    excludeTokenId,
  } = params;

  const dateStr = toAppointmentDateString(appointmentDate);
  const dayOfWeek = getDhakaDayOfWeek(appointmentDate);

  const branch = await tx.branch.findUnique({
    where: { id: branchId },
    select: {
      id: true,
      name: true,
      isActive: true,
      dailyTokenLimit: true,
      avgConsultMins: true,
      schedules: {
        where: { dayOfWeek },
        take: 1,
      },
    },
  });

  if (!branch) {
    throw new ApiError("NOT_FOUND", "Branch not found.", 404);
  }

  if (!branch.isActive) {
    throw new ApiError(
      "BRANCH_INACTIVE",
      `${branch.name} is currently inactive and not accepting tokens.`,
      400,
    );
  }

  const schedule = branch.schedules[0];
  if (!schedule || !schedule.isActive) {
    throw new ApiError(
      "BRANCH_CLOSED",
      `${branch.name} is closed on ${dateStr}.`,
      400,
    );
  }

  const patient = await tx.patientProfile.findUnique({
    where: { id: patientId },
    select: { id: true },
  });

  if (!patient) {
    throw new ApiError("NOT_FOUND", "Patient profile not found.", 404);
  }

  const existingActiveForPatient = await tx.token.findFirst({
    where: {
      branchId,
      patientId,
      appointmentDate,
      status: { in: ["UPCOMING", "IN_ROOM"] },
      ...(excludeTokenId ? { id: { not: excludeTokenId } } : {}),
    },
    select: { id: true, tokenNumber: true },
  });

  if (existingActiveForPatient) {
    throw new ApiError(
      "CONFLICT",
      `This patient already has active token #${existingActiveForPatient.tokenNumber} at ${branch.name} on ${dateStr}.`,
      409,
    );
  }

  const [activeTokenCount, maxTokenAgg, priorCheckedCount] = await Promise.all([
    tx.token.count({
      where: {
        branchId,
        appointmentDate,
        status: { not: "FAILED" },
      },
    }),
    tx.token.aggregate({
      where: { branchId, appointmentDate },
      _max: { tokenNumber: true },
    }),
    tx.token.count({
      where: {
        patientId,
        status: "CHECKED",
      },
    }),
  ]);

  if (activeTokenCount >= branch.dailyTokenLimit) {
    throw new ApiError(
      "DAILY_LIMIT_REACHED",
      `All ${branch.dailyTokenLimit} tokens for ${branch.name} on ${dateStr} are booked.`,
      409,
    );
  }

  const tokenNumber = (maxTokenAgg._max.tokenNumber ?? 0) + 1;
  const chamberSlotsFullMessage = `All consultation slots within chamber hours (${schedule.startTime}–${schedule.endTime}) for ${branch.name} on ${dateStr} are full.`;
  let scheduledTime: string;
  try {
    scheduledTime = computeScheduledTime(
      schedule.startTime,
      tokenNumber,
      branch.avgConsultMins,
      {
        lunchStartTime: schedule.lunchStartTime,
        lunchEndTime: schedule.lunchEndTime,
      },
    );
  } catch (error) {
    if (error instanceof ScheduledTimeOverflowError) {
      throw new ApiError("CHAMBER_SLOTS_FULL", chamberSlotsFullMessage, 409);
    }
    throw error;
  }

  if (
    isWithinLunchWindow(
      scheduledTime,
      {
        lunchStartTime: schedule.lunchStartTime,
        lunchEndTime: schedule.lunchEndTime,
      },
      branch.avgConsultMins,
    )
  ) {
    throw new ApiError(
      "LUNCH_BREAK_CONFLICT",
      `Consultations cannot be scheduled during lunch hours (${schedule.lunchStartTime}–${schedule.lunchEndTime}) at ${branch.name}.`,
      409,
    );
  }

  if (
    !isScheduledSlotWithinChamberHours({
      scheduledTime,
      endTime: schedule.endTime,
      avgConsultMins: branch.avgConsultMins,
      lunchStartTime: schedule.lunchStartTime,
      lunchEndTime: schedule.lunchEndTime,
    })
  ) {
    throw new ApiError(
      "CHAMBER_SLOTS_FULL",
      chamberSlotsFullMessage,
      409,
    );
  }

  const visitType: VisitType = priorCheckedCount > 0 ? "OLD" : "NEW";

  const token = await tx.token.create({
    data: {
      tokenNumber,
      appointmentDate,
      scheduledTime,
      status: "UPCOMING",
      visitType,
      source,
      chiefComplaint: chiefComplaint ?? null,
      branchId,
      patientId,
      createdById,
    },
    select: tokenDetailSelect,
  });

  const bookedCount = activeTokenCount + 1;
  const remainingTokens = Math.max(branch.dailyTokenLimit - bookedCount, 0);

  return {
    token,
    dateStr,
    dailyTokenLimit: branch.dailyTokenLimit,
    bookedCount,
    remainingTokens,
  };
}
