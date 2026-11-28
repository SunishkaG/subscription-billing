import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { BadRequestError, jsonError } from "@/lib/errors";
import { dismissOverdueAlert } from "@/services/alerts";

const uuidSchema = z.string().uuid();

export async function POST(
  request: Request,
  context: { params: Promise<{ invoiceId: string }> },
) {
  try {
    assertSameOrigin(request);
    const actor = await requireAuth();
    const { invoiceId } = await context.params;
    if (!uuidSchema.safeParse(invoiceId).success) {
      throw new BadRequestError("Invalid invoice id");
    }
    const result = await dismissOverdueAlert(actor, invoiceId);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
