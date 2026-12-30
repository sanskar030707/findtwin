# NST Twin Finder — Wrapped 2026

A simple, dark-mode web app for **Newton School of Technology** students to enter their Wrapped Twin Code, discover who shares the exact same code (name, campus, and batch), and share their match card.

## How It Works

1. Enter your **Twin Code** (e.g. `FLAME-901`), **Name**, **Campus**, and **Batch**.
2. Click **Find My Twin**:
   - **If your twin already entered it:** instantly reveals their **Name, Campus, and Batch** with confetti + a downloadable `1080×1350` PNG **We Found Our Twin** card.
   - **If your twin has not entered yet:** shows *"Your twin has not entered yet."*, saves your entry safely on the server, adds your code anonymously to the **Waiting Codes** board (no name shown), and matches you automatically as soon as your twin enters the same code later!
3. Click **Check Again** under **Your Saved Code** anytime to check for your match.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000` (do **not** open with Live Server — Next.js needs `npm run dev`). The database starts completely empty.

## Connect Supabase (Live Campus Launch)

1. Create a free project at [supabase.com](https://supabase.com).
2. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase **SQL Editor**.
3. Copy `.env.example` to `.env.local` and set:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
4. Restart `npm run dev` (or add the same variables in **Vercel → Environment Variables** and deploy).
