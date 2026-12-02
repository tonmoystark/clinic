import { NextResponse } from "next/server";
import { Prisma } from "@/lib/generated/prisma/client";

export type ApiErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "ACCOUNT_SUSPENDED"
  | "EMPLOYEE_NOT_ACTIVE"
  | "NOT_FOUND"
  | "CONFLICT"
  | "DAILY_LIMIT_REACHED"
  | "BRANCH_INACTIVE"
  | "BRANCH_CLOSED"
  | "PRESCRIPTION_LOCKED"
  | "INTERNAL_SERVER_ERROR"
  | (string & {});

export interface ApiSuccessEnvelope<
  T,
  M extends Record<string, unknown> | undefined = Record<string, unknown>,
> {
  success: true;
  data: T;
  meta?: M;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: ApiErrorCode;
    message: string;
    details: unknown;
  };
}

export class ApiError extends Error {
  public readonly code: ApiErrorCode;
  public readonly status: number;
  public readonly details: unknown;

  constructor(
    code: ApiErrorCode,
    message: string,
    status = 400,
    details: unknown = null,
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function apiSuccess<
  T,
  M extends Record<string, unknown> | undefined = undefined,
>(
  data: T,
  options?: {
    status?: number;
    meta?: M;
    headers?: HeadersInit;
  },
): NextResponse<ApiSuccessEnvelope<T, M>> {
  const body: ApiSuccessEnvelope<T, M> =
    options?.meta !== undefined
      ? { success: true, data, meta: options.meta }
      : { success: true, data };

  return NextResponse.json(body, {
    status: options?.status ?? 200,
    headers: options?.headers,
  });
}

export function apiCreated<
  T,
  M extends Record<string, unknown> | undefined = undefined,
>(
  data: T,
  meta?: M,
  headers?: HeadersInit,
): NextResponse<ApiSuccessEnvelope<T, M>> {
  return apiSuccess(data, { status: 201, meta, headers });
}

export function apiError(
  code: ApiErrorCode,
  message: string,
  options?: {
    status?: number;
    details?: unknown;
    headers?: HeadersInit;
  },
): NextResponse<ApiErrorEnvelope> {
  const body: ApiErrorEnvelope = {
    success: false,
    error: {
      code,
      message,
      details: options?.details ?? null,
    },
  };

  return NextResponse.json(body, {
    status: options?.status ?? 400,
    headers: options?.headers,
  });
}

interface ZodLikeError {
  name: string;
  issues: Array<{
    path: Array<string | number>;
    message: string;
    code?: string;
  }>;
}

function isZodLikeError(error: unknown): error is ZodLikeError {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name: unknown }).name === "ZodError" &&
    "issues" in error &&
    Array.isArray((error as { issues: unknown }).issues)
  );
}

export function handleApiError(error: unknown): NextResponse<ApiErrorEnvelope> {
  if (error instanceof ApiError) {
    return apiError(error.code, error.message, {
      status: error.status,
      details: error.details,
    });
  }

  if (isZodLikeError(error)) {
    const formatted = error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    }));
    return apiError("VALIDATION_ERROR", "Invalid request payload.", {
      status: 400,
      details: formatted,
    });
  }

  if (error instanceof SyntaxError) {
    return apiError("BAD_REQUEST", "Malformed JSON request body.", {
      status: 400,
    });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return apiError(
        "CONFLICT",
        "A record with the given unique value already exists.",
        {
          status: 409,
          details: error.meta ?? null,
        },
      );
    }

    if (error.code === "P2025") {
      return apiError("NOT_FOUND", "The requested record was not found.", {
        status: 404,
      });
    }

    if (error.code === "P2003") {
      return apiError(
        "BAD_REQUEST",
        "Referenced record does not exist or cannot be modified.",
        {
          status: 400,
          details: error.meta ?? null,
        },
      );
    }
  }

  console.error("[API_ERROR]", error);
  return apiError("INTERNAL_SERVER_ERROR", "An unexpected error occurred.", {
    status: 500,
  });
}
