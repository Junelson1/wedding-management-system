export interface Settings {
  coupleNames: string;
  weddingDate: string;
  /** ISO datetime for the countdown, e.g. 2027-06-12T17:00. Empty = no countdown. */
  countdownAt: string;
  venue: string;
  venueAddress: string;
  mapsUrl: string;
  dressCode: string;
  /** Gift / angpao info shown on the landing. Empty = section hidden. */
  giftInfo: string;
  heroImageUrl: string;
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

export interface GalleryItem {
  id: number;
  imageUrl: string;
  caption: string;
  sortOrder: number;
}
export type GalleryInput = Omit<GalleryItem, 'id'>;

export interface RundownItem {
  id: number;
  timeLabel: string;
  title: string;
  description: string;
  sortOrder: number;
}
export type RundownInput = Omit<RundownItem, 'id'>;

export interface StoryEntry {
  id: number;
  dateLabel: string;
  title: string;
  description: string;
  imageUrl: string;
  sortOrder: number;
}
export type StoryInput = Omit<StoryEntry, 'id'>;

export interface FaqItem {
  id: number;
  question: string;
  answer: string;
  sortOrder: number;
}
export type FaqInput = Omit<FaqItem, 'id'>;

export interface Wish {
  id: number;
  name: string;
  message: string;
  visible: boolean;
  createdAt: string;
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
  /** Exchange two guests' table/seat assignments atomically. */
  swapGuests(aId: number, bId: number): Promise<[Rsvp, Rsvp] | null>;

  listGallery(): Promise<GalleryItem[]>;
  createGallery(input: GalleryInput): Promise<GalleryItem>;
  updateGallery(id: number, input: GalleryInput): Promise<GalleryItem | null>;
  deleteGallery(id: number): Promise<boolean>;

  listRundown(): Promise<RundownItem[]>;
  createRundown(input: RundownInput): Promise<RundownItem>;
  updateRundown(id: number, input: RundownInput): Promise<RundownItem | null>;
  deleteRundown(id: number): Promise<boolean>;

  listStory(): Promise<StoryEntry[]>;
  createStory(input: StoryInput): Promise<StoryEntry>;
  updateStory(id: number, input: StoryInput): Promise<StoryEntry | null>;
  deleteStory(id: number): Promise<boolean>;

  listFaqs(): Promise<FaqItem[]>;
  createFaq(input: FaqInput): Promise<FaqItem>;
  updateFaq(id: number, input: FaqInput): Promise<FaqItem | null>;
  deleteFaq(id: number): Promise<boolean>;

  createWish(name: string, message: string): Promise<Wish>;
  /** Public wall: visible wishes only, newest first. */
  listVisibleWishes(): Promise<Wish[]>;
  /** Admin moderation: all wishes, newest first. */
  listWishes(): Promise<Wish[]>;
  setWishVisible(id: number, visible: boolean): Promise<Wish | null>;
  deleteWish(id: number): Promise<boolean>;
}

export const MEAL_OPTIONS = ['No preference', 'Vegan', 'Non-vegan'];

export const DEFAULT_SETTINGS: Settings = {
  coupleNames: process.env.COUPLE_NAMES || 'Junelson & Partner',
  weddingDate: process.env.WEDDING_DATE || '',
  countdownAt: '',
  venue: process.env.VENUE || '',
  venueAddress: '',
  mapsUrl: '',
  dressCode: '',
  giftInfo: '',
  heroImageUrl: '',
  rsvpDeadline: '',
  message: 'We would love to celebrate with you. Please let us know if you can make it.',
};
