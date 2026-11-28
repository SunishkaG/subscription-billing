import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { BadRequestError, jsonError } from "@/lib/errors";
import { updateInvoiceSchema } from "@/lib/validation/invoices";
import { getInvoiceDetail, updateInvoice } from "@/services/invoiceLifecycle";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid("Invalid invoice id");

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireAuth();
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      throw new BadRequestError("Invalid invoice id");
    }
    const invoice = await getInvoiceDetail(actor, id);
    return NextResponse.json({ invoice });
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
    if (!uuidSchema.safeParse(id).success) {
      throw new BadRequestError("Invalid invoice id");
    }
    const body = await request.json().catch(() => {
      throw new BadRequestError("Invalid JSON body");
    });
    const parsed = updateInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestError(parsed.error.issues[0]?.message ?? "Invalid invoice update");
    }

    const invoice = await updateInvoice(actor, id, parsed.data);
    return NextResponse.json({ invoice });
  } catch (error) {
    return jsonError(error);
  }
}
