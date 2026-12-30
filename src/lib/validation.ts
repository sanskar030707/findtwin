import { z } from "zod";

export const CAMPUSES = ["Rishihood", "ADYPU", "S-VYASA", "Other"] as const;
export const BATCHES = ["2024–2028", "2025–2029", "2026–2030", "Other"] as const;

export type Campus = (typeof CAMPUSES)[number];
export type Batch = (typeof BATCHES)[number];

export function normalizeTwinCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export const twinCodeSchema = z
  .string()
  .trim()
  .transform(normalizeTwinCode)
  .refine((val) => val.length >= 4 && val.length <= 24, {
    message: "Enter a valid twin code (4–24 characters, e.g. FLAME-901).",
  })
  .refine((val) => /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(val), {
    message: "Use only letters, numbers, and hyphens (e.g. FLAME-901).",
  });

export const pinSchema = z
  .string()
  .trim()
  .min(4, "PIN must be at least 4 characters.")
  .max(12, "PIN must be 12 characters or fewer.")
  .regex(/^[A-Za-z0-9]+$/, "PIN can only contain letters and numbers.");

export const createEntrySchema = z.object({
  twinCode: twinCodeSchema,
  fullName: z
    .string()
    .trim()
    .min(2, "Please enter your full name (at least 2 characters).")
    .max(60, "Name must be 60 characters or fewer.")
    .transform((s) => s.replace(/\s+/g, " ")),
  campus: z.enum(CAMPUSES, {
    errorMap: () => ({ message: "Please select your campus." }),
  }),
  batch: z.enum(BATCHES, {
    errorMap: () => ({ message: "Please select your batch." }),
  }),
  contactHandle: z
    .string()
    .trim()
    .max(80, "Contact handle must be 80 characters or fewer.")
    .optional()
    .transform((val) => {
      if (!val) return null;
      return val.replace(/\s+/g, " ").trim() || null;
    }),
  notifyEmail: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val.toLowerCase() : null))
    .refine((val) => val === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: "Please enter a valid email address for alerts (or leave it blank).",
    }),
  checkPin: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null))
    .refine(
      (val) => val === null || (val.length >= 4 && val.length <= 12 && /^[A-Za-z0-9]+$/.test(val)),
      {
        message: "Secret PIN must be 4–12 letters or digits (or leave it blank).",
      }
    ),
  // Honeypot anti-bot field (must stay empty)
  website: z.string().optional().default(""),
});

export const checkStatusSchema = z.object({
  twinCode: twinCodeSchema,
  pin: pinSchema,
});

export interface PublicTwinEntry {
  id: string;
  twinCode: string;
  fullName: string;
  campus: Campus;
  batch: Batch;
  contactHandle: string | null;
  createdAt: string;
  hasEmailAlert?: boolean;
  hasPin?: boolean;
}

export interface WaitingCodeItem {
  twinCode: string;
  campus: Campus;
  batch: Batch;
  createdAt: string;
}

export interface LookupResult {
  code: string;
  count: number;
  status: "none" | "waiting" | "matched";
  campuses: string[];
  batches: string[];
}

export interface StatsResult {
  totalSubmissions: number;
  uniqueCodes: number;
  matchedCodes: number;
  waitingCodes: number;
  storageMode: "supabase" | "local";
}

export function formatContactLink(handle: string | null): {
  label: string;
  href: string | null;
  type: "instagram" | "email" | "url" | "phone" | "text";
} | null {
  if (!handle) return null;
  const trimmed = handle.trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    return { label: trimmed.replace(/^https?:\/\/(www\.)?/i, ""), href: trimmed, type: "url" };
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { label: trimmed, href: `mailto:${trimmed}`, type: "email" };
  }
  const igMatch = trimmed.match(/^@?([a-zA-Z0-9._]{2,30})$/);
  if (trimmed.startsWith("@") && igMatch) {
    return {
      label: `@${igMatch[1]}`,
      href: `https://instagram.com/${igMatch[1]}`,
      type: "instagram",
    };
  }
  const digits = trimmed.replace(/[\s()-]/g, "");
  if (/^\+?\d{10,13}$/.test(digits)) {
    const waDigits = digits.startsWith("+") ? digits.slice(1) : digits.length === 10 ? `91${digits}` : digits;
    return { label: trimmed, href: `https://wa.me/${waDigits}`, type: "phone" };
  }
  return { label: trimmed, href: null, type: "text" };
}
