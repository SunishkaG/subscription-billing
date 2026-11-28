import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { BadRequestError, jsonError } from "@/lib/errors";
import { createCreditNoteSchema } from "@/lib/validation/invoices";
import { issueCreditNote } from "@/services/invoiceLifecycle";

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
    const parsed = createCreditNoteSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestError(parsed.error.issues[0]?.message ?? "Invalid credit note input");
    }
    const creditNote = await issueCreditNote(actor, id, parsed.data);
    return NextResponse.json({ creditNote }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
