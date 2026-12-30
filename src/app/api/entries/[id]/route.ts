import { NextResponse } from "next/server";
import { deleteOwnedEntry } from "@/lib/store";
import { checkRateLimit, getClientIp } from "@/lib/security";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`delete:${ip}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment." },
      { status: 429 }
    );
  }

  const editToken = request.headers.get("x-edit-token")?.trim();
  if (!editToken) {
    return NextResponse.json({ error: "Missing edit token." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id || id.length > 100) {
    return NextResponse.json({ error: "Invalid entry ID." }, { status: 400 });
  }

  try {
    const outcome = await deleteOwnedEntry(id, editToken);
    if (outcome === "not_found") {
      return NextResponse.json({ error: "Entry not found." }, { status: 404 });
    }
    if (outcome === "unauthorized") {
      return NextResponse.json(
        { error: "You do not have permission to remove this entry." },
        { status: 403 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/entries/[id] failed:", err);
    return NextResponse.json(
      { error: "Could not remove entry right now." },
      { status: 500 }
    );
  }
}
