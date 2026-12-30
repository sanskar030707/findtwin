import { NextResponse } from "next/server";
import { createEntry, DuplicateEntryError } from "@/lib/store";
import { sendTwinMatchEmails } from "@/lib/mailer";
import {
  checkRateLimit,
  generateEditToken,
  getClientIp,
  hashToken,
} from "@/lib/security";
import { createEntrySchema } from "@/lib/validation";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`submit:${ip}`, 15, 60_000 * 5);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many submissions from your connection. Please try again in ${limit.retryAfterSec}s.`,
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

  const parsed = createEntrySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Please check your details." },
      { status: 400 }
    );
  }

  // Silently reject bots that fill the hidden honeypot field
  if (parsed.data.website && parsed.data.website.trim().length > 0) {
    return NextResponse.json({ error: "Submission rejected." }, { status: 400 });
  }

  try {
    const editToken = generateEditToken();
    const editTokenHash = hashToken(editToken);
    const pinHash = parsed.data.checkPin ? hashToken(parsed.data.checkPin) : null;

    const { waitingRecipients, ...publicResult } = await createEntry({
      twinCode: parsed.data.twinCode,
      fullName: parsed.data.fullName,
      campus: parsed.data.campus,
      batch: parsed.data.batch,
      contactHandle: parsed.data.contactHandle,
      notifyEmail: parsed.data.notifyEmail,
      pinHash,
      editTokenHash,
    });

    // Notify any previously waiting twin(s) who opted in to email alerts
    let alertsSent = 0;
    if (waitingRecipients.length > 0) {
      const notify = await sendTwinMatchEmails({
        newEntry: publicResult.entry,
        waitingRecipients,
      }).catch((mailErr) => {
        console.error("Failed sending twin alert emails:", mailErr);
        return { sentCount: 0, mode: "console" as const };
      });
      alertsSent = notify.sentCount;
    }

    return NextResponse.json(
      {
        ...publicResult,
        editToken,
        alertsSent,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof DuplicateEntryError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    console.error("POST /api/entries failed:", err);
    return NextResponse.json(
      { error: "Unable to save your Twin Code right now. Please try again." },
      { status: 500 }
    );
  }
}
