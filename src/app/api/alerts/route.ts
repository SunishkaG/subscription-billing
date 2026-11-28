import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { jsonError } from "@/lib/errors";
import { listOverdueAlerts } from "@/services/alerts";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await requireAuth();
    const alerts = await listOverdueAlerts(actor);
    return NextResponse.json({ count: alerts.length, alerts });
  } catch (error) {
    return jsonError(error);
  }
}
