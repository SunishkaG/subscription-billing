import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { jsonError } from "@/lib/errors";
import { getDashboardData } from "@/services/dashboard";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await requireAuth();
    const dashboard = await getDashboardData(actor);
    return NextResponse.json(dashboard);
  } catch (error) {
    return jsonError(error);
  }
}
