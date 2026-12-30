"use client";

import React, { useEffect } from "react";
import confetti from "canvas-confetti";
import {
  Clock,
  Link2,
  RefreshCw,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import type { PublicTwinEntry } from "@/lib/validation";
import ShareCardGenerator from "./ShareCardGenerator";

interface TwinMatchModalProps {
  open: boolean;
  entry: PublicTwinEntry | null;
  matches: PublicTwinEntry[];
  onClose: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}

function StudentBadge({
  student,
  label,
  accentClass,
}: {
  student: PublicTwinEntry;
  label: string;
  accentClass: string;
}) {
  return (
    <div
      className={`relative flex-1 rounded-2xl border bg-[#0b0e18]/90 p-5 text-left ${accentClass}`}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
          {label}
        </span>
        <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 font-mono text-[11px] text-zinc-300">
          {student.batch}
        </span>
      </div>

      <h3 className="font-display text-xl font-bold tracking-tight text-white">
        {student.fullName}
      </h3>
      <p className="mt-1 text-sm text-zinc-400">{student.campus} Campus</p>
    </div>
  );
}

export default function TwinMatchModal({
  open,
  entry,
  matches,
  onClose,
  onRefresh,
  refreshing,
}: TwinMatchModalProps) {
  const isMatched = matches.length > 0;

  useEffect(() => {
    if (!open || !entry) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);

    if (matches.length > 0) {
      const colors = ["#9ad4ff", "#cfc4ff", "#a6f2d8", "#ffffff"];
      confetti({
        particleCount: 70,
        spread: 72,
        origin: { y: 0.35 },
        colors,
      });
      const timer = setTimeout(() => {
        confetti({
          particleCount: 45,
          angle: 60,
          spread: 55,
          origin: { x: 0.1, y: 0.5 },
          colors,
        });
        confetti({
          particleCount: 45,
          angle: 120,
          spread: 55,
          origin: { x: 0.9, y: 0.5 },
          colors,
        });
      }, 220);
      return () => {
        clearTimeout(timer);
        document.body.style.overflow = prevOverflow;
        window.removeEventListener("keydown", handleKey);
      };
    }

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [open, entry, matches.length, onClose]);

  if (!open || !entry) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={isMatched ? "Twin match found" : "Your twin has not entered yet"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl p-5 sm:p-7">
        {/* Ambient top glow */}
        <div
          className="pointer-events-none absolute -top-24 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full blur-3xl"
          style={{
            background: isMatched
              ? "linear-gradient(90deg, rgba(154,212,255,0.28), rgba(207,196,255,0.28), rgba(166,242,216,0.28))"
              : "radial-gradient(circle, rgba(207,196,255,0.22), transparent 70%)",
          }}
        />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 z-10 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative text-center">
          <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-zinc-200">
            {isMatched ? (
              <>
                <Sparkles className="h-3.5 w-3.5 text-[#a6f2d8]" />
                Match Found!
              </>
            ) : (
              <>
                <Clock className="h-3.5 w-3.5 text-[#cfc4ff]" />
                Saved &amp; Waiting
              </>
            )}
          </div>

          <p className="font-mono text-xs uppercase tracking-[0.26em] text-zinc-400">
            Your Twin Code
          </p>
          <h2 className="twin-gradient-text mt-1 font-display text-4xl font-bold tracking-tight sm:text-5xl">
            {entry.twinCode}
          </h2>

          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-300">
            {isMatched
              ? matches.length === 1
                ? "We found your twin! Here is their name and batch:"
                : `We found ${matches.length} twins with this exact code:`
              : "Your twin has not entered yet. Your details are saved — whenever your twin enters this code, you will be matched automatically!"}
          </p>
        </div>

        {/* Identity cards */}
        <div className="relative mt-6">
          {isMatched ? (
            <div className="space-y-3">
              <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
                <StudentBadge
                  student={entry}
                  label="You"
                  accentClass="border-[#9ad4ff]/35"
                />
                <div className="mx-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#cfc4ff]/40 bg-[#0d101c] text-[#cfc4ff] shadow-[0_0_24px_rgba(207,196,255,0.28)]">
                  <Link2 className="h-4 w-4" />
                </div>
                <StudentBadge
                  student={matches[0]}
                  label={matches.length > 1 ? "Twin #1" : "Your Twin"}
                  accentClass="border-[#a6f2d8]/35"
                />
              </div>

              {matches.length > 1 && (
                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  {matches.slice(1).map((m, idx) => (
                    <StudentBadge
                      key={m.id}
                      student={m}
                      label={`Twin #${idx + 2}`}
                      accentClass="border-[#cfc4ff]/28"
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[#cfc4ff]/35 bg-[#0b0e18]/70 p-5 text-center">
              <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-full border border-[#9ad4ff]/30 bg-[#9ad4ff]/10 text-[#9ad4ff]">
                <UserCheck className="h-5 w-5" />
              </div>
              <p className="font-display text-lg font-semibold text-white">
                {entry.fullName}
              </p>
              <p className="text-sm text-zinc-400">
                {entry.campus} Campus • {entry.batch}
              </p>
              <p className="mx-auto mt-2 max-w-sm text-xs text-zinc-400">
                Share the card below with your batch so your twin sees your code and enters it!
              </p>
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={refreshing}
                  className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                  />
                  {refreshing ? "Checking..." : "Check Again"}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Shareable PNG card */}
        <ShareCardGenerator entry={entry} matches={matches} />
      </div>
    </div>
  );
}
