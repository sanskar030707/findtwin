"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Share2, Sparkles } from "lucide-react";
import type { PublicTwinEntry } from "@/lib/validation";

interface ShareCardGeneratorProps {
  entry: PublicTwinEntry;
  matches: PublicTwinEntry[];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

export default function ShareCardGenerator({
  entry,
  matches,
}: ShareCardGeneratorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const [canShareFile, setCanShareFile] = useState(false);

  const isMatched = matches.length > 0;
  const shareCaption = isMatched
    ? `Found my Newton School of Technology Wrapped Twin! Code: ${entry.twinCode} — linked with ${matches
        .map((m) => m.fullName)
        .join(", ")}. Find yours at NST Twin Finder!`
    : `Waiting for my Newton School of Technology Wrapped Twin on code ${entry.twinCode}! If this is your code, drop it on NST Twin Finder so we can link up!`;

  useEffect(() => {
    setCanShareFile(
      typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function"
    );
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function renderCard() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const W = 1080;
      const H = 1350;
      canvas.width = W;
      canvas.height = H;

      if (document.fonts?.ready) {
        await document.fonts.ready;
      }

      // Base obsidian canvas
      ctx.fillStyle = "#05060a";
      ctx.fillRect(0, 0, W, H);

      // Ambient gradient glows
      const glowLeft = ctx.createRadialGradient(220, 260, 20, 220, 260, 520);
      glowLeft.addColorStop(0, "rgba(154, 212, 255, 0.16)");
      glowLeft.addColorStop(1, "rgba(5, 6, 10, 0)");
      ctx.fillStyle = glowLeft;
      ctx.fillRect(0, 0, W, H);

      const glowRight = ctx.createRadialGradient(860, 320, 20, 860, 320, 500);
      glowRight.addColorStop(0, "rgba(166, 242, 216, 0.14)");
      glowRight.addColorStop(1, "rgba(5, 6, 10, 0)");
      ctx.fillStyle = glowRight;
      ctx.fillRect(0, 0, W, H);

      const glowMid = ctx.createRadialGradient(540, 760, 40, 540, 760, 560);
      glowMid.addColorStop(0, "rgba(207, 196, 255, 0.12)");
      glowMid.addColorStop(1, "rgba(5, 6, 10, 0)");
      ctx.fillStyle = glowMid;
      ctx.fillRect(0, 0, W, H);

      // Subtle outer hairline border
      drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 42);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.10)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Top micro-badge
      ctx.textAlign = "center";
      ctx.font = "600 22px Inter, system-ui, sans-serif";
      ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
      ctx.fillText(
        "NEWTON SCHOOL OF TECHNOLOGY  •  WRAPPED 2026",
        W / 2,
        122
      );

      // Status pill
      const pillText = isMatched ? "WE FOUND OUR TWIN" : "LOOKING FOR MY TWIN";
      const pillW = isMatched ? 360 : 390;
      const pillH = 52;
      drawRoundedRect(ctx, (W - pillW) / 2, 152, pillW, pillH, 26);
      const pillGrad = ctx.createLinearGradient(
        (W - pillW) / 2,
        152,
        (W + pillW) / 2,
        204
      );
      pillGrad.addColorStop(0, "rgba(154, 212, 255, 0.18)");
      pillGrad.addColorStop(0.5, "rgba(207, 196, 255, 0.18)");
      pillGrad.addColorStop(1, "rgba(166, 242, 216, 0.18)");
      ctx.fillStyle = pillGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(154, 212, 255, 0.42)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = "700 21px 'Space Grotesk', system-ui, sans-serif";
      ctx.fillStyle = "#e2f2ff";
      ctx.fillText(pillText, W / 2, 186);

      // Load and draw tightly cropped twin-bots artwork seamlessly onto obsidian canvas
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          if (cancelled) return resolve();
          const targetW = 780;
          const targetH = Math.round((img.height / img.width) * targetW);
          const drawX = Math.round((W - targetW) / 2);
          const drawY = 232;

          ctx.save();
          ctx.globalCompositeOperation = "screen";
          ctx.drawImage(img, drawX, drawY, targetW, targetH);
          ctx.restore();

          // Soft edge feathering so artwork blends seamlessly into obsidian canvas
          const fadeBottom = ctx.createLinearGradient(
            0,
            drawY + targetH - 72,
            0,
            drawY + targetH + 4
          );
          fadeBottom.addColorStop(0, "rgba(5, 6, 10, 0)");
          fadeBottom.addColorStop(1, "rgba(5, 6, 10, 1)");
          ctx.fillStyle = fadeBottom;
          ctx.fillRect(drawX - 4, drawY + targetH - 72, targetW + 8, 80);

          const fadeTop = ctx.createLinearGradient(0, drawY - 4, 0, drawY + 42);
          fadeTop.addColorStop(0, "rgba(5, 6, 10, 1)");
          fadeTop.addColorStop(1, "rgba(5, 6, 10, 0)");
          ctx.fillStyle = fadeTop;
          ctx.fillRect(drawX - 4, drawY - 4, targetW + 8, 48);

          const fadeLeft = ctx.createLinearGradient(drawX - 4, 0, drawX + 48, 0);
          fadeLeft.addColorStop(0, "rgba(5, 6, 10, 1)");
          fadeLeft.addColorStop(1, "rgba(5, 6, 10, 0)");
          ctx.fillStyle = fadeLeft;
          ctx.fillRect(drawX - 4, drawY - 4, 54, targetH + 8);

          const fadeRight = ctx.createLinearGradient(
            drawX + targetW + 4,
            0,
            drawX + targetW - 48,
            0
          );
          fadeRight.addColorStop(0, "rgba(5, 6, 10, 1)");
          fadeRight.addColorStop(1, "rgba(5, 6, 10, 0)");
          ctx.fillStyle = fadeRight;
          ctx.fillRect(drawX + targetW - 50, drawY - 4, 54, targetH + 8);

          resolve();
        };
        img.onerror = () => resolve();
        img.src = "/images/twin-bots.jpg";
      });

      if (cancelled) return;

      // Label above code
      ctx.textAlign = "center";
      ctx.font = "500 23px Inter, system-ui, sans-serif";
      ctx.fillStyle = "rgba(212, 212, 216, 0.72)";
      ctx.fillText("TWIN CODE", W / 2, 756);

      // Huge gradient code typography
      const codeFontSize =
        entry.twinCode.length > 12 ? 90 : entry.twinCode.length > 9 ? 112 : 136;
      ctx.font = `700 ${codeFontSize}px 'Space Grotesk', system-ui, sans-serif`;
      const codeGrad = ctx.createLinearGradient(160, 770, W - 160, 890);
      codeGrad.addColorStop(0, "#9ad4ff");
      codeGrad.addColorStop(0.5, "#cfc4ff");
      codeGrad.addColorStop(1, "#a6f2d8");
      ctx.fillStyle = codeGrad;
      ctx.fillText(entry.twinCode, W / 2, 876);

      // Identity card panel(s)
      if (isMatched) {
        const primaryMatch = matches[0];
        const cardW = 430;
        const cardH = 190;
        const gap = 46;
        const startX = (W - (cardW * 2 + gap)) / 2;
        const cardY = 935;

        const drawStudentBox = (
          x: number,
          student: PublicTwinEntry,
          accent: string
        ) => {
          drawRoundedRect(ctx, x, cardY, cardW, cardH, 28);
          ctx.fillStyle = "rgba(19, 22, 34, 0.85)";
          ctx.fill();
          ctx.strokeStyle = accent;
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.textAlign = "center";
          ctx.font = "700 34px 'Space Grotesk', system-ui, sans-serif";
          ctx.fillStyle = "#ffffff";
          ctx.fillText(
            truncateText(ctx, student.fullName, cardW - 56),
            x + cardW / 2,
            cardY + 84
          );

          ctx.font = "500 22px Inter, system-ui, sans-serif";
          ctx.fillStyle = "rgba(212, 212, 216, 0.8)";
          ctx.fillText(
            `${student.campus}  •  ${student.batch}`,
            x + cardW / 2,
            cardY + 132
          );
        };

        drawStudentBox(startX, entry, "rgba(154, 212, 255, 0.48)");
        drawStudentBox(
          startX + cardW + gap,
          primaryMatch,
          "rgba(166, 242, 216, 0.48)"
        );

        // Connector badge in center
        ctx.beginPath();
        ctx.arc(W / 2, cardY + cardH / 2, 28, 0, Math.PI * 2);
        ctx.fillStyle = "#0b0d14";
        ctx.fill();
        ctx.strokeStyle = "#cfc4ff";
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.font = "700 26px 'JetBrains Mono', monospace";
        ctx.fillStyle = "#cfc4ff";
        ctx.fillText("<>", W / 2, cardY + cardH / 2 + 9);

        if (matches.length > 1) {
          ctx.font = "500 22px Inter, system-ui, sans-serif";
          ctx.fillStyle = "rgba(207, 196, 255, 0.9)";
          ctx.fillText(
            `+ ${matches.length - 1} more twin${matches.length - 1 > 1 ? "s" : ""} matched on this code!`,
            W / 2,
            1168
          );
        }
      } else {
        // Waiting state card
        const cardW = 780;
        const cardH = 190;
        const cardX = (W - cardW) / 2;
        const cardY = 935;

        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
        ctx.fillStyle = "rgba(19, 22, 34, 0.85)";
        ctx.fill();
        ctx.strokeStyle = "rgba(207, 196, 255, 0.35)";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.font = "700 38px 'Space Grotesk', system-ui, sans-serif";
        ctx.fillStyle = "#ffffff";
        ctx.fillText(
          truncateText(ctx, entry.fullName, cardW - 80),
          W / 2,
          cardY + 80
        );

        ctx.font = "500 24px Inter, system-ui, sans-serif";
        ctx.fillStyle = "rgba(212, 212, 216, 0.78)";
        ctx.fillText(
          `${entry.campus}  •  ${entry.batch}`,
          W / 2,
          cardY + 126
        );

        ctx.font = "500 20px 'JetBrains Mono', monospace";
        ctx.fillStyle = "#9ad4ff";
        ctx.fillText("Got this exact code? Enter it to link up!", W / 2, cardY + 166);
      }

      // Footer
      ctx.textAlign = "center";
      ctx.font = "600 22px 'JetBrains Mono', monospace";
      ctx.fillStyle = "rgba(161, 161, 170, 0.82)";
      ctx.fillText(">_ NST TWIN FINDER", W / 2, 1244);

      if (!cancelled) setReady(true);
    }

    renderCard();
    return () => {
      cancelled = true;
    };
  }, [entry, matches, isMatched]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = isMatched
      ? `nst-twin-${entry.twinCode.toLowerCase()}.png`
      : `nst-looking-for-${entry.twinCode.toLowerCase()}.png`;
    a.click();
  };

  const handleNativeShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !navigator.share) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png")
      );
      if (!blob) return;
      const file = new File(
        [blob],
        `nst-twin-${entry.twinCode.toLowerCase()}.png`,
        { type: "image/png" }
      );
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `NST Twin Code: ${entry.twinCode}`,
          text: shareCaption,
          files: [file],
        });
      } else {
        await navigator.share({
          title: `NST Twin Code: ${entry.twinCode}`,
          text: shareCaption,
        });
      }
    } catch {
      // User dismissed native share sheet
    }
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(shareCaption);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="mt-6 rounded-2xl border border-white/10 bg-black/40 p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-zinc-300">
          <Sparkles className="h-3.5 w-3.5 text-[#9ad4ff]" />
          {isMatched ? "Shareable Match Card" : "Share To Find Your Twin"}
        </div>
        <span className="font-mono text-[11px] text-zinc-500">1080 × 1350 PNG</span>
      </div>

      <div className="mx-auto mb-4 overflow-hidden rounded-xl border border-white/10 bg-[#05060a] shadow-2xl max-w-[290px]">
        <canvas
          ref={canvasRef}
          className={`block h-auto w-full transition-opacity duration-300 ${
            ready ? "opacity-100" : "opacity-0"
          }`}
        />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={handleDownload}
          disabled={!ready}
          className="twin-gradient-bg inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#05060a] transition hover:opacity-95 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          Download Card
        </button>

        {canShareFile && (
          <button
            type="button"
            onClick={handleNativeShare}
            disabled={!ready}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 disabled:opacity-50"
          >
            <Share2 className="h-4 w-4" />
            Share
          </button>
        )}

        <button
          type="button"
          onClick={handleCopyCaption}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-white/10"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-[#a6f2d8]" />
              Caption Copied
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" />
              Copy Caption
            </>
          )}
        </button>
      </div>
    </div>
  );
}
