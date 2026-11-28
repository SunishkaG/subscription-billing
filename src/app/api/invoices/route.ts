import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { BadRequestError, jsonError } from "@/lib/errors";
import { createInvoiceSchema } from "@/lib/validation/invoices";
import { createManualInvoice } from "@/services/invoiceLifecycle";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireAuth();
    const body = await request.json().catch(() => {
      throw new BadRequestError("Invalid JSON body");
    });

    const parsed = createInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestError(parsed.error.issues[0]?.message ?? "Invalid invoice input");
    }

    const invoice = await createManualInvoice(actor, parsed.data);
    return NextResponse.json({ invoice }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
