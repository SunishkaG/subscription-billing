import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { BadRequestError, jsonError } from "@/lib/errors";
import { createSubscriptionSchema } from "@/lib/validation/subscriptions";
import { createSubscription, listSubscriptions } from "@/services/subscriptions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireAuth();
    const { searchParams } = new URL(request.url);
    const rawStatus = searchParams.get("status") ?? "active";
    const status =
      rawStatus === "archived" || rawStatus === "all" || rawStatus === "active"
        ? rawStatus
        : "active";

    const subscriptions = await listSubscriptions(actor, { status });
    return NextResponse.json({ subscriptions });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireAuth();
    const body = await request.json().catch(() => {
      throw new BadRequestError("Invalid JSON body");
    });

    const parsed = createSubscriptionSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestError(parsed.error.issues[0]?.message ?? "Invalid subscription input");
    }

    const subscription = await createSubscription(actor, parsed.data);
    return NextResponse.json({ subscription }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
