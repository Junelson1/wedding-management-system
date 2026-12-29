-- Migration 003: personalized invites + check-in.
-- Run once in the Neon SQL Editor for existing databases. Safe to re-run
-- (IF NOT EXISTS everywhere); does not touch existing RSVPs/tables/settings.
-- New setting parkingInfo needs no migration (settings table, defaults empty).

CREATE TABLE IF NOT EXISTS invites (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  party_size INTEGER NOT NULL DEFAULT 1 CHECK (party_size BETWEEN 1 AND 20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE rsvps ADD COLUMN IF NOT EXISTS invite_id INTEGER REFERENCES invites(id) ON DELETE SET NULL;
ALTER TABLE rsvps ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;

-- One RSVP per invitation: invite links are single-use.
CREATE UNIQUE INDEX IF NOT EXISTS rsvps_invite_id_unique
  ON rsvps (invite_id)
  WHERE invite_id IS NOT NULL;
