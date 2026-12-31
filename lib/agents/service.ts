import { AppError } from "@/lib/errors";

/** An error the service reported. `code` is listed in docs/api-contract.md. */
export class ServiceError extends AppError {
  constructor(
    detail: string,
    readonly code: string | null,
    readonly retryAfter: number | null = null,
  ) {
    super(() => detail);
  }
}

/** The service writes `detail` for the artist. Returns null when the body carries none. */
export function serviceError(body: unknown): ServiceError | null {
  const { detail, code, retry_after_s } = (body ?? {}) as Record<string, unknown>;
  if (typeof detail !== "string" || !detail.trim()) return null;
  return new ServiceError(
    detail,
    typeof code === "string" ? code : null,
    typeof retry_after_s === "number" && retry_after_s > 0 ? retry_after_s : null,
  );
}

export type Send = (
  path: string,
  options?: { method?: "GET" | "POST"; body?: unknown; accept?: string },
) => Promise<Response>;

/** Requests to the FastAPI service, with the artist's token. Throws on every status that is not 2xx. */
export function createSender(baseUrl: string, accessToken: () => Promise<string | null>): Send {
  return async (path, { method = "POST", body, accept = "application/json" } = {}) => {
    const token = await accessToken();
    const response = await fetch(baseUrl + path, {
      method,
      headers: {
        Accept: accept,
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).catch(() => {
      throw new AppError((t) => t.agentUnreachable);
    });
    if (!response.ok) {
      const failure = serviceError(await response.json().catch(() => null));
      throw failure ?? new AppError((t) => t.agentStatus(response.status));
    }
    return response;
  };
}
