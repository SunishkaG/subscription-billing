import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { jsonError } from "@/lib/errors";
import { bulkGenerateCurrentInvoices } from "@/services/bulkBilling";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireAuth();
    const report = await bulkGenerateCurrentInvoices(actor);
    return NextResponse.json(report);
  } catch (error) {
    return jsonError(error);
  }
}
