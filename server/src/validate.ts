import { MEAL_OPTIONS, type Rsvp, type RsvpInput, type WeddingTable } from './types.js';

export function validateRsvp(body: unknown): { ok: true; value: RsvpInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const contact = typeof b.contact === 'string' ? b.contact.trim() : '';
  if (!name || name.length > 120) return { ok: false, error: 'Name is required (max 120 characters).' };
  if (!contact || contact.length > 160) return { ok: false, error: 'Phone or email is required.' };
  const attending = b.attending !== false;
  let partySize = Number(b.partySize ?? 1);
  if (!Number.isInteger(partySize) || partySize < 1 || partySize > 20) {
    return { ok: false, error: 'Party size must be a whole number between 1 and 20.' };
  }
  if (!attending) partySize = 1;
  const mealPreference = typeof b.mealPreference === 'string' && MEAL_OPTIONS.includes(b.mealPreference)
    ? b.mealPreference
    : 'No preference';
  const notes = typeof b.notes === 'string' ? b.notes.trim().slice(0, 1000) : '';
  return { ok: true, value: { name, contact, attending, partySize, mealPreference, notes } };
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

export function toCsv(rsvps: Rsvp[], tables: WeddingTable[]): string {
  const tableName = new Map(tables.map((t) => [t.id, t.name]));
  const esc = (v: string | number | boolean) => `"${String(v).replaceAll('"', '""')}"`;
  const rows = [
    ['Name', 'Contact', 'Attending', 'Party size', 'Meal preference', 'Notes', 'Table', 'Seat', 'RSVP date'].join(','),
    ...rsvps.map((r) =>
      [
        esc(r.name), esc(r.contact), r.attending ? 'Yes' : 'No', r.partySize,
        esc(r.mealPreference), esc(r.notes),
        esc(r.tableId ? tableName.get(r.tableId) ?? '' : ''),
        r.seatNumber ?? '', esc(r.createdAt),
      ].join(','),
    ),
  ];
  return rows.join('\n') + '\n';
}
