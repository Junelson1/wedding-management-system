export interface Settings {
  coupleNames: string;
  weddingDate: string;
  countdownAt: string;
  venue: string;
  venueAddress: string;
  mapsUrl: string;
  dressCode: string;
  giftInfo: string;
  heroImageUrl: string;
  rsvpDeadline: string;
  parkingInfo: string;
  message: string;
}

export interface GalleryItem { id: number; imageUrl: string; caption: string; sortOrder: number }
export interface RundownItem { id: number; timeLabel: string; title: string; description: string; sortOrder: number }
export interface StoryEntry { id: number; dateLabel: string; title: string; description: string; imageUrl: string; sortOrder: number }
export interface FaqItem { id: number; question: string; answer: string; sortOrder: number }
export interface Wish { id: number; name: string; message: string; visible: boolean; createdAt: string }

export interface PublicContent {
  settings: Settings;
  gallery: GalleryItem[];
  rundown: RundownItem[];
  story: StoryEntry[];
  faqs: FaqItem[];
  wishes: Wish[];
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
  inviteId: number | null;
  checkedInAt: string | null;
  createdAt: string;
}

export interface Invite {
  id: number;
  name: string;
  contact: string;
  partySize: number;
  /** Signed link token (invite id only; name/party stay server-side). */
  inviteToken: string;
  createdAt: string;
  respondedAttending: boolean | null;
  rsvpId: number | null;
}

export interface WeddingTable {
  id: number;
  name: string;
  capacity: number;
  occupied: number;
  guests: Rsvp[];
}

export interface InviteLookup {
  name: string;
  partySize: number;
  responded: boolean;
  attending: boolean | null;
  tableName: string | null;
  seatNumber: number | null;
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

const TOKEN_KEY = 'wedding-admin-token';
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string | null) =>
  t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { ...init, headers });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error || `Request failed (${res.status})`, res.status);
  return data as T;
}

export const api = {
  config: () => request<Settings>('/api/config'),
  content: () => request<PublicContent>('/api/content'),
  submitWish: (name: string, message: string) =>
    request<Wish>('/api/wishes', { method: 'POST', body: JSON.stringify({ name, message }) }),
  inviteByToken: (token: string) =>
    request<InviteLookup>(`/api/invite?token=${encodeURIComponent(token)}`),
  submitRsvp: (body: unknown) =>
    request<{ id: number; attending: boolean; tableName: string | null; seatNumber: number | null }>('/api/rsvps', { method: 'POST', body: JSON.stringify(body) }),
  login: (password: string) =>
    request<{ token: string }>('/api/admin/login', { method: 'POST', body: JSON.stringify({ password }) }),
  settings: () => request<Settings>('/api/admin/settings'),
  saveSettings: (s: Settings) =>
    request<Settings>('/api/admin/settings', { method: 'PUT', body: JSON.stringify(s) }),
  rsvps: (search = '') =>
    request<Rsvp[]>(`/api/admin/rsvps${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  updateRsvp: (id: number, body: unknown) =>
    request<Rsvp>(`/api/admin/rsvps/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteRsvp: (id: number) => request<void>(`/api/admin/rsvps/${id}`, { method: 'DELETE' }),
  checkin: (id: number, checkedIn: boolean) =>
    request<Rsvp>(`/api/admin/rsvps/${id}/checkin`, { method: 'POST', body: JSON.stringify({ checkedIn }) }),
  invites: () => request<Invite[]>('/api/admin/invites'),
  createInvite: (body: { name: string; contact: string; partySize: number }) =>
    request<Invite>('/api/admin/invites', { method: 'POST', body: JSON.stringify(body) }),
  updateInvite: (item: Invite) =>
    request<Invite>(`/api/admin/invites/${item.id}`, { method: 'PUT', body: JSON.stringify(item) }),
  deleteInvite: (id: number) => request<void>(`/api/admin/invites/${id}`, { method: 'DELETE' }),
  importInvites: (rows: { name: string; contact: string; partySize: number }[]) =>
    request<{ imported: number }>('/api/admin/invites/import', { method: 'POST', body: JSON.stringify({ rows }) }),
  assign: (id: number, tableId: number | null, seatNumber: number | null) =>
    request<Rsvp>(`/api/admin/rsvps/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ tableId, seatNumber }),
    }),
  swap: (aId: number, bId: number) =>
    request<{ a: Rsvp; b: Rsvp }>('/api/admin/rsvps/swap', {
      method: 'POST',
      body: JSON.stringify({ aId, bId }),
    }),
  tables: () => request<WeddingTable[]>('/api/admin/tables'),
  createTable: (name: string, capacity: number) =>
    request<WeddingTable>('/api/admin/tables', { method: 'POST', body: JSON.stringify({ name, capacity }) }),
  updateTable: (id: number, name: string, capacity: number) =>
    request<WeddingTable>(`/api/admin/tables/${id}`, { method: 'PUT', body: JSON.stringify({ name, capacity }) }),
  deleteTable: (id: number) => request<void>(`/api/admin/tables/${id}`, { method: 'DELETE' }),
  gallery: () => request<GalleryItem[]>('/api/admin/gallery'),
  createGallery: (body: Omit<GalleryItem, 'id'>) =>
    request<GalleryItem>('/api/admin/gallery', { method: 'POST', body: JSON.stringify(body) }),
  updateGallery: (item: GalleryItem) =>
    request<GalleryItem>(`/api/admin/gallery/${item.id}`, { method: 'PUT', body: JSON.stringify(item) }),
  deleteGallery: (id: number) => request<void>(`/api/admin/gallery/${id}`, { method: 'DELETE' }),
  rundown: () => request<RundownItem[]>('/api/admin/rundown'),
  createRundown: (body: Omit<RundownItem, 'id'>) =>
    request<RundownItem>('/api/admin/rundown', { method: 'POST', body: JSON.stringify(body) }),
  updateRundown: (item: RundownItem) =>
    request<RundownItem>(`/api/admin/rundown/${item.id}`, { method: 'PUT', body: JSON.stringify(item) }),
  deleteRundown: (id: number) => request<void>(`/api/admin/rundown/${id}`, { method: 'DELETE' }),
  story: () => request<StoryEntry[]>('/api/admin/story'),
  createStory: (body: Omit<StoryEntry, 'id'>) =>
    request<StoryEntry>('/api/admin/story', { method: 'POST', body: JSON.stringify(body) }),
  updateStory: (item: StoryEntry) =>
    request<StoryEntry>(`/api/admin/story/${item.id}`, { method: 'PUT', body: JSON.stringify(item) }),
  deleteStory: (id: number) => request<void>(`/api/admin/story/${id}`, { method: 'DELETE' }),
  faqs: () => request<FaqItem[]>('/api/admin/faqs'),
  createFaq: (body: Omit<FaqItem, 'id'>) =>
    request<FaqItem>('/api/admin/faqs', { method: 'POST', body: JSON.stringify(body) }),
  updateFaq: (item: FaqItem) =>
    request<FaqItem>(`/api/admin/faqs/${item.id}`, { method: 'PUT', body: JSON.stringify(item) }),
  deleteFaq: (id: number) => request<void>(`/api/admin/faqs/${id}`, { method: 'DELETE' }),
  wishes: () => request<Wish[]>('/api/admin/wishes'),
  setWishVisible: (id: number, visible: boolean) =>
    request<Wish>(`/api/admin/wishes/${id}`, { method: 'PUT', body: JSON.stringify({ visible }) }),
  deleteWish: (id: number) => request<void>(`/api/admin/wishes/${id}`, { method: 'DELETE' }),
  async exportCsv(): Promise<void> {
    const res = await fetch('/api/admin/export.csv', {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'guest-list.csv';
    a.click();
    URL.revokeObjectURL(url);
  },
};

export const MEAL_OPTIONS = ['No preference', 'Vegan', 'Non-vegan'];
