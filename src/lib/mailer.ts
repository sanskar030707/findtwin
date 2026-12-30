import type { PublicTwinEntry } from "./validation";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendTwinMatchEmails(params: {
  newEntry: PublicTwinEntry;
  waitingRecipients: Array<{ email: string; fullName: string }>;
}): Promise<{ sentCount: number; mode: "resend" | "console" }> {
  const { newEntry, waitingRecipients } = params;
  if (waitingRecipients.length === 0) {
    return { sentCount: 0, mode: process.env.RESEND_API_KEY ? "resend" : "console" };
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail =
    process.env.NOTIFY_FROM_EMAIL?.trim() || "NST Twin Finder <onboarding@resend.dev>";
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";

  if (!resendKey) {
    for (const recipient of waitingRecipients) {
      console.info(
        `[Twin Alert Preview] To: ${recipient.email} | Code: ${newEntry.twinCode} | Matched with: ${newEntry.fullName} (${newEntry.campus}, ${newEntry.batch})`
      );
    }
    return { sentCount: waitingRecipients.length, mode: "console" };
  }

  let sentCount = 0;
  await Promise.allSettled(
    waitingRecipients.map(async (recipient) => {
      const html = `
        <div style="background:#05060a;color:#f4f4f5;font-family:Inter,system-ui,sans-serif;padding:32px;border-radius:16px;max-width:520px;margin:0 auto;">
          <p style="font-size:11px;letter-spacing:0.22em;text-transform:uppercase;color:#a1a1aa;margin:0 0 8px;">Newton School of Technology • Wrapped 2026</p>
          <h1 style="font-size:28px;margin:0 0 12px;color:#9ad4ff;">Your Twin Code matched!</h1>
          <p style="font-size:15px;line-height:1.5;color:#d4d4d8;margin:0 0 20px;">
            Hey ${escapeHtml(recipient.fullName)}, someone just entered your exact code
            <strong style="color:#ffffff;">${escapeHtml(newEntry.twinCode)}</strong>:
          </p>
          <div style="background:#0f1220;border:1px solid rgba(255,255,255,0.12);border-radius:12px;padding:18px;margin-bottom:22px;">
            <p style="margin:0;font-size:20px;font-weight:700;color:#ffffff;">${escapeHtml(newEntry.fullName)}</p>
            <p style="margin:4px 0 0;font-size:14px;color:#a1a1aa;">${escapeHtml(newEntry.campus)} Campus • ${escapeHtml(newEntry.batch)}</p>
          </div>
          <a href="${escapeHtml(appUrl)}" style="display:inline-block;background:#9ad4ff;color:#05060a;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px;">
            View Match &amp; Download Card
          </a>
        </div>
      `;

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [recipient.email],
          subject: `Your NST Twin matched on ${newEntry.twinCode}!`,
          html,
        }),
      });

      if (res.ok) {
        sentCount++;
      } else {
        const bodyText = await res.text().catch(() => "");
        console.error(`Resend email failed for ${recipient.email}:`, res.status, bodyText);
      }
    })
  );

  return { sentCount, mode: "resend" };
}
