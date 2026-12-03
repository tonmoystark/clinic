import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/lib/auth-guard";
import {
  apiCreated,
  apiSuccess,
  handleApiError,
} from "@/lib/api-response";
import { logAudit } from "@/lib/audit";
import {
  getDhakaDayOfWeek,
  normalizeAppointmentDate,
  toAppointmentDateString,
} from "@/lib/date";
import {
  createBranchSchema,
  dateStringSchema,
} from "@/lib/validations";
import type {
  EmployeeStatus,
  TokenStatus,
} from "@/lib/generated/prisma/client";

type TokenStatusCounts = Record<TokenStatus, number>;
type EmployeeStatusCounts = Record<EmployeeStatus, number>;

function createEmptyTokenCounts(): TokenStatusCounts {
  return {
    UPCOMING: 0,
    IN_ROOM: 0,
    CHECKED: 0,
    ABSENT: 0,
    FAILED: 0,
  };
}

function createEmptyEmployeeCounts(): EmployeeStatusCounts {
  return {
    PENDING: 0,
    ACTIVE: 0,
    SUSPENDED: 0,
  };
}

export async function GET(req: NextRequest) {
  try {
    const authResult = await withAuth(req);
    if (!authResult.ok) return authResult.response;

    const { user } = authResult;
    const isAdmin = user.role === "DOCTOR_ADMIN";
    const isStaff = isAdmin || user.role === "EMPLOYEE";

    const includeInactiveParam =
      req.nextUrl.searchParams.get("includeInactive") === "true";
    const dateParam = req.nextUrl.searchParams.get("date");

    const parsedDateStr = dateParam ? dateStringSchema.parse(dateParam) : undefined;
    const appointmentDate = normalizeAppointmentDate(parsedDateStr);
    const dateStr = toAppointmentDateString(appointmentDate);
    const dayOfWeek = getDhakaDayOfWeek(appointmentDate);

    const branchWhere = isAdmin && includeInactiveParam ? {} : { isActive: true };

    const [branches, branchAggregate] = await Promise.all([
      prisma.branch.findMany({
        where: branchWhere,
        include: {
          schedules: {
            orderBy: { dayOfWeek: "asc" },
          },
        },
        orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
      }),
      prisma.branch.aggregate({
        where: branchWhere,
        _count: { _all: true },
        _sum: { dailyTokenLimit: true },
      }),
    ]);

    const branchIds = branches.map((b) => b.id);

    const [tokenGroups, employeeGroups] = await Promise.all([
      branchIds.length > 0
        ? prisma.token.groupBy({
            by: ["branchId", "status"],
            where: {
              branchId: { in: branchIds },
              appointmentDate,
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      isStaff && branchIds.length > 0
        ? prisma.employeeProfile.groupBy({
            by: ["branchId", "status"],
            where: {
              branchId: { in: branchIds },
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

    const tokenCountsByBranch = new Map<string, TokenStatusCounts>();
    for (const row of tokenGroups) {
      const counts =
        tokenCountsByBranch.get(row.branchId) ?? createEmptyTokenCounts();
      counts[row.status] = row._count._all;
      tokenCountsByBranch.set(row.branchId, counts);
    }

    const employeeCountsByBranch = new Map<string, EmployeeStatusCounts>();
    for (const row of employeeGroups) {
      if (!row.branchId) continue;
      const counts =
        employeeCountsByBranch.get(row.branchId) ?? createEmptyEmployeeCounts();
      counts[row.status] = row._count._all;
      employeeCountsByBranch.set(row.branchId, counts);
    }

    let totalBookedForDate = 0;
    let totalRemainingForDate = 0;
    let activeCount = 0;
    let inactiveCount = 0;

    const data = branches.map((branch) => {
      if (branch.isActive) activeCount += 1;
      else inactiveCount += 1;

      const tokenCounts =
        tokenCountsByBranch.get(branch.id) ?? createEmptyTokenCounts();

      // Active bookings count toward the daily cap (FAILED tokens do not consume slots).
      const bookedCount =
        tokenCounts.UPCOMING +
        tokenCounts.IN_ROOM +
        tokenCounts.CHECKED +
        tokenCounts.ABSENT;
      const remainingTokens = Math.max(branch.dailyTokenLimit - bookedCount, 0);

      totalBookedForDate += bookedCount;
      totalRemainingForDate += remainingTokens;

      const scheduleForDate =
        branch.schedules.find((s) => s.dayOfWeek === dayOfWeek) ?? null;
      const isOpenOnDate = Boolean(
        branch.isActive && scheduleForDate?.isActive,
      );

      const base = {
        ...branch,
        scheduleForDate,
        isOpenOnDate,
        dailyStats: {
          date: dateStr,
          dailyTokenLimit: branch.dailyTokenLimit,
          bookedCount,
          remainingTokens,
          upcomingCount: tokenCounts.UPCOMING,
          inRoomCount: tokenCounts.IN_ROOM,
          checkedCount: tokenCounts.CHECKED,
          absentCount: tokenCounts.ABSENT,
          failedCount: tokenCounts.FAILED,
        },
      };

      if (!isStaff) {
        return base;
      }

      const empCounts =
        employeeCountsByBranch.get(branch.id) ?? createEmptyEmployeeCounts();

      return {
        ...base,
        employeeStats: {
          active: empCounts.ACTIVE,
          pending: empCounts.PENDING,
          suspended: empCounts.SUSPENDED,
          total: empCounts.ACTIVE + empCounts.PENDING + empCounts.SUSPENDED,
        },
      };
    });

    return apiSuccess(data, {
      meta: {
        total: branchAggregate._count._all,
        activeCount,
        inactiveCount,
        date: dateStr,
        dayOfWeek,
        totalDailyCapacity: branchAggregate._sum.dailyTokenLimit ?? 0,
        totalBookedForDate,
        totalRemainingForDate,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await withAuth(req, ["DOCTOR_ADMIN"]);
    if (!authResult.ok) return authResult.response;

    const body: unknown = await req.json();
    const input = createBranchSchema.parse(body);

    const branch = await prisma.$transaction(async (tx) => {
      const created = await tx.branch.create({
        data: {
          name: input.name,
          address: input.address,
          city: input.city,
          contactPhone: input.contactPhone,
          dailyTokenLimit: input.dailyTokenLimit,
          avgConsultMins: input.avgConsultMins,
          isActive: input.isActive,
        },
        include: {
          schedules: {
            orderBy: { dayOfWeek: "asc" },
          },
        },
      });

      await logAudit(tx, {
        actorId: authResult.user.id,
        actorRole: authResult.user.role,
        action: "BRANCH_CREATED",
        entityType: "Branch",
        entityId: created.id,
        afterState: created,
        ipAddress: authResult.ipAddress,
      });

      return created;
    });

    return apiCreated(branch);
  } catch (error) {
    return handleApiError(error);
  }
}
