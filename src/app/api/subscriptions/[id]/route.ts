import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { BadRequestError, jsonError } from "@/lib/errors";
import { updateSubscriptionSchema } from "@/lib/validation/subscriptions";
import { getSubscriptionDetail, updateSubscription } from "@/services/subscriptions";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid("Invalid subscription id");

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireAuth();
    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      throw new BadRequestError("Invalid subscription id");
    }

    const subscription = await getSubscriptionDetail(actor, parsedId.data);
    return NextResponse.json({ subscription });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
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
    const parsed = updateSubscriptionSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestError(parsed.error.issues[0]?.message ?? "Invalid subscription update");
    }

    const subscription = await updateSubscription(actor, parsedId.data, parsed.data);
    return NextResponse.json({ subscription });
  } catch (error) {
    return jsonError(error);
  }
}
