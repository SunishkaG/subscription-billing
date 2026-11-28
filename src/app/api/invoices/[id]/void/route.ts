import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { BadRequestError, jsonError } from "@/lib/errors";
import { voidInvoiceSchema } from "@/lib/validation/invoices";
import { voidInvoice } from "@/services/invoiceLifecycle";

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
    const body = await request.json().catch(() => {
      throw new BadRequestError("Invalid JSON body");
    });
    const parsed = voidInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestError(parsed.error.issues[0]?.message ?? "Void reason is required");
    }
    const invoice = await voidInvoice(actor, id, parsed.data.reason);
    return NextResponse.json({ invoice });
  } catch (error) {
    return jsonError(error);
  }
}
