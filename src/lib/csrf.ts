import { BadRequestError, ForbiddenError } from "./errors";

/**
 * Verifies same-origin for state-changing requests (POST/PATCH/PUT/DELETE)
 * to complement SameSite=Lax httpOnly cookies against CSRF attacks.
 */
export function assertSameOrigin(request: Request, options?: { requireJson?: boolean }): void {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return;
  }

  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    throw new ForbiddenError("Cross-site request blocked");
  }

  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");

  if (origin) {
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      throw new ForbiddenError("Invalid Origin header");
    }
    if (!host || originHost !== host) {
      throw new ForbiddenError("CSRF origin mismatch");
    }
  } else if (referer) {
    let refererHost: string;
    try {
      refererHost = new URL(referer).host;
    } catch {
      throw new ForbiddenError("Invalid Referer header");
    }
    if (!host || refererHost !== host) {
      throw new ForbiddenError("CSRF referer mismatch");
    }
  }

  if (options?.requireJson !== false) {
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      throw new BadRequestError("Content-Type must be application/json");
    }
  }
}
