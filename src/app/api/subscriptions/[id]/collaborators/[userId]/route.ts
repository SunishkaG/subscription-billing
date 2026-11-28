import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { BadRequestError, jsonError } from "@/lib/errors";
import { removeSubscriptionCollaborator } from "@/services/subscriptions";

const uuidSchema = z.string().uuid();

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; userId: string }> },
) {
  try {
    assertSameOrigin(request, { requireJson: false });
    const actor = await requireAuth();
    const { id, userId } = await context.params;
    if (!uuidSchema.safeParse(id).success || !uuidSchema.safeParse(userId).success) {
      throw new BadRequestError("Invalid subscription or user id");
    }

    await removeSubscriptionCollaborator(actor, id, userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
