import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  ApiError,
  apiSuccess,
  handleApiError,
} from "@/lib/api-response";
import {
  getActiveChamberMinutes,
  normalizeAppointmentDate,
  parseTime24hToMinutes,
  toAppointmentDateString,
} from "@/lib/date";
import { analyticsOverviewQuerySchema } from "@/lib/validations";
import type {
  BookingSource,
  TokenStatus,
  VisitType,
} from "@/lib/generated/prisma/client";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as JsonObject)
    : null;
}

function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

function getDateKeys(from: Date, to: Date): string[] {
  const keys: string[] = [];
  for (
    let cursor = from.getTime();
    cursor <= to.getTime();
    cursor += MS_PER_DAY
  ) {
    keys.push(toAppointmentDateString(new Date(cursor)));
  }
  return keys;
}

function createStatusCounts(): Record<TokenStatus, number> {
  return {
    UPCOMING: 0,
    IN_ROOM: 0,
    CHECKED: 0,
    ABSENT: 0,
    FAILED: 0,
  };
}

function createVisitCounts(): Record<VisitType, number> {
  return { NEW: 0, OLD: 0 };
}

function createSourceCounts(): Record<BookingSource, number> {
  return { ONLINE: 0, WALK_IN: 0 };
}

export async function GET(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN"]);
    if (!authResult.ok) return authResult.response;

    const sp = req.nextUrl.searchParams;
    const query = analyticsOverviewQuerySchema.parse({
      from: sp.get("from") ?? undefined,
      to: sp.get("to") ?? undefined,
      branchId: sp.get("branchId") ?? undefined,
    });

    const today = normalizeAppointmentDate();
    const to = query.to ? normalizeAppointmentDate(query.to) : today;
    const from = query.from
      ? normalizeAppointmentDate(query.from)
      : addUtcDays(to, -6);

    if (from.getTime() > to.getTime()) {
      throw new ApiError(
        "BAD_REQUEST",
        "`from` must be on or before `to`.",
        400,
      );
    }

    const inclusiveDayCount =
      Math.floor((to.getTime() - from.getTime()) / MS_PER_DAY) + 1;
    if (inclusiveDayCount > 90) {
      throw new ApiError(
        "BAD_REQUEST",
        "Analytics date range cannot exceed 90 days.",
        400,
      );
    }

    const selectedBranchId =
      query.branchId && query.branchId !== "all" ? query.branchId : null;

    const branches = selectedBranchId
      ? await prisma.branch.findMany({
          where: { id: selectedBranchId },
          select: {
            id: true,
            name: true,
            city: true,
            dailyTokenLimit: true,
            avgConsultMins: true,
            schedules: {
              where: { isActive: true },
              select: {
                dayOfWeek: true,
                startTime: true,
                endTime: true,
                lunchStartTime: true,
                lunchEndTime: true,
              },
            },
          },
        })
      : await prisma.branch.findMany({
          where: { isActive: true },
          select: {
            id: true,
            name: true,
            city: true,
            dailyTokenLimit: true,
            avgConsultMins: true,
            schedules: {
              where: { isActive: true },
              select: {
                dayOfWeek: true,
                startTime: true,
                endTime: true,
                lunchStartTime: true,
                lunchEndTime: true,
              },
            },
          },
        });

    if (selectedBranchId && branches.length === 0) {
      throw new ApiError("NOT_FOUND", "Branch not found.", 404);
    }

    const branchIds = branches.map((branch) => branch.id);
    const tokenWhere = {
      appointmentDate: { gte: from, lte: to },
      ...(branchIds.length > 0 ? { branchId: { in: branchIds } } : {}),
    };

    const [
      tokenGroups,
      prescriptionRows,
      reportRows,
      shiftLogs,
      pendingEditRequestCount,
      oldestPendingEditRequest,
      pendingEmployeeCount,
      checkedPrescriptionCount,
      auditLogRows,
      lunchTokenRows,
      scopedTokenIds,
      scopedEmployeeIds,
    ] = await Promise.all([
      prisma.token.groupBy({
        by: ["appointmentDate", "branchId", "status", "visitType", "source"],
        where: tokenWhere,
        _count: { _all: true },
      }),
      prisma.prescription.findMany({
        where: {
          token: {
            appointmentDate: { gte: from, lte: to },
            ...(branchIds.length > 0
              ? { branchId: { in: branchIds } }
              : {}),
          },
        },
        select: {
          id: true,
          createdAt: true,
          branchId: true,
          token: {
            select: {
              status: true,
              appointmentDate: true,
            },
          },
        },
      }),
      prisma.medicalReport.findMany({
        where: {
          uploadedAt: {
            gte: from,
            lt: addUtcDays(to, 1),
          },
          ...(branchIds.length > 0
            ? {
                patient: {
                  tokens: {
                    some: tokenWhere,
                  },
                },
              }
            : {}),
        },
        select: { reportType: true },
      }),
      prisma.auditLog.findMany({
        where: {
          action: "PATIENT_BRANCH_SHIFTED",
          createdAt: {
            gte: from,
            lt: addUtcDays(to, 1),
          },
        },
        select: {
          beforeState: true,
          afterState: true,
        },
      }),
      prisma.patientEditRequest.count({
        where: { status: "PENDING" },
      }),
      prisma.patientEditRequest.findFirst({
        where: { status: "PENDING" },
        orderBy: { createdAt: "asc" },
        select: { createdAt: true },
      }),
      selectedBranchId
        ? prisma.employeeProfile.count({
            where: { status: "PENDING", branchId: selectedBranchId },
          })
        : prisma.employeeProfile.count({
            where: {
              status: "PENDING",
              ...(branchIds.length > 0
                ? { branchId: { in: branchIds } }
                : {}),
            },
          }),
      prisma.prescription.count({
        where: {
          token: {
            appointmentDate: { gte: from, lte: to },
            status: "CHECKED",
            ...(branchIds.length > 0
              ? { branchId: { in: branchIds } }
              : {}),
          },
        },
      }),
      prisma.auditLog.findMany({
        where: {
          createdAt: {
            gte: from,
            lt: addUtcDays(to, 1),
          },
        },
        select: {
          actorRole: true,
          entityType: true,
          action: true,
          entityId: true,
        },
      }),
      prisma.token.findMany({
        where: tokenWhere,
        select: {
          branchId: true,
          appointmentDate: true,
          scheduledTime: true,
        },
      }),
      prisma.token.findMany({
        where: tokenWhere,
        select: { id: true },
      }),
      prisma.employeeProfile.findMany({
        where: {
          ...(branchIds.length > 0
            ? { branchId: { in: branchIds } }
            : {}),
        },
        select: { id: true },
      }),
    ]);

    const dateKeys = getDateKeys(from, to);
    const dailyMap = new Map(
      dateKeys.map((date) => [
        date,
        {
          booked: 0,
          checked: 0,
          absent: 0,
          failed: 0,
          newCount: 0,
          oldCount: 0,
          prescriptionsCreated: 0,
        },
      ]),
    );

    const kpiStatusCounts = createStatusCounts();
    const kpiVisitCounts = createVisitCounts();
    const kpiSourceCounts = createSourceCounts();
    const branchBookedCounts = new Map<string, number>();
    const branchActiveByDate = new Map<string, number>();

    for (const row of tokenGroups) {
      const count = row._count._all;
      const dateKey = toAppointmentDateString(row.appointmentDate);
      const daily = dailyMap.get(dateKey);
      const statusKey = row.status as TokenStatus;
      const visitKey = row.visitType as VisitType;
      const sourceKey = row.source as BookingSource;

      kpiStatusCounts[statusKey] += count;
      kpiVisitCounts[visitKey] += count;
      kpiSourceCounts[sourceKey] += count;
      branchBookedCounts.set(
        row.branchId,
        (branchBookedCounts.get(row.branchId) ?? 0) +
          (statusKey === "FAILED" ? 0 : count),
      );

      const activeKey = `${row.branchId}:${dateKey}`;
      if (statusKey !== "FAILED") {
        branchActiveByDate.set(
          activeKey,
          (branchActiveByDate.get(activeKey) ?? 0) + count,
        );
      }

      if (daily) {
        if (statusKey !== "FAILED") daily.booked += count;
        if (statusKey === "CHECKED") daily.checked += count;
        if (statusKey === "ABSENT") daily.absent += count;
        if (statusKey === "FAILED") daily.failed += count;
        if (visitKey === "NEW") daily.newCount += count;
        if (visitKey === "OLD") daily.oldCount += count;
      }
    }

    for (const prescription of prescriptionRows) {
      const dateKey = toAppointmentDateString(
        normalizeAppointmentDate(prescription.createdAt),
      );
      const daily = dailyMap.get(dateKey);
      if (daily) daily.prescriptionsCreated += 1;
    }

    const scheduleByBranchDate = new Map<
      string,
      (typeof branches)[number]["schedules"][number]
    >();
    for (const branch of branches) {
      for (const schedule of branch.schedules) {
        scheduleByBranchDate.set(`${branch.id}:${schedule.dayOfWeek}`, schedule);
      }
    }

    const branchUtilization = branches.map((branch) => {
      let operatingDayCount = 0;
      let capacityReachedCount = 0;
      const bookedCount = branchBookedCounts.get(branch.id) ?? 0;

      for (const dateKey of dateKeys) {
        const date = normalizeAppointmentDate(dateKey);
        const schedule = scheduleByBranchDate.get(
          `${branch.id}:${date.getUTCDay()}`,
        );
        if (!schedule) continue;

        operatingDayCount += 1;
        const activeMinutes = getActiveChamberMinutes(schedule);
        const slotCapacity =
          branch.avgConsultMins > 0
            ? Math.floor(activeMinutes / branch.avgConsultMins)
            : 0;
        const effectiveCapacity = Math.min(
          branch.dailyTokenLimit,
          slotCapacity,
        );
        const activeCount =
          branchActiveByDate.get(`${branch.id}:${dateKey}`) ?? 0;
        if (effectiveCapacity > 0 && activeCount >= effectiveCapacity) {
          capacityReachedCount += 1;
        }
      }

      const possibleCapacity = operatingDayCount * branch.dailyTokenLimit;
      const utilizationPercent =
        possibleCapacity > 0
          ? Math.min(
              Math.round((bookedCount / possibleCapacity) * 100),
              100,
            )
          : 0;

      return {
        branchId: branch.id,
        branchName: branch.name,
        city: branch.city,
        bookedCount,
        dailyTokenLimit: branch.dailyTokenLimit,
        utilizationPercent,
        capacityReachedCount,
      };
    });

    let preLunchCount = 0;
    let postLunchCount = 0;
    let lunchBreakTokenCount = 0;
    for (const token of lunchTokenRows) {
      const date = normalizeAppointmentDate(token.appointmentDate);
      const schedule = scheduleByBranchDate.get(
        `${token.branchId}:${date.getUTCDay()}`,
      );
      if (
        !schedule?.lunchStartTime ||
        !schedule.lunchEndTime ||
        !token.scheduledTime
      ) {
        continue;
      }

      lunchBreakTokenCount += 1;
      const scheduledMinutes = parseTime24hToMinutes(token.scheduledTime);
      const lunchStartMinutes = parseTime24hToMinutes(
        schedule.lunchStartTime,
      );
      const lunchEndMinutes = parseTime24hToMinutes(schedule.lunchEndTime);
      if (scheduledMinutes < lunchStartMinutes) {
        preLunchCount += 1;
      } else if (scheduledMinutes >= lunchEndMinutes) {
        postLunchCount += 1;
      }
    }

    const incoming = new Map<string, number>();
    const outgoing = new Map<string, number>();
    const pairCounts = new Map<
      string,
      { fromBranchId: string; toBranchId: string; count: number }
    >();
    for (const log of shiftLogs) {
      const before = asObject(log.beforeState);
      const after = asObject(log.afterState);
      const fromBranchId =
        typeof before?.fromBranchId === "string" ? before.fromBranchId : null;
      const toBranchId =
        typeof after?.toBranchId === "string" ? after.toBranchId : null;
      if (!fromBranchId || !toBranchId) continue;
      if (
        selectedBranchId &&
        fromBranchId !== selectedBranchId &&
        toBranchId !== selectedBranchId
      ) {
        continue;
      }

      outgoing.set(fromBranchId, (outgoing.get(fromBranchId) ?? 0) + 1);
      incoming.set(toBranchId, (incoming.get(toBranchId) ?? 0) + 1);
      const pairKey = `${fromBranchId}:${toBranchId}`;
      const pair = pairCounts.get(pairKey);
      if (pair) {
        pair.count += 1;
      } else {
        pairCounts.set(pairKey, { fromBranchId, toBranchId, count: 1 });
      }
    }

    const reportCounts = { LAB: 0, IMAGING: 0, PREVIOUS_RX: 0 };
    for (const report of reportRows) {
      if (report.reportType in reportCounts) {
        reportCounts[
          report.reportType as keyof typeof reportCounts
        ] += 1;
      }
    }

    const checkedCount = kpiStatusCounts.CHECKED;
    const checkedWithoutPrescriptionCount =
      checkedCount - checkedPrescriptionCount;
    const checkedToPrescriptionConversionRate =
      checkedCount > 0
        ? Math.round((checkedPrescriptionCount / checkedCount) * 100)
        : 0;

    const auditActorRoleCounts = new Map<string, number>();
    const auditEntityTypeCounts = new Map<string, number>();
    const auditActionCounts = new Map<string, number>();
    const scopedAuditEntityIds = new Set([
      ...branches.map((branch) => branch.id),
      ...prescriptionRows.map((prescription) => prescription.id),
      ...scopedTokenIds.map((token) => token.id),
      ...scopedEmployeeIds.map((employee) => employee.id),
    ]);
    const filteredAuditLogRows =
      selectedBranchId === null
        ? auditLogRows
        : auditLogRows.filter((log) => {
            if (log.entityType === "Branch") {
              return branchIds.includes(log.entityId);
            }
            if (
              log.entityType === "Token" ||
              log.entityType === "Prescription" ||
              log.entityType === "EmployeeProfile"
            ) {
              return scopedAuditEntityIds.has(log.entityId);
            }
            return false;
          });

    for (const log of filteredAuditLogRows) {
      auditActorRoleCounts.set(
        log.actorRole,
        (auditActorRoleCounts.get(log.actorRole) ?? 0) + 1,
      );
      auditEntityTypeCounts.set(
        log.entityType,
        (auditEntityTypeCounts.get(log.entityType) ?? 0) + 1,
      );
      auditActionCounts.set(
        log.action,
        (auditActionCounts.get(log.action) ?? 0) + 1,
      );
    }

    const oldestPendingAgeDays = oldestPendingEditRequest
      ? Math.max(
          0,
          Math.floor(
            (today.getTime() -
              normalizeAppointmentDate(
                oldestPendingEditRequest.createdAt,
              ).getTime()) /
              MS_PER_DAY,
          ),
        )
      : 0;

    return apiSuccess({
      range: {
        from: toAppointmentDateString(from),
        to: toAppointmentDateString(to),
        branchId: selectedBranchId ?? "all",
      },
      kpis: {
        totalBooked:
          kpiStatusCounts.UPCOMING +
          kpiStatusCounts.IN_ROOM +
          kpiStatusCounts.CHECKED +
          kpiStatusCounts.ABSENT,
        checked: kpiStatusCounts.CHECKED,
        absent: kpiStatusCounts.ABSENT,
        failed: kpiStatusCounts.FAILED,
        upcoming: kpiStatusCounts.UPCOMING,
        inRoom: kpiStatusCounts.IN_ROOM,
        newCount: kpiVisitCounts.NEW,
        oldCount: kpiVisitCounts.OLD,
        onlineCount: kpiSourceCounts.ONLINE,
        walkInCount: kpiSourceCounts.WALK_IN,
        prescriptionsCreated: prescriptionRows.length,
      },
      dailyTimeSeries: dateKeys.map((date) => ({
        date,
        ...dailyMap.get(date)!,
      })),
      branchUtilization,
      lunchBreakImpact: {
        lunchBreakTokenCount,
        preLunchCount,
        postLunchCount,
      },
      crossBranchMobility: {
        incomingCount: [...incoming.values()].reduce(
          (total, count) => total + count,
          0,
        ),
        outgoingCount: [...outgoing.values()].reduce(
          (total, count) => total + count,
          0,
        ),
        pairs: [...pairCounts.values()],
      },
      clinicalCompleteness: {
        checkedCount,
        checkedWithPrescriptionCount: checkedPrescriptionCount,
        checkedWithoutPrescriptionCount,
        checkedToPrescriptionConversionRate,
        reportUploads: reportCounts,
      },
      governance: {
        pendingEditRequestCount,
        oldestPendingAgeDays,
        pendingEmployeeCount,
        auditLogCounts: {
          byActorRole: Object.fromEntries(auditActorRoleCounts),
          byEntityType: Object.fromEntries(auditEntityTypeCounts),
          byAction: Object.fromEntries(auditActionCounts),
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
