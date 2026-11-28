import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { BadRequestError, jsonError } from "@/lib/errors";
import { addCollaboratorSchema } from "@/lib/validation/subscriptions";
import { addSubscriptionCollaborator } from "@/services/subscriptions";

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

    const body = await request.json().catch(() => {
      throw new BadRequestError("Invalid JSON body");
    });
    const parsed = addCollaboratorSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestError(parsed.error.issues[0]?.message ?? "Invalid userId");
    }

    const collaborator = await addSubscriptionCollaborator(
      actor,
      parsedId.data,
      parsed.data.userId,
    );
    return NextResponse.json({ collaborator }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
