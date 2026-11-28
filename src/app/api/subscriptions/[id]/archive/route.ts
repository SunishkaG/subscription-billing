import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { BadRequestError, jsonError } from "@/lib/errors";
import { archiveSubscription } from "@/services/subscriptions";

const uuidSchema = z.string().uuid("Invalid subscription id");

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const actor = await requireAuth();
    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      throw new BadRequestError("Invalid subscription id");
    }

    const subscription = await archiveSubscription(actor, parsedId.data);
    return NextResponse.json({ subscription });
  } catch (error) {
    return jsonError(error);
  }
}
