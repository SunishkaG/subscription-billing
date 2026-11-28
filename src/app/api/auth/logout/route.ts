import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, clearSessionCookie, deleteSessionByToken } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { jsonError } from "@/lib/errors";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request, { requireJson: false });

    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (rawToken) {
      await deleteSessionByToken(rawToken);
    }

    const response = NextResponse.json({ ok: true });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
