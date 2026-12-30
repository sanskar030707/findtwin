import { NextResponse } from "next/server";
import { getMatchesForOwnedEntry } from "@/lib/store";
import { checkRateLimit, getClientIp } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`matches:${ip}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment." },
      { status: 429 }
    );
  }

  const entryId = request.headers.get("x-entry-id")?.trim();
  const editToken = request.headers.get("x-edit-token")?.trim();

  if (!entryId || !editToken) {
    return NextResponse.json(
      { error: "Missing entry credentials." },
      { status: 401 }
    );
  }

  try {
    const result = await getMatchesForOwnedEntry(entryId, editToken);
    if (!result) {
      return NextResponse.json(
        { error: "Entry not found or credentials expired." },
        { status: 404 }
      );
    }
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("GET /api/matches failed:", err);
    return NextResponse.json(
      { error: "Unable to check for matches right now." },
      { status: 500 }
    );
  }
}
