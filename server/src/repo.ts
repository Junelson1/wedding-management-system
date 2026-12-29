import type pg from 'pg';
import {
  DEFAULT_SETTINGS, type FaqInput, type FaqItem, type GalleryInput, type GalleryItem,
  type Invite, type InviteInput,
  type Repo, type Rsvp, type RsvpInput, type RundownInput, type RundownItem,
  type Settings, type StoryEntry, type StoryInput, type WeddingTable, type Wish,
} from './types.js';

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
    inviteId: r.invite_id === null || r.invite_id === undefined ? null : Number(r.invite_id),
    checkedInAt: r.checked_in_at ? new Date(r.checked_in_at as string).toISOString() : null,
    createdAt: new Date(r.created_at as string).toISOString(),
  };
}

function toInvite(r: Row): Invite {
  return {
    id: Number(r.id), name: String(r.name), contact: String(r.contact ?? ''),
    partySize: Number(r.party_size),
    createdAt: new Date(r.created_at as string).toISOString(),
    respondedAttending: r.rsvp_attending === null || r.rsvp_attending === undefined ? null : Boolean(r.rsvp_attending),
    rsvpId: r.rsvp_id === null || r.rsvp_id === undefined ? null : Number(r.rsvp_id),
  };
}

function toTable(r: Row): WeddingTable {
  return { id: Number(r.id), name: String(r.name), capacity: Number(r.capacity) };
}

function toGallery(r: Row): GalleryItem {
  return { id: Number(r.id), imageUrl: String(r.image_url), caption: String(r.caption ?? ''), sortOrder: Number(r.sort_order) };
}
function toRundown(r: Row): RundownItem {
  return { id: Number(r.id), timeLabel: String(r.time_label ?? ''), title: String(r.title), description: String(r.description ?? ''), sortOrder: Number(r.sort_order) };
}
function toStory(r: Row): StoryEntry {
  return { id: Number(r.id), dateLabel: String(r.date_label ?? ''), title: String(r.title), description: String(r.description ?? ''), imageUrl: String(r.image_url ?? ''), sortOrder: Number(r.sort_order) };
}
function toFaq(r: Row): FaqItem {
  return { id: Number(r.id), question: String(r.question), answer: String(r.answer ?? ''), sortOrder: Number(r.sort_order) };
}
function toWish(r: Row): Wish {
  return { id: Number(r.id), name: String(r.name), message: String(r.message), visible: Boolean(r.visible), createdAt: new Date(r.created_at as string).toISOString() };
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
      `INSERT INTO rsvps (name, contact, attending, party_size, meal_preference, notes, invite_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [input.name, input.contact, input.attending, input.partySize, input.mealPreference, input.notes, input.inviteId ?? null],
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

  async setCheckedIn(rsvpId: number, checkedIn: boolean): Promise<Rsvp | null> {
    const { rows } = await this.pool.query(
      'UPDATE rsvps SET checked_in_at = CASE WHEN $2 THEN now() ELSE NULL END, updated_at=now() WHERE id=$1 RETURNING *',
      [rsvpId, checkedIn],
    );
    return rows[0] ? toRsvp(rows[0]) : null;
  }

  async findRsvpByInvite(inviteId: number): Promise<Rsvp | null> {
    const { rows } = await this.pool.query(
      'SELECT * FROM rsvps WHERE invite_id = $1 ORDER BY created_at DESC LIMIT 1', [inviteId],
    );
    return rows[0] ? toRsvp(rows[0]) : null;
  }

  async listInvites(): Promise<Invite[]> {
    const { rows } = await this.pool.query(
      `SELECT i.*, r.id AS rsvp_id, r.attending AS rsvp_attending
       FROM invites i LEFT JOIN LATERAL (
         SELECT id, attending FROM rsvps WHERE invite_id = i.id ORDER BY created_at DESC LIMIT 1
       ) r ON TRUE ORDER BY i.name`,
    );
    return rows.map(toInvite);
  }

  async getInvite(id: number): Promise<Invite | null> {
    const { rows } = await this.pool.query(
      `SELECT i.*, r.id AS rsvp_id, r.attending AS rsvp_attending
       FROM invites i LEFT JOIN LATERAL (
         SELECT id, attending FROM rsvps WHERE invite_id = i.id ORDER BY created_at DESC LIMIT 1
       ) r ON TRUE WHERE i.id = $1`, [id],
    );
    return rows[0] ? toInvite(rows[0]) : null;
  }

  async createInvite(input: InviteInput): Promise<Invite> {
    try {
      const { rows } = await this.pool.query(
        'INSERT INTO invites (name, contact, party_size) VALUES ($1, $2, $3) RETURNING *',
        [input.name, input.contact, input.partySize],
      );
      return toInvite(rows[0]);
    } catch (err) {
      // The live Neon database was migrated with invites.id as TEXT PRIMARY KEY
      // and no default (instead of this repo's SERIAL), so the insert above
      // fails with 23502 (not-null violation on id) and the admin UI showed
      // "Something went wrong." for every invite. Fall back to supplying the
      // next numeric id explicitly so creation works on either schema.
      const pgErr = err as { code?: string; column?: string };
      if (pgErr.code !== '23502' || (pgErr.column && pgErr.column !== 'id')) throw err;
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const { rows } = await this.pool.query(
            `INSERT INTO invites (id, name, contact, party_size)
             VALUES (
               (SELECT (COALESCE(MAX(CASE WHEN id ~ '^[0-9]+$' THEN id::bigint ELSE 0 END), 0) + 1)::text
                  FROM invites),
               $1, $2, $3
             ) RETURNING *`,
            [input.name, input.contact, input.partySize],
          );
          return toInvite(rows[0]);
        } catch (retryErr) {
          // Concurrent creates can pick the same next id; retry on conflict.
          if ((retryErr as { code?: string }).code !== '23505' || attempt === 4) throw retryErr;
        }
      }
      throw err;
    }
  }

  async updateInvite(id: number, input: InviteInput): Promise<Invite | null> {
    const { rows } = await this.pool.query(
      'UPDATE invites SET name=$2, contact=$3, party_size=$4 WHERE id=$1 RETURNING *',
      [id, input.name, input.contact, input.partySize],
    );
    return rows[0] ? this.getInvite(id) : null;
  }

  async deleteInvite(id: number): Promise<boolean> {
    const { rowCount } = await this.pool.query('DELETE FROM invites WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }

  async importInvites(inputs: InviteInput[]): Promise<Invite[]> {
    const created: Invite[] = [];
    for (const input of inputs) created.push(await this.createInvite(input));
    return created;
  }

  async swapGuests(aId: number, bId: number): Promise<[Rsvp, Rsvp] | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        'SELECT * FROM rsvps WHERE id = ANY($1) FOR UPDATE', [[aId, bId]],
      );
      const a = rows.map(toRsvp).find((r) => r.id === aId);
      const b = rows.map(toRsvp).find((r) => r.id === bId);
      if (!a || !b) { await client.query('ROLLBACK'); return null; }
      // Clear a's seat first so the unique (table, seat) index never clashes mid-swap.
      await client.query(
        'UPDATE rsvps SET table_id=$2, seat_number=NULL, updated_at=now() WHERE id=$1',
        [a.id, b.tableId],
      );
      const rb = await client.query(
        'UPDATE rsvps SET table_id=$2, seat_number=$3, updated_at=now() WHERE id=$1 RETURNING *',
        [b.id, a.tableId, a.tableId === null ? null : a.seatNumber],
      );
      const ra = await client.query(
        'UPDATE rsvps SET seat_number=$2, updated_at=now() WHERE id=$1 RETURNING *',
        [a.id, b.tableId === null ? null : b.seatNumber],
      );
      await client.query('COMMIT');
      return [toRsvp(ra.rows[0]), toRsvp(rb.rows[0])];
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  // ---- Content sections ----
  async listGallery(): Promise<GalleryItem[]> {
    const { rows } = await this.pool.query('SELECT * FROM gallery_items ORDER BY sort_order, id');
    return rows.map(toGallery);
  }
  async createGallery(input: GalleryInput): Promise<GalleryItem> {
    const { rows } = await this.pool.query(
      'INSERT INTO gallery_items (image_url, caption, sort_order) VALUES ($1, $2, $3) RETURNING *',
      [input.imageUrl, input.caption, input.sortOrder],
    );
    return toGallery(rows[0]);
  }
  async updateGallery(id: number, input: GalleryInput): Promise<GalleryItem | null> {
    const { rows } = await this.pool.query(
      'UPDATE gallery_items SET image_url=$2, caption=$3, sort_order=$4 WHERE id=$1 RETURNING *',
      [id, input.imageUrl, input.caption, input.sortOrder],
    );
    return rows[0] ? toGallery(rows[0]) : null;
  }
  async deleteGallery(id: number): Promise<boolean> {
    const { rowCount } = await this.pool.query('DELETE FROM gallery_items WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }

  async listRundown(): Promise<RundownItem[]> {
    const { rows } = await this.pool.query('SELECT * FROM rundown_items ORDER BY sort_order, id');
    return rows.map(toRundown);
  }
  async createRundown(input: RundownInput): Promise<RundownItem> {
    const { rows } = await this.pool.query(
      'INSERT INTO rundown_items (time_label, title, description, sort_order) VALUES ($1, $2, $3, $4) RETURNING *',
      [input.timeLabel, input.title, input.description, input.sortOrder],
    );
    return toRundown(rows[0]);
  }
  async updateRundown(id: number, input: RundownInput): Promise<RundownItem | null> {
    const { rows } = await this.pool.query(
      'UPDATE rundown_items SET time_label=$2, title=$3, description=$4, sort_order=$5 WHERE id=$1 RETURNING *',
      [id, input.timeLabel, input.title, input.description, input.sortOrder],
    );
    return rows[0] ? toRundown(rows[0]) : null;
  }
  async deleteRundown(id: number): Promise<boolean> {
    const { rowCount } = await this.pool.query('DELETE FROM rundown_items WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }

  async listStory(): Promise<StoryEntry[]> {
    const { rows } = await this.pool.query('SELECT * FROM story_entries ORDER BY sort_order, id');
    return rows.map(toStory);
  }
  async createStory(input: StoryInput): Promise<StoryEntry> {
    const { rows } = await this.pool.query(
      'INSERT INTO story_entries (date_label, title, description, image_url, sort_order) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [input.dateLabel, input.title, input.description, input.imageUrl, input.sortOrder],
    );
    return toStory(rows[0]);
  }
  async updateStory(id: number, input: StoryInput): Promise<StoryEntry | null> {
    const { rows } = await this.pool.query(
      'UPDATE story_entries SET date_label=$2, title=$3, description=$4, image_url=$5, sort_order=$6 WHERE id=$1 RETURNING *',
      [id, input.dateLabel, input.title, input.description, input.imageUrl, input.sortOrder],
    );
    return rows[0] ? toStory(rows[0]) : null;
  }
  async deleteStory(id: number): Promise<boolean> {
    const { rowCount } = await this.pool.query('DELETE FROM story_entries WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }

  async listFaqs(): Promise<FaqItem[]> {
    const { rows } = await this.pool.query('SELECT * FROM faq_items ORDER BY sort_order, id');
    return rows.map(toFaq);
  }
  async createFaq(input: FaqInput): Promise<FaqItem> {
    const { rows } = await this.pool.query(
      'INSERT INTO faq_items (question, answer, sort_order) VALUES ($1, $2, $3) RETURNING *',
      [input.question, input.answer, input.sortOrder],
    );
    return toFaq(rows[0]);
  }
  async updateFaq(id: number, input: FaqInput): Promise<FaqItem | null> {
    const { rows } = await this.pool.query(
      'UPDATE faq_items SET question=$2, answer=$3, sort_order=$4 WHERE id=$1 RETURNING *',
      [id, input.question, input.answer, input.sortOrder],
    );
    return rows[0] ? toFaq(rows[0]) : null;
  }
  async deleteFaq(id: number): Promise<boolean> {
    const { rowCount } = await this.pool.query('DELETE FROM faq_items WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }

  async createWish(name: string, message: string): Promise<Wish> {
    const { rows } = await this.pool.query(
      'INSERT INTO wishes (name, message) VALUES ($1, $2) RETURNING *',
      [name, message],
    );
    return toWish(rows[0]);
  }
  async listVisibleWishes(): Promise<Wish[]> {
    const { rows } = await this.pool.query(
      'SELECT * FROM wishes WHERE visible = TRUE ORDER BY created_at DESC, id DESC LIMIT 200',
    );
    return rows.map(toWish);
  }
  async listWishes(): Promise<Wish[]> {
    const { rows } = await this.pool.query('SELECT * FROM wishes ORDER BY created_at DESC, id DESC LIMIT 500');
    return rows.map(toWish);
  }
  async setWishVisible(id: number, visible: boolean): Promise<Wish | null> {
    const { rows } = await this.pool.query(
      'UPDATE wishes SET visible=$2 WHERE id=$1 RETURNING *',
      [id, visible],
    );
    return rows[0] ? toWish(rows[0]) : null;
  }
  async deleteWish(id: number): Promise<boolean> {
    const { rowCount } = await this.pool.query('DELETE FROM wishes WHERE id = $1', [id]);
    return (rowCount ?? 0) > 0;
  }
}
