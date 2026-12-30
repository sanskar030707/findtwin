import { NextResponse } from "next/server";
import { lookupCode } from "@/lib/store";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { twinCodeSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`lookup:${ip}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many checks. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawCode = searchParams.get("code") ?? "";
  const parsed = twinCodeSchema.safeParse(rawCode);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid twin code." },
      { status: 400 }
    );
  }

  try {
    const result = await lookupCode(parsed.data);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("GET /api/lookup failed:", err);
    return NextResponse.json(
      { error: "Could not check code status right now." },
      { status: 500 }
    );
  }
}
