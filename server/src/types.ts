export interface Settings {
  coupleNames: string;
  weddingDate: string;
  venue: string;
  rsvpDeadline: string;
  message: string;
}

export interface Rsvp {
  id: number;
  name: string;
  contact: string;
  attending: boolean;
  partySize: number;
  mealPreference: string;
  notes: string;
  tableId: number | null;
  seatNumber: number | null;
  createdAt: string;
}

export interface WeddingTable {
  id: number;
  name: string;
  capacity: number;
}

export interface RsvpInput {
  name: string;
  contact: string;
  attending: boolean;
  partySize: number;
  mealPreference: string;
  notes: string;
}

export interface Repo {
  getSettings(): Promise<Settings>;
  updateSettings(s: Settings): Promise<Settings>;
  createRsvp(input: RsvpInput): Promise<Rsvp>;
  listRsvps(search?: string): Promise<Rsvp[]>;
  getRsvp(id: number): Promise<Rsvp | null>;
  updateRsvp(id: number, input: Partial<RsvpInput>): Promise<Rsvp | null>;
  deleteRsvp(id: number): Promise<boolean>;
  listTables(): Promise<WeddingTable[]>;
  getTable(id: number): Promise<WeddingTable | null>;
  createTable(name: string, capacity: number): Promise<WeddingTable>;
  updateTable(id: number, name: string, capacity: number): Promise<WeddingTable | null>;
  deleteTable(id: number): Promise<boolean>;
  assignGuest(rsvpId: number, tableId: number | null, seatNumber: number | null): Promise<Rsvp | null>;
}

export const MEAL_OPTIONS = ['No preference', 'Chicken', 'Beef', 'Fish', 'Vegetarian', 'Vegan', 'Halal', 'Kids meal'];

export const DEFAULT_SETTINGS: Settings = {
  coupleNames: process.env.COUPLE_NAMES || 'Junelson & Partner',
  weddingDate: process.env.WEDDING_DATE || '',
  venue: process.env.VENUE || '',
  rsvpDeadline: '',
  message: 'We would love to celebrate with you. Please let us know if you can make it.',
};
