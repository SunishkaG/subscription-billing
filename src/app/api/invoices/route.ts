import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { BadRequestError, jsonError } from "@/lib/errors";
import { createInvoiceSchema } from "@/lib/validation/invoices";
import { createManualInvoice } from "@/services/invoiceLifecycle";
import { parseInvoiceListParams, queryInvoices } from "@/services/invoiceQueries";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireAuth();
    const { searchParams } = new URL(request.url);
    const raw: Record<string, string | undefined> = {};
    for (const [k, v] of searchParams.entries()) {
      raw[k] = v;
    }
    const query = parseInvoiceListParams(raw);
    const result = await queryInvoices(actor, query);
    return NextResponse.json(result);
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
