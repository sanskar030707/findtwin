-- Newton School of Technology — Find Your Twin (Wrapped 2026)
-- Run this SQL in your Supabase project's SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.twin_entries (
  id uuid primary key default gen_random_uuid(),
  twin_code text not null,
  full_name text not null,
  campus text not null,
  batch text not null,
  contact_handle text,
  notify_email text,
  pin_hash text,
  edit_token_hash text not null,
  created_at timestamptz not null default now()
);

-- Safe migrations if you already created the table earlier
alter table public.twin_entries add column if not exists notify_email text;
alter table public.twin_entries add column if not exists pin_hash text;

-- Fast lookups by twin code and newest-first waiting board
create index if not exists idx_twin_entries_code
  on public.twin_entries (twin_code);

create index if not exists idx_twin_entries_created_at
  on public.twin_entries (created_at desc);

-- Prevent accidental duplicate submissions by the same student
create unique index if not exists idx_twin_entries_unique_student
  on public.twin_entries (twin_code, lower(full_name), campus, batch);

-- Enable Row Level Security and keep direct anon access locked down.
-- All reads/writes happen through Next.js API routes using SUPABASE_SERVICE_ROLE_KEY.
alter table public.twin_entries enable row level security;

revoke all on table public.twin_entries from anon, authenticated;
