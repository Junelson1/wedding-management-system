# Wedding Management System

A deployable wedding website with:

- **Public wedding landing page** — a modern luxury invitation design in a pastel theme (blush, lavender, cream, soft sage, fine gold hairlines; Cormorant Garamond display type, Great Vibes script accents, letter-spaced labels, scroll-reveal motion that respects `prefers-reduced-motion`) with:
  - Full-screen hero with monogram, floral ornament, stacked couple names, date, venue, the real couple photo cutout (`client/hero-bg.jpg`) as background figures over falling petals (admin hero photo overrides; dummy 2D illustration still fills gallery/story/venue placeholders) and a live **countdown**
  - **Love story** timeline, **photo gallery** (with lightbox; dummy couple illustration tiles until real photos are added), **rundown** / order of events
  - **Venue** with address and Maps link, **dress code**, **gift / angpao** info, **FAQ**
  - **RSVP reply card** (name, phone/email, attending yes/no, party size, meal preference, notes, optional wish), saved to PostgreSQL
  - **Wishes wall** — guests can leave a wish with their RSVP or separately
  - **English / Bahasa Indonesia** language switcher (EN | ID pill in the nav, remembered per guest; UI text translates, admin-entered content stays as entered, admin stays English)
  - Sections with no content yet (story, rundown, FAQ, gift info) stay hidden until filled in
- **Admin** at `/admin` (password login) — view/search/edit/delete RSVPs, create tables with capacity, seat guests on a visual round-table plan — each table is drawn as a circle with seats around it; tap a guest then a seat to move them, tap an occupied seat to swap, drag-and-drop also works, and a party fills as many seats as its size (capacity is enforced, counting party sizes) — see unassigned guests and per-table occupancy, export the guest list as CSV, manage gallery photos (image URLs + captions), rundown items, story entries and FAQs, moderate wishes (hide/show/delete), and edit landing settings (names, date, countdown, hero image, venue/address/Maps link, dress code, gift/angpao info, RSVP deadline, message).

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

## Updating an existing deployment (gallery / rundown / story / FAQ / wishes)

If your Neon database was created from the original `schema.sql` (before the
content sections existed), run **`server/db/migration-002.sql`** once in
Neon's SQL Editor. It only adds the new tables (`gallery_items`,
`rundown_items`, `story_entries`, `faq_items`, `wishes`) with
`CREATE TABLE IF NOT EXISTS`, so it is safe to re-run and does not touch
existing RSVPs, tables or settings. New settings (countdown, Maps link, dress
code, gift info, hero image) need no migration — they default to empty until
saved in Admin → Settings. Run the migration before or right after deploying
the new code; until it runs, the landing's content sections cannot load.
