import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { APP_TIMEZONE, getTodayIstDateString } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "ok",
      database: "connected",
      timezone: APP_TIMEZONE,
      todayIst: getTodayIstDateString(),
    });
  } catch (error) {
    console.error("Health check failed:", error);
    return NextResponse.json(
      {
        status: "error",
        database: "disconnected",
      },
      { status: 500 },
    );
  }
}
