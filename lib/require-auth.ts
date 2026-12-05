import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type {
  EmployeeStatus,
  UserRole,
} from "@/lib/generated/prisma/client";

export interface ServerAuthUser {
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
    fullName: string;
  } | null;
}

export interface ServerAuthSession {
  session: {
    id: string;
    token: string;
    expiresAt: Date;
    ipAddress?: string | null;
    userAgent?: string | null;
  };
  user: ServerAuthUser;
}

export function getRoleHomePath(role: UserRole): string {
  switch (role) {
    case "DOCTOR_ADMIN":
      return "/doctor";
    case "EMPLOYEE":
      return "/employee";
    case "PATIENT":
    default:
      return "/patient";
  }
}

export function isUserSuspended(user: ServerAuthUser): boolean {
  return (
    user.banned ||
    (user.role === "EMPLOYEE" && user.employeeProfile?.status === "SUSPENDED")
  );
}

export function isEmployeePending(user: ServerAuthUser): boolean {
  return (
    user.role === "EMPLOYEE" &&
    !user.banned &&
    user.employeeProfile?.status !== "ACTIVE" &&
    user.employeeProfile?.status !== "SUSPENDED"
  );
}

/**
 * Resolves the safe landing destination for any authenticated user, taking
 * suspended and pending-employee states into account.
 */
export function getAuthenticatedRedirectPath(user: ServerAuthUser): string {
  if (isUserSuspended(user)) {
    return "/pending-approval?status=suspended";
  }

  if (isEmployeePending(user)) {
    return "/pending-approval";
  }

  return getRoleHomePath(user.role);
}

/**
 * Per-request memoized server auth lookup.
 * Validates the Better-Auth session and fetches fresh `User` + profile state
 * from PostgreSQL so suspensions and role changes take effect immediately.
 */
export const requireAuth = cache(
  async (): Promise<ServerAuthSession | null> => {
    const sessionResult = await auth.api.getSession({
      headers: await headers(),
    });

    if (!sessionResult?.user?.id || !sessionResult.session) {
      return null;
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
            fullName: true,
          },
        },
      },
    });

    if (!user) {
      return null;
    }

    return {
      session: {
        id: sessionResult.session.id,
        token: sessionResult.session.token,
        expiresAt: sessionResult.session.expiresAt,
        ipAddress: sessionResult.session.ipAddress,
        userAgent: sessionResult.session.userAgent,
      },
      user,
    };
  },
);

/**
 * Ensures the caller is authenticated, not suspended/banned, and (if EMPLOYEE)
 * approved (`ACTIVE`). Redirects cleanly otherwise.
 */
export async function requireActiveAuth(): Promise<ServerAuthSession> {
  const authSession = await requireAuth();

  if (!authSession) {
    redirect("/login");
  }

  if (isUserSuspended(authSession.user)) {
    redirect("/pending-approval?status=suspended");
  }

  if (isEmployeePending(authSession.user)) {
    redirect("/pending-approval");
  }

  return authSession;
}

/**
 * Enforces role-based page/layout access inside `<Suspense>` boundaries.
 * Redirects unauthenticated users to `/login`, pending/suspended staff to
 * `/pending-approval`, and wrong-role users to their own role home path.
 */
export async function requireRole(
  allowedRoles: readonly UserRole[],
): Promise<ServerAuthSession> {
  const authSession = await requireActiveAuth();

  if (!allowedRoles.includes(authSession.user.role)) {
    redirect(getRoleHomePath(authSession.user.role));
  }

  return authSession;
}
