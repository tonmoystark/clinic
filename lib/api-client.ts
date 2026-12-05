export interface ApiResponse<T, M = Record<string, unknown>> {
  data: T;
  meta?: M;
}

interface RawSuccessEnvelope<T, M> {
  success: true;
  data: T;
  meta?: M;
}

interface RawErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details: unknown;

  constructor(
    code: string,
    message: string,
    status: number,
    details: unknown = null,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function buildQueryString(
  params?: Record<string, string | number | boolean | null | undefined>,
): string {
  if (!params) return "";
  const sp = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    sp.set(key, String(value));
  }

  const query = sp.toString();
  return query ? `?${query}` : "";
}

export interface ApiFetchOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  params?: Record<string, string | number | boolean | null | undefined>;
}

/**
 * Typed fetch wrapper for `/api/**` Route Handlers.
 * Unwraps `{ success: true, data, meta }` and throws `ApiClientError` on failures.
 */
export async function apiFetch<T, M = Record<string, unknown>>(
  url: string,
  options: ApiFetchOptions = {},
): Promise<ApiResponse<T, M>> {
  const { body, params, headers, ...rest } = options;
  const fullUrl = `${url}${buildQueryString(params)}`;

  const mergedHeaders = new Headers(headers);
  if (body !== undefined && !mergedHeaders.has("Content-Type")) {
    mergedHeaders.set("Content-Type", "application/json");
  }

  const response = await fetch(fullUrl, {
    credentials: "include",
    ...rest,
    headers: mergedHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let payload: RawSuccessEnvelope<T, M> | RawErrorEnvelope | null = null;
  try {
    payload = (await response.json()) as
      | RawSuccessEnvelope<T, M>
      | RawErrorEnvelope;
  } catch {
    if (!response.ok) {
      throw new ApiClientError(
        "HTTP_ERROR",
        `Request failed with status ${response.status}.`,
        response.status,
      );
    }
    throw new ApiClientError(
      "INVALID_JSON",
      "Server returned an invalid JSON response.",
      response.status,
    );
  }

  if (!response.ok || !payload || !payload.success) {
    const err =
      payload && "error" in payload
        ? payload.error
        : {
            code: "HTTP_ERROR",
            message: `Request failed with status ${response.status}.`,
            details: null,
          };

    throw new ApiClientError(
      err.code,
      err.message,
      response.status,
      err.details ?? null,
    );
  }

  return {
    data: payload.data,
    meta: payload.meta,
  };
}
