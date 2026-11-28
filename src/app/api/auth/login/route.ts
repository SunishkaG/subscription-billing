import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession, setSessionCookie, verifyPassword } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { db } from "@/lib/db";
import { BadRequestError, UnauthorizedError, jsonError } from "@/lib/errors";

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);

    const body = await request.json().catch(() => {
      throw new BadRequestError("Invalid JSON body");
    });
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestError("Valid email and password are required");
    }

    const normalizedEmail = parsed.data.email.toLowerCase();
    const user = await db.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
      throw new UnauthorizedError("Invalid email or password");
    }

    const { rawToken, expiresAt } = await createSession(user.id);
    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
    setSessionCookie(response, rawToken, expiresAt);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
