import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { getSupabaseAdmin, isSupabaseConfigured } from "./supabase";
import { hashToken, timingSafeEqualHex } from "./security";
import type {
  Batch,
  Campus,
  LookupResult,
  PublicTwinEntry,
  StatsResult,
  WaitingCodeItem,
} from "./validation";

interface StoredTwinRow {
  id: string;
  twin_code: string;
  full_name: string;
  campus: Campus;
  batch: Batch;
  contact_handle: string | null;
  notify_email?: string | null;
  pin_hash?: string | null;
  edit_token_hash: string;
  created_at: string;
}

const LOCAL_DB_PATH = path.join(process.cwd(), ".data", "local-twins.json");

function toPublic(row: StoredTwinRow): PublicTwinEntry {
  return {
    id: row.id,
    twinCode: row.twin_code,
    fullName: row.full_name,
    campus: row.campus,
    batch: row.batch,
    contactHandle: row.contact_handle,
    createdAt: row.created_at,
    hasEmailAlert: Boolean(row.notify_email),
    hasPin: Boolean(row.pin_hash),
  };
}

async function readLocalRows(): Promise<StoredTwinRow[]> {
  try {
    const raw = await fs.readFile(LOCAL_DB_PATH, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as StoredTwinRow[];
  } catch {
    // Initialize empty local DB on first run
  }
  await writeLocalRows([]);
  return [];
}

async function writeLocalRows(rows: StoredTwinRow[]): Promise<void> {
  await fs.mkdir(path.dirname(LOCAL_DB_PATH), { recursive: true });
  await fs.writeFile(LOCAL_DB_PATH, JSON.stringify(rows, null, 2), "utf8");
}

export class DuplicateEntryError extends Error {
  constructor(
    message = "You have already submitted this exact Twin Code with these details."
  ) {
    super(message);
    this.name = "DuplicateEntryError";
  }
}

export async function getStats(): Promise<StatsResult> {
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { data, error } = await supabase
      .from("twin_entries")
      .select("twin_code");

    if (error) throw new Error(`Supabase stats error: ${error.message}`);

    const counts = new Map<string, number>();
    for (const row of data ?? []) {
      counts.set(row.twin_code, (counts.get(row.twin_code) ?? 0) + 1);
    }

    let matchedCodes = 0;
    let waitingCodes = 0;
    for (const count of counts.values()) {
      if (count >= 2) matchedCodes++;
      else waitingCodes++;
    }

    return {
      totalSubmissions: (data ?? []).length,
      uniqueCodes: counts.size,
      matchedCodes,
      waitingCodes,
      storageMode: "supabase",
    };
  }

  const rows = await readLocalRows();
  const counts = new Map<string, number>();
  for (const row of rows) {
    counts.set(row.twin_code, (counts.get(row.twin_code) ?? 0) + 1);
  }
  let matchedCodes = 0;
  let waitingCodes = 0;
  for (const count of counts.values()) {
    if (count >= 2) matchedCodes++;
    else waitingCodes++;
  }

  return {
    totalSubmissions: rows.length,
    uniqueCodes: counts.size,
    matchedCodes,
    waitingCodes,
    storageMode: "local",
  };
}

export async function getWaitingCodes(limit = 60): Promise<WaitingCodeItem[]> {
  const supabase = getSupabaseAdmin();
  let rows: Array<{
    twin_code: string;
    campus: Campus;
    batch: Batch;
    created_at: string;
  }> = [];

  if (supabase) {
    const { data, error } = await supabase
      .from("twin_entries")
      .select("twin_code, campus, batch, created_at")
      .order("created_at", { ascending: false });

    if (error) throw new Error(`Supabase waiting board error: ${error.message}`);
    rows = (data ?? []) as typeof rows;
  } else {
    rows = (await readLocalRows())
      .map((r) => ({
        twin_code: r.twin_code,
        campus: r.campus,
        batch: r.batch,
        created_at: r.created_at,
      }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  const counts = new Map<string, number>();
  for (const r of rows) {
    counts.set(r.twin_code, (counts.get(r.twin_code) ?? 0) + 1);
  }

  return rows
    .filter((r) => counts.get(r.twin_code) === 1)
    .slice(0, limit)
    .map((r) => ({
      twinCode: r.twin_code,
      campus: r.campus,
      batch: r.batch,
      createdAt: r.created_at,
    }));
}

export async function lookupCode(code: string): Promise<LookupResult> {
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { data, error } = await supabase
      .from("twin_entries")
      .select("campus, batch")
      .eq("twin_code", code);

    if (error) throw new Error(`Supabase lookup error: ${error.message}`);
    const list = data ?? [];
    return {
      code,
      count: list.length,
      status:
        list.length === 0 ? "none" : list.length === 1 ? "waiting" : "matched",
      campuses: Array.from(new Set(list.map((r) => r.campus))),
      batches: Array.from(new Set(list.map((r) => r.batch))),
    };
  }

  const rows = await readLocalRows();
  const matching = rows.filter((r) => r.twin_code === code);
  return {
    code,
    count: matching.length,
    status:
      matching.length === 0
        ? "none"
        : matching.length === 1
        ? "waiting"
        : "matched",
    campuses: Array.from(new Set(matching.map((r) => r.campus))),
    batches: Array.from(new Set(matching.map((r) => r.batch))),
  };
}

export async function createEntry(input: {
  twinCode: string;
  fullName: string;
  campus: Campus;
  batch: Batch;
  contactHandle: string | null;
  notifyEmail: string | null;
  pinHash: string | null;
  editTokenHash: string;
}): Promise<{
  entry: PublicTwinEntry;
  matches: PublicTwinEntry[];
  totalForCode: number;
  storageMode: "supabase" | "local";
  waitingRecipients: Array<{ email: string; fullName: string }>;
}> {
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { data: inserted, error: insertError } = await supabase
      .from("twin_entries")
      .insert({
        twin_code: input.twinCode,
        full_name: input.fullName,
        campus: input.campus,
        batch: input.batch,
        contact_handle: input.contactHandle,
        notify_email: input.notifyEmail,
        pin_hash: input.pinHash,
        edit_token_hash: input.editTokenHash,
      })
      .select(
        "id, twin_code, full_name, campus, batch, contact_handle, notify_email, pin_hash, created_at"
      )
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        throw new DuplicateEntryError();
      }
      throw new Error(`Supabase insert error: ${insertError.message}`);
    }

    const { data: allForCode, error: fetchError } = await supabase
      .from("twin_entries")
      .select(
        "id, twin_code, full_name, campus, batch, contact_handle, notify_email, pin_hash, created_at"
      )
      .eq("twin_code", input.twinCode)
      .order("created_at", { ascending: true });

    if (fetchError) {
      throw new Error(`Supabase match lookup error: ${fetchError.message}`);
    }

    const rows = (allForCode ?? []) as Omit<StoredTwinRow, "edit_token_hash">[];
    const others = rows.filter((r) => r.id !== inserted.id);
    const waitingRecipients = others
      .filter((r) => Boolean(r.notify_email))
      .map((r) => ({ email: r.notify_email as string, fullName: r.full_name }));

    return {
      entry: toPublic({
        ...(inserted as Omit<StoredTwinRow, "edit_token_hash">),
        edit_token_hash: "",
      }),
      matches: others.map((r) => toPublic({ ...r, edit_token_hash: "" })),
      totalForCode: rows.length,
      storageMode: "supabase",
      waitingRecipients,
    };
  }

  const rows = await readLocalRows();
  const duplicate = rows.find(
    (r) =>
      r.twin_code === input.twinCode &&
      r.full_name.toLowerCase() === input.fullName.toLowerCase() &&
      r.campus === input.campus &&
      r.batch === input.batch
  );
  if (duplicate) {
    throw new DuplicateEntryError();
  }

  const newRow: StoredTwinRow = {
    id: crypto.randomUUID(),
    twin_code: input.twinCode,
    full_name: input.fullName,
    campus: input.campus,
    batch: input.batch,
    contact_handle: input.contactHandle,
    notify_email: input.notifyEmail,
    pin_hash: input.pinHash,
    edit_token_hash: input.editTokenHash,
    created_at: new Date().toISOString(),
  };

  rows.push(newRow);
  await writeLocalRows(rows);

  const sameCode = rows
    .filter((r) => r.twin_code === input.twinCode)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const others = sameCode.filter((r) => r.id !== newRow.id);
  const waitingRecipients = others
    .filter((r) => Boolean(r.notify_email))
    .map((r) => ({ email: r.notify_email as string, fullName: r.full_name }));

  return {
    entry: toPublic(newRow),
    matches: others.map(toPublic),
    totalForCode: sameCode.length,
    storageMode: "local",
    waitingRecipients,
  };
}

export async function checkStatusByPin(
  twinCode: string,
  pin: string
): Promise<{
  entry: PublicTwinEntry;
  matches: PublicTwinEntry[];
  totalForCode: number;
} | null> {
  const pinHash = hashToken(pin);
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { data, error } = await supabase
      .from("twin_entries")
      .select(
        "id, twin_code, full_name, campus, batch, contact_handle, notify_email, pin_hash, created_at"
      )
      .eq("twin_code", twinCode)
      .order("created_at", { ascending: true });

    if (error || !data || data.length === 0) return null;
    const rows = data as Omit<StoredTwinRow, "edit_token_hash">[];
    const ownRow = rows.find(
      (r) => r.pin_hash && timingSafeEqualHex(r.pin_hash, pinHash)
    );
    if (!ownRow) return null;

    return {
      entry: toPublic({ ...ownRow, edit_token_hash: "" }),
      matches: rows
        .filter((r) => r.id !== ownRow.id)
        .map((r) => toPublic({ ...r, edit_token_hash: "" })),
      totalForCode: rows.length,
    };
  }

  const rows = await readLocalRows();
  const sameCode = rows
    .filter((r) => r.twin_code === twinCode)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const ownRow = sameCode.find(
    (r) => r.pin_hash && timingSafeEqualHex(r.pin_hash, pinHash)
  );
  if (!ownRow) return null;

  return {
    entry: toPublic(ownRow),
    matches: sameCode.filter((r) => r.id !== ownRow.id).map(toPublic),
    totalForCode: sameCode.length,
  };
}

export async function getMatchesForOwnedEntry(
  entryId: string,
  editToken: string
): Promise<{
  entry: PublicTwinEntry;
  matches: PublicTwinEntry[];
  totalForCode: number;
} | null> {
  const tokenHash = hashToken(editToken);
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { data: ownRow, error } = await supabase
      .from("twin_entries")
      .select(
        "id, twin_code, full_name, campus, batch, contact_handle, notify_email, pin_hash, edit_token_hash, created_at"
      )
      .eq("id", entryId)
      .maybeSingle();

    if (error || !ownRow) return null;
    if (!timingSafeEqualHex(ownRow.edit_token_hash, tokenHash)) return null;

    const { data: allForCode } = await supabase
      .from("twin_entries")
      .select(
        "id, twin_code, full_name, campus, batch, contact_handle, notify_email, pin_hash, created_at"
      )
      .eq("twin_code", ownRow.twin_code)
      .order("created_at", { ascending: true });

    const list = (allForCode ?? []) as Omit<StoredTwinRow, "edit_token_hash">[];
    return {
      entry: toPublic(ownRow as StoredTwinRow),
      matches: list
        .filter((r) => r.id !== ownRow.id)
        .map((r) => toPublic({ ...r, edit_token_hash: "" })),
      totalForCode: list.length,
    };
  }

  const rows = await readLocalRows();
  const ownRow = rows.find((r) => r.id === entryId);
  if (!ownRow) return null;
  if (!timingSafeEqualHex(ownRow.edit_token_hash, tokenHash)) return null;

  const sameCode = rows
    .filter((r) => r.twin_code === ownRow.twin_code)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  return {
    entry: toPublic(ownRow),
    matches: sameCode.filter((r) => r.id !== ownRow.id).map(toPublic),
    totalForCode: sameCode.length,
  };
}

export async function deleteOwnedEntry(
  entryId: string,
  editToken: string
): Promise<"deleted" | "not_found" | "unauthorized"> {
  const tokenHash = hashToken(editToken);
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { data: ownRow, error } = await supabase
      .from("twin_entries")
      .select("id, edit_token_hash")
      .eq("id", entryId)
      .maybeSingle();

    if (error || !ownRow) return "not_found";
    if (!timingSafeEqualHex(ownRow.edit_token_hash, tokenHash))
      return "unauthorized";

    await supabase.from("twin_entries").delete().eq("id", entryId);
    return "deleted";
  }

  const rows = await readLocalRows();
  const idx = rows.findIndex((r) => r.id === entryId);
  if (idx === -1) return "not_found";
  if (!timingSafeEqualHex(rows[idx].edit_token_hash, tokenHash))
    return "unauthorized";

  rows.splice(idx, 1);
  await writeLocalRows(rows);
  return "deleted";
}

export function getStorageMode(): "supabase" | "local" {
  return isSupabaseConfigured() ? "supabase" : "local";
}
