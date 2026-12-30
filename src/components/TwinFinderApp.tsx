"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import {
  BATCHES,
  CAMPUSES,
  normalizeTwinCode,
  type Batch,
  type Campus,
  type LookupResult,
  type PublicTwinEntry,
  type StatsResult,
  type WaitingCodeItem,
} from "@/lib/validation";
import TwinMatchModal from "./TwinMatchModal";

interface SavedSubmission {
  entry: PublicTwinEntry;
  editToken: string;
  lastMatchCount: number;
}

const STORAGE_KEY = "nst-twin-finder-submissions-v1";

function loadSavedSubmissions(): SavedSubmission[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSubmissions(list: SavedSubmission[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Storage full or disabled
  }
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  );
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export default function TwinFinderApp({
  initialStats,
  initialWaiting,
}: {
  initialStats: StatsResult;
  initialWaiting: WaitingCodeItem[];
}) {
  const codeInputRef = useRef<HTMLInputElement | null>(null);

  const [stats, setStats] = useState<StatsResult>(initialStats);
  const [waitingList, setWaitingList] =
    useState<WaitingCodeItem[]>(initialWaiting);
  const [waitingSearch, setWaitingSearch] = useState("");
  const [waitingCampusFilter, setWaitingCampusFilter] = useState<
    "All" | Campus
  >("All");

  // Single simple form state
  const [twinCode, setTwinCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [campus, setCampus] = useState<Campus>("Rishihood");
  const [batch, setBatch] = useState<Batch>("2025–2029");
  const [website, setWebsite] = useState(""); // honeypot

  const [lookup, setLookup] = useState<LookupResult | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [saved, setSaved] = useState<SavedSubmission[]>([]);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [activeEntry, setActiveEntry] = useState<PublicTwinEntry | null>(null);
  const [activeMatches, setActiveMatches] = useState<PublicTwinEntry[]>([]);
  const [activeEditToken, setActiveEditToken] = useState<string | null>(null);
  const [modalRefreshing, setModalRefreshing] = useState(false);

  useEffect(() => {
    setSaved(loadSavedSubmissions());
  }, []);

  const refreshLiveData = useCallback(async () => {
    try {
      const [statsRes, waitingRes] = await Promise.all([
        fetch("/api/stats", { cache: "no-store" }),
        fetch("/api/waiting", { cache: "no-store" }),
      ]);
      if (statsRes.ok) {
        setStats((await statsRes.json()) as StatsResult);
      }
      if (waitingRes.ok) {
        const wData = (await waitingRes.json()) as { items: WaitingCodeItem[] };
        setWaitingList(wData.items ?? []);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  // Debounced privacy-safe peek while typing a twin code
  useEffect(() => {
    const normalized = normalizeTwinCode(twinCode);
    if (normalized.length < 4) {
      setLookup(null);
      setLookupLoading(false);
      return;
    }

    const controller = new AbortController();
    setLookupLoading(true);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/lookup?code=${encodeURIComponent(normalized)}`,
          { signal: controller.signal, cache: "no-store" }
        );
        if (res.ok) {
          setLookup((await res.json()) as LookupResult);
        } else {
          setLookup(null);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setLookup(null);
        }
      } finally {
        setLookupLoading(false);
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [twinCode]);

  const filteredWaiting = useMemo(() => {
    const q = normalizeTwinCode(waitingSearch);
    return waitingList.filter((item) => {
      if (waitingCampusFilter !== "All" && item.campus !== waitingCampusFilter) {
        return false;
      }
      if (q && !item.twinCode.includes(q)) {
        return false;
      }
      return true;
    });
  }, [waitingList, waitingSearch, waitingCampusFilter]);

  const handlePrefillCode = (
    code: string,
    preferredCampus?: Campus,
    preferredBatch?: Batch
  ) => {
    setError(null);
    setTwinCode(code);
    if (preferredCampus) setCampus(preferredCampus);
    if (preferredBatch) setBatch(preferredBatch);
    window.scrollTo({ top: 140, behavior: "smooth" });
    setTimeout(() => codeInputRef.current?.focus(), 250);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          twinCode,
          fullName,
          campus,
          batch,
          website,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error ?? "Could not save your code. Please check your details."
        );
        return;
      }

      const newSubmission: SavedSubmission = {
        entry: data.entry,
        editToken: data.editToken,
        lastMatchCount: (data.matches ?? []).length,
      };

      const updated = [
        newSubmission,
        ...saved.filter((s) => s.entry.id !== data.entry.id),
      ];
      setSaved(updated);
      saveSubmissions(updated);

      setActiveEntry(data.entry);
      setActiveMatches(data.matches ?? []);
      setActiveEditToken(data.editToken);
      setModalOpen(true);

      setTwinCode("");
      setLookup(null);
      await refreshLiveData();
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const checkMatchesForSaved = async (
    item: SavedSubmission,
    isFromModal = false
  ) => {
    if (isFromModal) setModalRefreshing(true);
    else setCheckingId(item.entry.id);

    try {
      const res = await fetch("/api/matches", {
        headers: {
          "x-entry-id": item.entry.id,
          "x-edit-token": item.editToken,
        },
        cache: "no-store",
      });

      if (res.status === 404) {
        const filtered = saved.filter((s) => s.entry.id !== item.entry.id);
        setSaved(filtered);
        saveSubmissions(filtered);
        setError("That entry was no longer found on the server.");
        if (isFromModal) setModalOpen(false);
        return;
      }

      if (!res.ok) return;

      const data = (await res.json()) as {
        entry: PublicTwinEntry;
        matches: PublicTwinEntry[];
      };

      const updatedList = saved.map((s) =>
        s.entry.id === item.entry.id
          ? { ...s, entry: data.entry, lastMatchCount: data.matches.length }
          : s
      );
      setSaved(updatedList);
      saveSubmissions(updatedList);

      setActiveEntry(data.entry);
      setActiveMatches(data.matches);
      setActiveEditToken(item.editToken);
      setModalOpen(true);
      await refreshLiveData();
    } finally {
      if (isFromModal) setModalRefreshing(false);
      else setCheckingId(null);
    }
  };

  const handleRemoveSaved = async (item: SavedSubmission) => {
    setRemovingId(item.entry.id);
    try {
      const res = await fetch(
        `/api/entries/${encodeURIComponent(item.entry.id)}`,
        {
          method: "DELETE",
          headers: {
            "x-edit-token": item.editToken,
          },
        }
      );
      if (res.ok || res.status === 404) {
        const filtered = saved.filter((s) => s.entry.id !== item.entry.id);
        setSaved(filtered);
        saveSubmissions(filtered);
        await refreshLiveData();
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Could not remove your entry.");
      }
    } finally {
      setRemovingId(null);
    }
  };

  const currentModalItem =
    activeEntry && activeEditToken
      ? saved.find((s) => s.entry.id === activeEntry.id) ?? {
          entry: activeEntry,
          editToken: activeEditToken,
          lastMatchCount: activeMatches.length,
        }
      : null;

  return (
    <div className="relative min-h-screen bg-[#05060a]">
      {/* Subtle atmospheric background */}
      <div className="subtle-grid pointer-events-none fixed inset-0 z-0" />
      <div
        className="animate-pulse-glow pointer-events-none fixed -top-36 left-1/2 z-0 h-[380px] w-[720px] -translate-x-1/2 rounded-full blur-[130px]"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(154,212,255,0.16) 0%, rgba(207,196,255,0.10) 45%, rgba(166,242,216,0.08) 75%, transparent 100%)",
        }}
      />

      {/* Minimal Header */}
      <header className="relative z-20 border-b border-white/[0.06] bg-[#05060a]/70 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <a href="#" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/[0.05] font-mono text-[11px] font-bold text-[#9ad4ff]">
              &gt;_
            </span>
            <span className="font-display text-sm font-semibold tracking-tight text-white">
              NST <span className="font-medium text-zinc-400">Twin Finder</span>
            </span>
          </a>

          <div className="flex items-center gap-3">
            <a
              href="#waiting-board"
              className="hidden text-xs font-medium text-zinc-400 transition hover:text-white sm:inline"
            >
              Waiting Codes
            </a>
            <a
              href="#how-it-works"
              className="hidden text-xs font-medium text-zinc-400 transition hover:text-white sm:inline"
            >
              How it works
            </a>
            <span
              title={
                stats.storageMode === "supabase"
                  ? "Connected to Supabase PostgreSQL"
                  : "Using local preview storage — add Supabase keys in .env.local to go live"
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[10px] font-medium text-zinc-300 sm:text-[11px]"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  stats.storageMode === "supabase"
                    ? "bg-[#a6f2d8] shadow-[0_0_8px_#a6f2d8]"
                    : "bg-[#cfc4ff] shadow-[0_0_8px_#cfc4ff]"
                }`}
              />
              {stats.storageMode === "supabase" ? "Live" : "Local Preview"}
            </span>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-4xl px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
        {/* Hero */}
        <section className="flex flex-col items-center text-center">
          <div className="relative w-full max-w-[300px] sm:max-w-[360px]">
            <img
              src="/images/twin-bots.jpg"
              alt="Twin pixel robots linked together"
              width={940}
              height={560}
              draggable={false}
              className="hero-bots-blend mx-auto block h-auto w-full select-none object-contain contrast-[1.08]"
            />
          </div>

          <p className="mt-1 font-mono text-[10px] font-medium uppercase tracking-[0.28em] text-zinc-400 sm:text-[11px]">
            Newton School of Technology • Wrapped 2026
          </p>

          <h1 className="twin-gradient-text mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl">
            Find Your Twin
          </h1>

          <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-400 sm:text-sm">
            Enter your Wrapped code below. If your twin has already entered it,
            we’ll show their name and batch right away!
          </p>
        </section>

        {/* Single Clean Form Card */}
        <section className="mx-auto mt-6 max-w-xl sm:mt-7">
          <div className="glass-panel relative overflow-hidden rounded-3xl p-5 sm:p-7">
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {/* Twin Code */}
              <div>
                <label
                  htmlFor="twin-code"
                  className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-300"
                >
                  Your Twin Code
                </label>

                <div className="relative">
                  <input
                    ref={codeInputRef}
                    id="twin-code"
                    type="text"
                    value={twinCode}
                    onChange={(e) => {
                      setError(null);
                      const cleaned = e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9-\s]/g, "")
                        .slice(0, 24);
                      setTwinCode(cleaned);
                    }}
                    placeholder="FLAME-901"
                    autoComplete="off"
                    spellCheck={false}
                    required
                    className="w-full rounded-2xl border border-white/12 bg-[#06080f] px-4 py-3.5 text-center font-display text-2xl font-bold uppercase tracking-[0.14em] text-white placeholder:text-zinc-700 focus:border-[#9ad4ff]/60 focus:outline-none focus:ring-2 focus:ring-[#9ad4ff]/20 sm:text-3xl"
                  />
                  {lookupLoading && (
                    <Loader2 className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-zinc-500" />
                  )}
                </div>

                {/* Live Privacy-Safe Status Hint */}
                {lookup && !lookupLoading && (
                  <div
                    className={`mt-2 flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs ${
                      lookup.status === "waiting"
                        ? "border-[#a6f2d8]/35 bg-[#a6f2d8]/[0.08] text-[#c7f9e8]"
                        : lookup.status === "matched"
                        ? "border-[#cfc4ff]/35 bg-[#cfc4ff]/[0.08] text-[#e4ddff]"
                        : "border-white/10 bg-white/[0.03] text-zinc-400"
                    }`}
                  >
                    {lookup.status === "none" ? (
                      <>
                        <Clock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                        <span>
                          Your twin hasn’t entered{" "}
                          <strong className="font-mono text-zinc-200">
                            {lookup.code}
                          </strong>{" "}
                          yet. Submit your details and we’ll save your spot!
                        </span>
                      </>
                    ) : lookup.status === "waiting" ? (
                      <>
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#a6f2d8]" />
                        <span>
                          <strong>Good news! Your twin is already here.</strong>{" "}
                          Submit below to see their name and batch.
                        </span>
                      </>
                    ) : (
                      <>
                        <Users className="h-3.5 w-3.5 shrink-0 text-[#cfc4ff]" />
                        <span>
                          {lookup.count} students already entered{" "}
                          <span className="font-mono">{lookup.code}</span>.
                          Submit below to match with them!
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Full Name */}
              <div>
                <label
                  htmlFor="full-name"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Your Name <span className="text-[#9ad4ff]">*</span>
                </label>
                <input
                  id="full-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setError(null);
                    setFullName(e.target.value);
                  }}
                  placeholder="e.g. Riya Sharma"
                  maxLength={60}
                  required
                  className="w-full rounded-xl border border-white/12 bg-[#06080f] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#9ad4ff]/60 focus:outline-none focus:ring-2 focus:ring-[#9ad4ff]/20"
                />
              </div>

              {/* Campus + Batch */}
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Campus <span className="text-[#9ad4ff]">*</span>
                  </span>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#06080f] p-1">
                    {CAMPUSES.map((c) => {
                      const active = campus === c;
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setCampus(c)}
                          className={`cursor-pointer rounded-lg px-2 py-2 text-xs font-medium transition ${
                            active
                              ? "bg-[#9ad4ff]/15 text-white ring-1 ring-[#9ad4ff]/45"
                              : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                          }`}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-zinc-300">
                    Batch <span className="text-[#9ad4ff]">*</span>
                  </span>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#06080f] p-1">
                    {BATCHES.map((b) => {
                      const active = batch === b;
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setBatch(b)}
                          className={`cursor-pointer rounded-lg px-2 py-2 font-mono text-[11px] font-medium transition ${
                            active
                              ? "bg-[#a6f2d8]/15 text-white ring-1 ring-[#a6f2d8]/45"
                              : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                          }`}
                        >
                          {b}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Honeypot */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="website">Website</label>
                <input
                  id="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="twin-gradient-bg group relative flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 py-3.5 font-display text-sm font-bold text-[#05060a] shadow-[0_12px_36px_-10px_rgba(154,212,255,0.45)] transition hover:opacity-95 active:scale-[0.99] disabled:opacity-60 sm:text-base"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Finding Your Twin...
                  </>
                ) : (
                  <>
                    <span>Find My Twin</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>

              <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-zinc-500">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                If your twin hasn’t entered yet, your details are saved safely
                for auto-matching.
              </p>
            </form>
          </div>
        </section>

        {/* Live Stats Strip */}
        <section className="mx-auto mt-5 grid max-w-xl grid-cols-3 gap-2.5 sm:gap-3">
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-3 py-3 text-center">
            <p className="font-display text-xl font-bold text-white sm:text-2xl">
              {stats.totalSubmissions}
            </p>
            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
              Entered
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-3 py-3 text-center">
            <p className="twin-gradient-text font-display text-xl font-bold sm:text-2xl">
              {stats.matchedCodes}
            </p>
            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
              Matched
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] px-3 py-3 text-center">
            <p className="font-display text-xl font-bold text-[#cfc4ff] sm:text-2xl">
              {stats.waitingCodes}
            </p>
            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
              Waiting
            </p>
          </div>
        </section>

        {/* Saved Submissions */}
        {saved.length > 0 && (
          <section className="mx-auto mt-8 max-w-xl">
            <h2 className="mb-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
              Your Saved Code
            </h2>
            <div className="space-y-2">
              {saved.map((item) => (
                <div
                  key={item.entry.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0b0e18]/85 px-4 py-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-bold tracking-wide text-white">
                        {item.entry.twinCode}
                      </span>
                      {item.lastMatchCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#a6f2d8]/35 bg-[#a6f2d8]/12 px-2 py-0.5 text-[10px] font-medium text-[#a6f2d8]">
                          <CheckCircle2 className="h-3 w-3" />
                          Matched
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#cfc4ff]/25 bg-[#cfc4ff]/10 px-2 py-0.5 text-[10px] font-medium text-[#cfc4ff]">
                          <Clock className="h-3 w-3" />
                          Waiting for twin
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {item.entry.fullName} • {item.entry.campus} (
                      {item.entry.batch})
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => checkMatchesForSaved(item, false)}
                      disabled={checkingId === item.entry.id}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/10 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${
                          checkingId === item.entry.id ? "animate-spin" : ""
                        }`}
                      />
                      {item.lastMatchCount > 0 ? "View Twin" : "Check Again"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveSaved(item)}
                      disabled={removingId === item.entry.id}
                      aria-label={`Remove ${item.entry.twinCode}`}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-zinc-400 transition hover:border-rose-400/35 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Anonymous Waiting Codes Board */}
        <section
          id="waiting-board"
          className="mx-auto mt-12 max-w-3xl border-t border-white/[0.07] pt-10"
        >
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.26em] text-[#cfc4ff]">
                Live Board
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">
                Codes Waiting for Their Twin
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                See your code here? Tap it to match right away. Names stay hidden until both enter it.
              </p>
            </div>

            {waitingList.length > 0 && (
              <div className="relative w-full sm:w-52">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={waitingSearch}
                  onChange={(e) => setWaitingSearch(e.target.value)}
                  placeholder="Search code..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b0e18] py-2 pl-8 pr-3 font-mono text-xs uppercase text-white placeholder:normal-case placeholder:text-zinc-600 focus:border-[#9ad4ff]/50 focus:outline-none"
                />
              </div>
            )}
          </div>

          {waitingList.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {(["All", ...CAMPUSES] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setWaitingCampusFilter(c)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                    waitingCampusFilter === c
                      ? "border-[#9ad4ff]/50 bg-[#9ad4ff]/15 text-white"
                      : "border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}

          {filteredWaiting.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-white/10 bg-white/[0.015] p-6 text-center text-xs text-zinc-500">
              {waitingList.length === 0
                ? "No unmatched codes waiting right now. Enter yours above to be the first!"
                : "No waiting codes match that filter."}
            </div>
          ) : (
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredWaiting.map((item) => (
                <button
                  key={item.twinCode}
                  type="button"
                  onClick={() =>
                    handlePrefillCode(item.twinCode, item.campus, item.batch)
                  }
                  className="group flex cursor-pointer items-center justify-between rounded-2xl border border-white/[0.08] bg-[#0a0d16]/85 px-4 py-3.5 text-left transition hover:border-[#9ad4ff]/45 hover:bg-[#0f1322]"
                >
                  <div>
                    <p className="twin-gradient-text font-display text-lg font-bold tracking-wide">
                      {item.twinCode}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      {item.campus} • {item.batch}
                    </p>
                    <p className="mt-1 font-mono text-[10px] text-zinc-500">
                      Waiting {formatRelativeTime(item.createdAt)}
                    </p>
                  </div>
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-zinc-400 transition group-hover:border-[#9ad4ff]/40 group-hover:bg-[#9ad4ff]/15 group-hover:text-white">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* How it works */}
        <section
          id="how-it-works"
          className="mx-auto mt-14 max-w-3xl border-t border-white/[0.07] pt-10"
        >
          <p className="text-center font-mono text-[11px] uppercase tracking-[0.26em] text-zinc-500">
            How It Works
          </p>
          <div className="mt-5 grid gap-3.5 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 sm:p-5">
              <div className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-lg border border-[#9ad4ff]/30 bg-[#9ad4ff]/10 font-mono text-xs font-bold text-[#9ad4ff]">
                01
              </div>
              <h3 className="font-display text-sm font-semibold text-white sm:text-base">
                Enter your code
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                Type your code, name, campus, and batch — takes less than 10 seconds.
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 sm:p-5">
              <div className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-lg border border-[#cfc4ff]/30 bg-[#cfc4ff]/10 text-[#cfc4ff]">
                <Link2 className="h-4 w-4" />
              </div>
              <h3 className="font-display text-sm font-semibold text-white sm:text-base">
                Instant match or save
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                If your twin entered it, we reveal their name and batch. If not,
                we save yours and match you when they arrive.
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 sm:p-5">
              <div className="mb-2.5 flex h-8 w-8 items-center justify-center rounded-lg border border-[#a6f2d8]/30 bg-[#a6f2d8]/10 text-[#a6f2d8]">
                <Sparkles className="h-4 w-4" />
              </div>
              <h3 className="font-display text-sm font-semibold text-white sm:text-base">
                Share your card
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                Download your match card (or waiting card) to post on Instagram
                Stories or batch WhatsApp groups.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/[0.06] py-6 text-center">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-2 px-4 text-xs text-zinc-500 sm:flex-row sm:px-6">
          <p className="font-mono">
            &gt;_ Made for Newton School of Technology students
          </p>
          {stats.storageMode === "local" ? (
            <p className="inline-flex items-center gap-1.5 text-zinc-500">
              <Database className="h-3.5 w-3.5 text-[#cfc4ff]" />
              Preview mode — add Supabase keys in{" "}
              <code className="text-zinc-300">.env.local</code> to go live
            </p>
          ) : (
            <p>Powered by Next.js + Supabase</p>
          )}
        </div>
      </footer>

      <TwinMatchModal
        open={modalOpen}
        entry={activeEntry}
        matches={activeMatches}
        onClose={() => setModalOpen(false)}
        refreshing={modalRefreshing}
        onRefresh={
          currentModalItem
            ? () => checkMatchesForSaved(currentModalItem, true)
            : undefined
        }
      />
    </div>
  );
}
