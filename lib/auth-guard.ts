import type { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  apiError,
  handleApiError,
  type ApiErrorEnvelope,
} from "@/lib/api-response";
import type { EmployeeStatus, UserRole } from "@/lib/generated/prisma/client";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  phone: string | null;
  image: string | null;
  role: UserRole;
  banned: boolean;
  banReason: string | null;
  employeeProfile: {
    id: string;
    branchId: string | null;
    designation: string;
    status: EmployeeStatus;
  } | null;
  patientProfile: {
    id: string;
    patientCode: string;
  } | null;
}

export interface AuthContext {
  ok: true;
  user: AuthenticatedUser;
  session: {
    id: string;
    token: string;
    expiresAt: Date;
    ipAddress?: string | null;
    userAgent?: string | null;
  };
  ipAddress: string | null;
}

export interface AuthFailure {
  ok: false;
  response: NextResponse<ApiErrorEnvelope>;
}

export type AuthGuardResult = AuthContext | AuthFailure;

export function extractClientIp(
  req: Request | NextRequest,
  fallbackIp?: string | null,
): string | null {
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return fallbackIp ?? null;
}

/**
 * Validates the Better-Auth session from the request, blocks banned users,
 * enforces `employeeProfile.status === "ACTIVE"` for EMPLOYEE users, and
 * verifies membership in `allowedRoles` (when provided).
 */
export async function withAuth(
  req: Request | NextRequest,
  allowedRoles?: readonly UserRole[],
): Promise<AuthGuardResult> {
  const sessionResult = await auth.api.getSession({
    headers: req.headers,
  });

  if (!sessionResult?.user?.id || !sessionResult.session) {
    return {
      ok: false,
      response: apiError("UNAUTHORIZED", "Authentication required.", {
        status: 401,
      }),
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: sessionResult.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      phone: true,
      image: true,
      role: true,
      banned: true,
      banReason: true,
      employeeProfile: {
        select: {
          id: true,
          branchId: true,
          designation: true,
          status: true,
        },
      },
      patientProfile: {
        select: {
          id: true,
          patientCode: true,
        },
      },
    },
  });

  if (!user) {
    return {
      ok: false,
      response: apiError("UNAUTHORIZED", "Session user no longer exists.", {
        status: 401,
      }),
    };
  }

  if (user.banned) {
    return {
      ok: false,
      response: apiError(
        "ACCOUNT_SUSPENDED",
        user.banReason
          ? `Your account has been suspended: ${user.banReason}`
          : "Your account has been suspended.",
        { status: 403 },
      ),
    };
  }

  if (user.role === "EMPLOYEE") {
    const status = user.employeeProfile?.status;
    if (status !== "ACTIVE") {
      const message =
        status === "SUSPENDED"
          ? "Your employee account has been suspended."
          : "Your employee account is pending administrator approval.";

      return {
        ok: false,
        response: apiError("EMPLOYEE_NOT_ACTIVE", message, {
          status: 403,
          details: { employeeStatus: status ?? null },
        }),
      };
    }
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return {
      ok: false,
      response: apiError(
        "FORBIDDEN",
        "You do not have permission to perform this action.",
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    user,
    session: {
      id: sessionResult.session.id,
      token: sessionResult.session.token,
      expiresAt: sessionResult.session.expiresAt,
      ipAddress: sessionResult.session.ipAddress,
      userAgent: sessionResult.session.userAgent,
    },
    ipAddress: extractClientIp(req, sessionResult.session.ipAddress),
  };
}

/**
 * Convenience higher-order wrapper for Next.js App Router Route Handlers.
 * Automatically runs `withAuth` and normalizes thrown errors via `handleApiError`.
 */
export function withAuthHandler<
  TParams extends Record<string, string | string[]> = Record<string, never>,
>(
  allowedRoles: readonly UserRole[] | undefined,
  handler: (
    req: NextRequest,
    authCtx: AuthContext,
    context: { params: Promise<TParams> },
  ) => Promise<NextResponse | Response>,
) {
  return async (
    req: NextRequest,
    context: { params: Promise<TParams> },
  ): Promise<NextResponse | Response> => {
    try {
      const authResult = await withAuth(req, allowedRoles);
      if (!authResult.ok) {
        return authResult.response;
      }

      return await handler(req, authResult, context);
    } catch (error) {
      return handleApiError(error);
    }
  };
}
