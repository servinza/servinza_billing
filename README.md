# Servinza Billing

From MR (Material Requisition) all the way to Invoice/Quotation/Comparative/Contingent — all
documents are auto-generated from a single data entry, print-ready (one page,
with letterhead), and an Excel tracker is exported at the end.

**Stack:** Next.js 14 (App Router) + Neon Postgres (serverless) + Tailwind CSS + SheetJS (xlsx).
Runs on the free tier of both Vercel and Neon.

---

## 1. Setup (on your local machine)

```bash
# 1. Install dependencies
npm install

# 2. Create a Neon Postgres account (free): https://neon.tech
#    -> New Project -> copy the connection string

# 3. Copy .env.example to .env.local
cp .env.example .env.local
# Open .env.local and replace DATABASE_URL with your Neon connection string

# 4. Create the database tables (one-time)
npm run db:init

# 5. Run the local dev server
npm run dev
# Opens at http://localhost:3000
```

---

## 1a. Auth setup (login/signup)

This app can't be accessed without logging in — every page/API except `/login`, `/signup`,
`/forgot-password`, and `/reset-password` is protected (see `middleware.ts`).

```bash
# 1. Generate a random SESSION_SECRET and put it in .env.local
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 2. Create a free account at https://resend.com, generate an API key
#    (dashboard -> API Keys -> Create). Put it in RESEND_API_KEY in
#    .env.local. Optionally add a second Resend account/key as
#    RESEND_API_KEY_2 — used as an automatic backup if the first key fails.
#    (Resend is used for the "forgot password" reset-code emails.)

# 3. In .env.local, list only the emails allowed to create an account in
#    ALLOWED_SIGNUP_EMAILS (comma-separated) — no other email can sign up.
```

**How the flow works:**
1. `/signup` — name, email, password (min 8 chars) → only emails listed in
   `ALLOWED_SIGNUP_EMAILS` are allowed → the account is created and the user is
   logged in immediately (no email verification step).
2. `/login` — email + password are checked, and on success the user is logged in
   right away.
3. `/forgot-password` → `/reset-password` — if a user forgets their password, a
   6-digit code is emailed to them (via Resend) so they can set a new one.
4. The session lives in a secure, httpOnly, signed cookie, **valid for 10 days**
   — no need to log in again until then. The plain password is never stored in
   the cookie/session, only a hashed password lives in the DB.
5. The "Logout" button in the dashboard header clears the session cookie.

When deploying (Vercel), don't forget to add `SESSION_SECRET`,
`ALLOWED_SIGNUP_EMAILS`, `RESEND_API_KEY`, `RESEND_API_KEY_2`, `RESEND_FROM` as
Environment Variables in Project Settings — otherwise password-reset emails
won't send or login won't work.

## 1b. Security feature — duplicate number check (real-time)

- MR No, PR No, PO No must be at least **6 digits**.
- MR No, PR No, PO No, Invoice No, Quotation No — these all share one "pool":
  no two fields can have the same number (neither within this record nor
  against any other record).
- The two Comparative Statement quotes' (II and III) Quotation Nos also can't
  match each other.
- This check is real-time via **socket.io** — as soon as a number is saved in
  any tab, every open browser tab updates instantly (within milliseconds), and
  typing a duplicate/short number immediately shows a red error and disables
  the button. The server also re-runs the same check (final gate) so no
  duplicate can ever be inserted into the database, even if a client-side
  check is bypassed.

**Important:** to run this real-time feature, the app now runs through a
custom `server.js` (Node + socket.io) — both `npm run dev` and
`npm run start` use this custom server.
Make sure to run `npm install` again so `socket.io` and `socket.io-client`
get installed.

> ⚠️ **Vercel caveat:** Vercel serverless functions don't support persistent
> socket.io connections (no custom server support). With this feature, the app
> needs to be hosted somewhere that allows a long-running Node process
> (e.g. Railway, Render, a VPS, or Fly.io) instead of Vercel — `npm run
> build` then `npm run start`. Neon Postgres keeps working the same way,
> only the app hosting changes. If staying on Vercel is a must, the
> duplicate check will still work but via polling instead of socket.io
> (slightly less "real-time") — let us know and we can adjust it separately.

## 2. Deploy (Vercel — free)

1. Push this code to a GitHub repo (or deploy directly with the Vercel CLI: `npx vercel`)
2. Go to [vercel.com](https://vercel.com) → "Add New Project" → select your GitHub repo
3. Add `DATABASE_URL` in Environment Variables (the same Neon connection string)
4. Deploy — it'll be live in a few seconds with a free `.vercel.app` domain

## 3. How to use it

1. **Dashboard** (home page) — total MRs, paid/pending stats, list of all records
2. **"+ New MR Entry"** — enter MR No, MR Date, Ref No, Location
   - **Single Particular**: a single job/item
   - **Multiple Particulars**: more than one item — a separate top heading needs
     to be typed, each particular has its own description/unit/qty/rate
3. After saving, the **MR Detail page** opens, where you can:
   - Fill in PR No, PO No, PO Date, Satisfactory Date, Invoice No/Date,
     Quotation No manually as the physical file progresses
   - Enter rates for each particular
   - Enter 2 competitor quotations (vendor name + amount) for the Comparative
   - Keep the status updated (MR Received → Satisfactory Done → PO Received →
     Invoice Generated → Paid)
4. **Generate documents** — open Satisfactory / Invoice / Quotation /
   Comparative / Contingent from the right side panel; every page has a
   **"🖨️ Print / Save as PDF"** button that prints just that one page (with
   letterhead, without the browser's own header/footer)
5. **Excel Export** — "Export All" from the Dashboard or "Export This MR" from
   the MR page — instantly generates the tracker file to email to the client

## 4. What this version does (v1 — simple/short scope)

- One company's format at a time is active per record — a second company can
  be added anytime (just add a new entry in `lib/companies.ts`, the templates
  handle it automatically)
- Single/Multiple particular toggle — Satisfactory, Comparative, and
  Contingent top headings follow this logic as specified
- All documents try to fit on one A4 page (if there are many particulars,
  the font automatically shrinks — `.compact` / `.compact-more` classes)
- Amount-in-words (for Contingent) is calculated automatically

## 5. Next upgrade (whenever you want)

- Add a format for another company
- Auto invoice numbering (based on your specified logic)
- MR document (docx/PDF) direct upload with OCR to extract data
- Direct email-sending integration (currently Excel is downloaded and you
  attach it manually)

For any small or big change, just let us know — this system is built to be
upgrade-friendly (every document is its own component, the database schema is
simple).
