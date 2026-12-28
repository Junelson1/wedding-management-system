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
  occupied: number;
  guests: Rsvp[];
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
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  config: () => request<Settings>('/api/config'),
  submitRsvp: (body: unknown) =>
    request<{ id: number; attending: boolean }>('/api/rsvps', { method: 'POST', body: JSON.stringify(body) }),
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
  assign: (id: number, tableId: number | null, seatNumber: number | null) =>
    request<Rsvp>(`/api/admin/rsvps/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ tableId, seatNumber }),
    }),
  tables: () => request<WeddingTable[]>('/api/admin/tables'),
  createTable: (name: string, capacity: number) =>
    request<WeddingTable>('/api/admin/tables', { method: 'POST', body: JSON.stringify({ name, capacity }) }),
  updateTable: (id: number, name: string, capacity: number) =>
    request<WeddingTable>(`/api/admin/tables/${id}`, { method: 'PUT', body: JSON.stringify({ name, capacity }) }),
  deleteTable: (id: number) => request<void>(`/api/admin/tables/${id}`, { method: 'DELETE' }),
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

export const MEAL_OPTIONS = ['No preference', 'Chicken', 'Beef', 'Fish', 'Vegetarian', 'Vegan', 'Halal', 'Kids meal'];
