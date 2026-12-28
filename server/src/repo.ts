import type pg from 'pg';
import { DEFAULT_SETTINGS, type Repo, type Rsvp, type RsvpInput, type Settings, type WeddingTable } from './types.js';

type Row = Record<string, unknown>;

function toRsvp(r: Row): Rsvp {
  return {
    id: Number(r.id),
    name: String(r.name),
    contact: String(r.contact),
    attending: Boolean(r.attending),
    partySize: Number(r.party_size),
    mealPreference: String(r.meal_preference),
    notes: String(r.notes ?? ''),
    tableId: r.table_id === null ? null : Number(r.table_id),
    seatNumber: r.seat_number === null ? null : Number(r.seat_number),
    createdAt: new Date(r.created_at as string).toISOString(),
  };
}

function toTable(r: Row): WeddingTable {
  return { id: Number(r.id), name: String(r.name), capacity: Number(r.capacity) };
}

export class PgRepo implements Repo {
  constructor(private pool: pg.Pool) {}

  async getSettings(): Promise<Settings> {
    const { rows } = await this.pool.query('SELECT key, value FROM settings');
    const s = { ...DEFAULT_SETTINGS };
    for (const row of rows as Row[]) {
      const key = String(row.key);
      if (key in s) (s as unknown as Record<string, string>)[key] = String(row.value);
    }
    return s;
  }

  async updateSettings(s: Settings): Promise<Settings> {
    for (const [key, value] of Object.entries(s)) {
      await this.pool.query(
        'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2',
        [key, value],
      );
    }
    return this.getSettings();
  }

  async createRsvp(input: RsvpInput): Promise<Rsvp> {
    const { rows } = await this.pool.query(
      `INSERT INTO rsvps (name, contact, attending, party_size, meal_preference, notes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [input.name, input.contact, input.attending, input.partySize, input.mealPreference, input.notes],
    );
    return toRsvp(rows[0]);
  }

  async listRsvps(search?: string): Promise<Rsvp[]> {
    const { rows } = search
      ? await this.pool.query(
          'SELECT * FROM rsvps WHERE name ILIKE $1 OR contact ILIKE $1 ORDER BY created_at DESC',
          [`%${search}%`],
        )
      : await this.pool.query('SELECT * FROM rsvps ORDER BY created_at DESC');
    return rows.map(toRsvp);
  }

  async getRsvp(id: number): Promise<Rsvp | null> {
    const { rows } = await this.pool.query('SELECT * FROM rsvps WHERE id = $1', [id]);
    return rows[0] ? toRsvp(rows[0]) : null;
  }

  async updateRsvp(id: number, input: Partial<RsvpInput>): Promise<Rsvp | null> {
    const current = await this.getRsvp(id);
    if (!current) return null;
    const next = { ...current, ...input };
    const { rows } = await this.pool.query(
      `UPDATE rsvps SET name=$2, contact=$3, attending=$4, party_size=$5,
         meal_preference=$6, notes=$7, updated_at=now()
       WHERE id=$1 RETURNING *`,
      [id, next.name, next.contact, next.attending, next.partySize, next.mealPreference, next.notes],
    );
    return toRsvp(rows[0]);
  }

  async deleteRsvp(id: number): Promise<boolean> {
    const { rowCount } = await this.pool.query('DELETE FROM rsvps WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }

  async listTables(): Promise<WeddingTable[]> {
    const { rows } = await this.pool.query('SELECT * FROM wedding_tables ORDER BY id');
    return rows.map(toTable);
  }

  async getTable(id: number): Promise<WeddingTable | null> {
    const { rows } = await this.pool.query('SELECT * FROM wedding_tables WHERE id = $1', [id]);
    return rows[0] ? toTable(rows[0]) : null;
  }

  async createTable(name: string, capacity: number): Promise<WeddingTable> {
    const { rows } = await this.pool.query(
      'INSERT INTO wedding_tables (name, capacity) VALUES ($1, $2) RETURNING *',
      [name, capacity],
    );
    return toTable(rows[0]);
  }

  async updateTable(id: number, name: string, capacity: number): Promise<WeddingTable | null> {
    const { rows } = await this.pool.query(
      'UPDATE wedding_tables SET name=$2, capacity=$3 WHERE id=$1 RETURNING *',
      [id, name, capacity],
    );
    return rows[0] ? toTable(rows[0]) : null;
  }

  async deleteTable(id: number): Promise<boolean> {
    // rsvps.table_id is ON DELETE SET NULL, so guests become unassigned.
    const { rowCount } = await this.pool.query('DELETE FROM wedding_tables WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }

  async assignGuest(rsvpId: number, tableId: number | null, seatNumber: number | null): Promise<Rsvp | null> {
    const { rows } = await this.pool.query(
      'UPDATE rsvps SET table_id=$2, seat_number=$3, updated_at=now() WHERE id=$1 RETURNING *',
      [rsvpId, tableId, tableId === null ? null : seatNumber],
    );
    return rows[0] ? toRsvp(rows[0]) : null;
  }
}
