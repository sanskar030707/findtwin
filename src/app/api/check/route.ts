import { NextResponse } from "next/server";
import { checkStatusByPin } from "@/lib/store";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { checkStatusSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  // Stricter rate limit to prevent PIN guessing
  const limit = checkRateLimit(`pincheck:${ip}`, 15, 60_000 * 5);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many check attempts. Please try again in ${limit.retryAfterSec}s.`,
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = checkStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Enter a valid code and PIN." },
      { status: 400 }
    );
  }

  try {
    const result = await checkStatusByPin(parsed.data.twinCode, parsed.data.pin);
    if (!result) {
      return NextResponse.json(
        {
          error:
            "No entry matched that Twin Code and Secret PIN. Double-check both and try again.",
        },
        { status: 404 }
      );
    }
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("POST /api/check failed:", err);
    return NextResponse.json(
      { error: "Unable to check your status right now." },
      { status: 500 }
    );
  }
}
