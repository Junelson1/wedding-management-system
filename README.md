# Wedding Management System

A deployable wedding website with:

- **Public RSVP landing page** — couple names, date, venue and message (editable in admin), guest RSVP form (name, phone/email, attending yes/no, party size, meal preference, notes), saved to PostgreSQL.
- **Admin** at `/admin` (password login) — view/search/edit/delete RSVPs, create tables with capacity, assign guests to tables and seat numbers (capacity is enforced, counting party sizes), see unassigned guests and per-table occupancy, export the guest list as CSV, edit landing-page settings.

Stack: Vue 3 + TypeScript + Vite client, Node.js/Express + TypeScript server, PostgreSQL. Single-service deploy: Express serves the built client and `/api` from one origin (same setup as the e-commerce store).

## Local development

Prerequisites: Node 20+ and a PostgreSQL database.

```bash
# 1. Create the database tables
psql "$DATABASE_URL" -f server/db/schema.sql
psql "$DATABASE_URL" -f server/db/seed.sql   # optional starter tables/settings

# 2. Configure env (see .env.example)
export DATABASE_URL=postgres://user:password@localhost:5432/wedding
export ADMIN_PASSWORD=choose-a-password
export JWT_SECRET=a-long-random-string

# 3. Install and run (two terminals)
npm install --prefix server && npm install --prefix client
npm run dev:server   # API on http://localhost:3000
npm run dev:client   # Vite on http://localhost:5173 (proxies /api)
```

Tests (in-memory repo, no database needed): `npm test`
Typecheck: `npm run typecheck` · Production build: `npm run build`

## Deploy on Render + Neon (free tier, like the store)

1. **GitHub**: create a new empty repo (e.g. `wedding-management-system`) and push this project to it.
2. **Neon**: create a free project (Singapore region), copy the pooled connection string, then in Neon's SQL Editor run `server/db/schema.sql`, then `server/db/seed.sql`.
3. **Render**: New → Web Service → connect the GitHub repo.
   - Runtime: Node. Region: Singapore.
   - Build command:
     ```
     npm install --include=dev --prefix server && npm install --include=dev --prefix client && npm run build
     ```
   - Start command: `npm --prefix server start`
4. **Environment variables** in Render → Environment:
   - `DATABASE_URL` — Neon pooled connection string
   - `ADMIN_PASSWORD` — your admin login password
   - `JWT_SECRET` — a long random string
   - Optional: `COUPLE_NAMES`, `WEDDING_DATE`, `VENUE` (defaults until changed in Admin → Settings)
   - `PORT` is set by Render automatically.
5. Deploy, open the Render URL, log in at `/admin`, set your names/date/venue in Settings, create your tables, and share the landing page link with guests.

Notes: the free Render service sleeps after idle (~1 minute wake). RSVPs are stored in Neon, so they survive restarts and redeploys.
