-- Wedding management system schema (PostgreSQL / Neon)
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS wedding_tables (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rsvps (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  attending BOOLEAN NOT NULL DEFAULT TRUE,
  party_size INTEGER NOT NULL DEFAULT 1 CHECK (party_size BETWEEN 1 AND 20),
  meal_preference TEXT NOT NULL DEFAULT 'No preference',
  notes TEXT NOT NULL DEFAULT '',
  table_id INTEGER REFERENCES wedding_tables(id) ON DELETE SET NULL,
  seat_number INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS rsvps_table_seat_unique
  ON rsvps (table_id, seat_number)
  WHERE table_id IS NOT NULL AND seat_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS rsvps_name_idx ON rsvps (lower(name));
