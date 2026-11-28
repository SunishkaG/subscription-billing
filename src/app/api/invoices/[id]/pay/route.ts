import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { BadRequestError, jsonError } from "@/lib/errors";
import { markInvoicePaid } from "@/services/invoiceLifecycle";

const uuidSchema = z.string().uuid();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(request);
    const actor = await requireAuth();
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      throw new BadRequestError("Invalid invoice id");
    }
    const invoice = await markInvoicePaid(actor, id);
    return NextResponse.json({ invoice });
  } catch (error) {
    return jsonError(error);
  }
}
