import { NextResponse } from "next/server";
import { getWaitingCodes } from "@/lib/store";
import { checkRateLimit, getClientIp } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`waiting:${ip}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  try {
    const items = await getWaitingCodes(80);
    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("GET /api/waiting failed:", err);
    return NextResponse.json(
      { error: "Unable to load waiting codes right now." },
      { status: 500 }
    );
  }
}
