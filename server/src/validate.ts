import { MEAL_OPTIONS, type InviteInput, type Rsvp, type RsvpInput, type WeddingTable } from './types.js';

/** Maximum guests per RSVP/invitation, including the invited guest (+1). */
export const MAX_PARTY_SIZE = 3;

export function validateRsvp(body: unknown): { ok: true; value: RsvpInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const contact = typeof b.contact === 'string' ? b.contact.trim() : '';
  if (!name || name.length > 120) return { ok: false, error: 'Name is required (max 120 characters).' };
  // Phone/email is optional — only the length is checked.
  if (contact.length > 160) return { ok: false, error: 'Phone or email must be at most 160 characters.' };
  const attending = b.attending !== false;
  let partySize = Number(b.partySize ?? 1);
  if (!Number.isInteger(partySize) || partySize < 1) {
    return { ok: false, error: `Party size must be a whole number between 1 and ${MAX_PARTY_SIZE}.` };
  }
  // Hard cap: guest + one. Clamp rather than reject so older invite links
  // (party > 3) still submit successfully at the new limit.
  partySize = Math.min(partySize, MAX_PARTY_SIZE);
  if (!attending) partySize = 1;
  // Declined guests need no meal/notes (allergies, song requests) — store empty.
  const mealPreference = !attending
    ? ''
    : typeof b.mealPreference === 'string' && MEAL_OPTIONS.includes(b.mealPreference)
      ? b.mealPreference
      : 'No preference';
  const notes = attending && typeof b.notes === 'string' ? b.notes.trim().slice(0, 1000) : '';
  const inviteIdRaw = Number(b.inviteId);
  const inviteId = Number.isInteger(inviteIdRaw) && inviteIdRaw > 0 ? inviteIdRaw : null;
  return { ok: true, value: { inviteId, name, contact, attending, partySize, mealPreference, notes } };
}

/** Seats taken at a table = sum of party sizes of attending guests assigned there. */
export function tableOccupancy(tableId: number, rsvps: Rsvp[], excludeRsvpId?: number): number {
  return rsvps
    .filter((r) => r.tableId === tableId && r.attending && r.id !== excludeRsvpId)
    .reduce((sum, r) => sum + r.partySize, 0);
}

export function checkAssignment(
  guest: Rsvp,
  table: WeddingTable,
  seatNumber: number | null,
  rsvps: Rsvp[],
): { ok: true } | { ok: false; error: string } {
  if (!guest.attending) return { ok: false, error: 'Guest is not attending, so they cannot be seated.' };
  const taken = tableOccupancy(table.id, rsvps, guest.id);
  if (taken + guest.partySize > table.capacity) {
    return {
      ok: false,
      error: `${table.name} has ${table.capacity - taken} seat(s) left, but this party needs ${guest.partySize}.`,
    };
  }
  if (seatNumber !== null) {
    if (!Number.isInteger(seatNumber) || seatNumber < 1 || seatNumber > table.capacity) {
      return { ok: false, error: `Seat number must be between 1 and ${table.capacity}.` };
    }
    const clash = rsvps.some(
      (r) => r.tableId === table.id && r.seatNumber === seatNumber && r.id !== guest.id,
    );
    if (clash) return { ok: false, error: `Seat ${seatNumber} at ${table.name} is already taken.` };
  }
  return { ok: true };
}

/** Validate exchanging two guests' seats (either may be unassigned). */
export function checkSwap(
  a: Rsvp, b: Rsvp, tables: WeddingTable[], rsvps: Rsvp[],
): { ok: true } | { ok: false; error: string } {
  if (a.id === b.id) return { ok: false, error: 'Pick two different guests to swap.' };
  if (!a.attending || !b.attending) {
    return { ok: false, error: 'Only attending guests can be seated or swapped.' };
  }
  // Capacity of each affected table after the exchange.
  for (const table of tables) {
    if (table.id !== a.tableId && table.id !== b.tableId) continue;
    let occupied = tableOccupancy(table.id, rsvps);
    if (a.tableId === table.id) occupied -= a.partySize;
    if (b.tableId === table.id) occupied -= b.partySize;
    if (b.tableId === table.id) occupied += a.partySize;
    if (a.tableId === table.id) occupied += b.partySize;
    if (occupied > table.capacity) {
      return {
        ok: false,
        error: `Swap would put ${occupied} guest(s) at ${table.name}, over its capacity of ${table.capacity}.`,
      };
    }
  }
  // Seat anchors must fit the table each guest moves to.
  const seatFits = (seat: number | null, tableId: number | null) => {
    if (seat === null || tableId === null) return true;
    const t = tables.find((x) => x.id === tableId);
    return !!t && seat >= 1 && seat <= t.capacity;
  };
  if (!seatFits(b.seatNumber, b.tableId) || !seatFits(a.seatNumber, a.tableId)) {
    return { ok: false, error: 'Swap would place a seat number beyond the other table\'s capacity.' };
  }
  return { ok: true };
}

export function toCsv(rsvps: Rsvp[], tables: WeddingTable[]): string {
  const tableName = new Map(tables.map((t) => [t.id, t.name]));
  const esc = (v: string | number | boolean) => `"${String(v).replaceAll('"', '""')}"`;
  const rows = [
    ['Name', 'Contact', 'Attending', 'Party size', 'Meal preference', 'Notes', 'Table', 'Seat', 'Checked in', 'RSVP date'].join(','),
    ...rsvps.map((r) =>
      [
        esc(r.name), esc(r.contact), r.attending ? 'Yes' : 'No', r.partySize,
        esc(r.mealPreference), esc(r.notes),
        esc(r.tableId ? tableName.get(r.tableId) ?? '' : ''),
        r.seatNumber ?? '', r.checkedInAt ? 'Yes' : 'No', esc(r.createdAt),
      ].join(','),
    ),
  ];
  return rows.join('\n') + '\n';
}

// ---- Content sections (gallery / rundown / story / FAQ / wishes) ----

import type { FaqInput, GalleryInput, RundownInput, StoryInput } from './types.js';

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const sortOrder = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isInteger(n) ? Math.max(-10000, Math.min(10000, n)) : 0;
};
const isHttpUrl = (v: string) => /^https?:\/\/\S+$/.test(v);

export function validateGallery(body: unknown): Result<GalleryInput> {
  const b = (body ?? {}) as Record<string, unknown>;
  const imageUrl = str(b.imageUrl, 1000);
  if (!isHttpUrl(imageUrl)) return { ok: false, error: 'A valid image URL (http/https) is required.' };
  return { ok: true, value: { imageUrl, caption: str(b.caption, 300), sortOrder: sortOrder(b.sortOrder) } };
}

export function validateRundown(body: unknown): Result<RundownInput> {
  const b = (body ?? {}) as Record<string, unknown>;
  const title = str(b.title, 200);
  if (!title) return { ok: false, error: 'Rundown title is required.' };
  return {
    ok: true,
    value: { timeLabel: str(b.timeLabel, 60), title, description: str(b.description, 1000), sortOrder: sortOrder(b.sortOrder) },
  };
}

export function validateStory(body: unknown): Result<StoryInput> {
  const b = (body ?? {}) as Record<string, unknown>;
  const title = str(b.title, 200);
  if (!title) return { ok: false, error: 'Story title is required.' };
  const imageUrl = str(b.imageUrl, 1000);
  if (imageUrl && !isHttpUrl(imageUrl)) return { ok: false, error: 'Image URL must start with http:// or https://.' };
  return {
    ok: true,
    value: {
      dateLabel: str(b.dateLabel, 60), title,
      description: str(b.description, 2000), imageUrl, sortOrder: sortOrder(b.sortOrder),
    },
  };
}

export function validateFaq(body: unknown): Result<FaqInput> {
  const b = (body ?? {}) as Record<string, unknown>;
  const question = str(b.question, 300);
  if (!question) return { ok: false, error: 'FAQ question is required.' };
  return { ok: true, value: { question, answer: str(b.answer, 2000), sortOrder: sortOrder(b.sortOrder) } };
}

export function validateWish(body: unknown): Result<{ name: string; message: string }> {
  const b = (body ?? {}) as Record<string, unknown>;
  const name = str(b.name, 120);
  const message = str(b.message, 500);
  if (!name) return { ok: false, error: 'Your name is required for a wish.' };
  if (!message) return { ok: false, error: 'Wish message is required.' };
  return { ok: true, value: { name, message } };
}

export function validateInvite(body: unknown): { ok: true; value: InviteInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const contact = typeof b.contact === 'string' ? b.contact.trim() : '';
  if (!name || name.length > 120) return { ok: false, error: 'Invite name is required (max 120 characters).' };
  if (contact.length > 160) return { ok: false, error: 'Contact must be at most 160 characters.' };
  const rawPartySize = Number(b.partySize ?? 1);
  if (!Number.isInteger(rawPartySize) || rawPartySize < 1) {
    return { ok: false, error: `Party size must be a whole number between 1 and ${MAX_PARTY_SIZE}.` };
  }
  const partySize = Math.min(rawPartySize, MAX_PARTY_SIZE);
  return { ok: true, value: { name, contact, partySize } };
}
