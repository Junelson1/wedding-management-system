import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  DEFAULT_SETTINGS,
  type Repo,
  type Rsvp,
  type RsvpInput,
  type Settings,
  type WeddingTable,
} from '../src/types.js';

class InMemoryRepo implements Repo {
  settings: Settings = { ...DEFAULT_SETTINGS, coupleNames: 'Test & Partner' };
  rsvps: Rsvp[] = [];
  tables: WeddingTable[] = [];
  private nextId = 1;

  async getSettings() { return { ...this.settings }; }
  async updateSettings(s: Settings) { this.settings = { ...s }; return this.getSettings(); }
  async createRsvp(input: RsvpInput): Promise<Rsvp> {
    const rsvp: Rsvp = {
      id: this.nextId++, ...input, tableId: null, seatNumber: null,
      createdAt: new Date().toISOString(),
    };
    this.rsvps.push(rsvp);
    return { ...rsvp };
  }
  async listRsvps(search?: string) {
    const all = [...this.rsvps].reverse();
    return search
      ? all.filter((r) => `${r.name} ${r.contact}`.toLowerCase().includes(search.toLowerCase()))
      : all;
  }
  async getRsvp(id: number) { return this.rsvps.find((r) => r.id === id) ?? null; }
  async updateRsvp(id: number, input: Partial<RsvpInput>) {
    const r = await this.getRsvp(id);
    if (!r) return null;
    Object.assign(r, input);
    return { ...r };
  }
  async deleteRsvp(id: number) {
    const before = this.rsvps.length;
    this.rsvps = this.rsvps.filter((r) => r.id !== id);
    return this.rsvps.length < before;
  }
  async listTables() { return [...this.tables]; }
  async getTable(id: number) { return this.tables.find((t) => t.id === id) ?? null; }
  async createTable(name: string, capacity: number) {
    const t = { id: this.nextId++, name, capacity };
    this.tables.push(t);
    return { ...t };
  }
  async updateTable(id: number, name: string, capacity: number) {
    const t = await this.getTable(id);
    if (!t) return null;
    t.name = name;
    t.capacity = capacity;
    return { ...t };
  }
  async deleteTable(id: number) {
    const before = this.tables.length;
    this.tables = this.tables.filter((t) => t.id !== id);
    for (const r of this.rsvps) if (r.tableId === id) { r.tableId = null; r.seatNumber = null; }
    return this.tables.length < before;
  }
  async assignGuest(rsvpId: number, tableId: number | null, seatNumber: number | null) {
    const r = await this.getRsvp(rsvpId);
    if (!r) return null;
    r.tableId = tableId;
    r.seatNumber = tableId === null ? null : seatNumber;
    return { ...r };
  }
}

let repo: InMemoryRepo;
let app: ReturnType<typeof createApp>;
let token: string;

beforeEach(async () => {
  repo = new InMemoryRepo();
  app = createApp(repo, { adminPassword: 'secret', jwtSecret: 'test-secret' });
  const res = await request(app).post('/api/admin/login').send({ password: 'secret' });
  token = res.body.token;
});

const auth = () => ({ Authorization: `Bearer ${token}` });

describe('public RSVP', () => {
  it('serves landing config', async () => {
    const res = await request(app).get('/api/config');
    expect(res.status).toBe(200);
    expect(res.body.coupleNames).toBe('Test & Partner');
  });

  it('creates an RSVP', async () => {
    const res = await request(app).post('/api/rsvps').send({
      name: 'Aunt May', contact: 'may@example.com', attending: true,
      partySize: 2, mealPreference: 'Vegetarian', notes: 'No nuts',
    });
    expect(res.status).toBe(201);
    expect(repo.rsvps).toHaveLength(1);
    expect(repo.rsvps[0].partySize).toBe(2);
  });

  it('rejects invalid RSVPs', async () => {
    expect((await request(app).post('/api/rsvps').send({ contact: 'x' })).status).toBe(400);
    expect((await request(app).post('/api/rsvps')
      .send({ name: 'A', contact: 'x', partySize: 99 })).status).toBe(400);
  });

  it('normalises a declined RSVP party size to 1', async () => {
    await request(app).post('/api/rsvps')
      .send({ name: 'Bob', contact: 'bob@example.com', attending: false, partySize: 5 });
    expect(repo.rsvps[0].partySize).toBe(1);
  });
});

describe('admin auth', () => {
  it('rejects wrong password and unauthenticated admin calls', async () => {
    expect((await request(app).post('/api/admin/login').send({ password: 'no' })).status).toBe(401);
    expect((await request(app).get('/api/admin/rsvps')).status).toBe(401);
  });
});

describe('seat assignment', () => {
  async function seedGuest(partySize: number, attending = true) {
    return repo.createRsvp({
      name: `Guest ${partySize}`, contact: 'g@example.com', attending,
      partySize, mealPreference: 'No preference', notes: '',
    });
  }

  it('assigns a guest within capacity and reports occupancy', async () => {
    const table = await repo.createTable('Table 1', 10);
    const guest = await seedGuest(4);
    const res = await request(app)
      .post(`/api/admin/rsvps/${guest.id}/assign`)
      .set(auth())
      .send({ tableId: table.id, seatNumber: 1 });
    expect(res.status).toBe(200);
    expect(res.body.tableId).toBe(table.id);

    const tables = await request(app).get('/api/admin/tables').set(auth());
    expect(tables.body[0].occupied).toBe(4);
    expect(tables.body[0].guests).toHaveLength(1);
  });

  it('rejects assignment over capacity (party sizes count)', async () => {
    const table = await repo.createTable('Table 1', 5);
    const first = await seedGuest(4);
    const second = await seedGuest(2);
    await request(app).post(`/api/admin/rsvps/${first.id}/assign`).set(auth())
      .send({ tableId: table.id });
    const res = await request(app).post(`/api/admin/rsvps/${second.id}/assign`).set(auth())
      .send({ tableId: table.id });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('seat(s) left');
  });

  it('rejects duplicate seat numbers and seating declined guests', async () => {
    const table = await repo.createTable('Table 1', 10);
    const a = await seedGuest(1);
    const b = await seedGuest(1);
    const declined = await seedGuest(1, false);
    await request(app).post(`/api/admin/rsvps/${a.id}/assign`).set(auth())
      .send({ tableId: table.id, seatNumber: 3 });
    expect((await request(app).post(`/api/admin/rsvps/${b.id}/assign`).set(auth())
      .send({ tableId: table.id, seatNumber: 3 })).status).toBe(409);
    expect((await request(app).post(`/api/admin/rsvps/${declined.id}/assign`).set(auth())
      .send({ tableId: table.id })).status).toBe(409);
  });

  it('unassigns and exports CSV', async () => {
    const table = await repo.createTable('Table 1', 10);
    const guest = await seedGuest(2);
    await request(app).post(`/api/admin/rsvps/${guest.id}/assign`).set(auth())
      .send({ tableId: table.id, seatNumber: 2 });
    const un = await request(app).post(`/api/admin/rsvps/${guest.id}/assign`).set(auth())
      .send({ tableId: null });
    expect(un.body.tableId).toBeNull();
    expect(un.body.seatNumber).toBeNull();

    const csv = await request(app).get('/api/admin/export.csv').set(auth());
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('Name,Contact,Attending');
    expect(csv.text).toContain('Guest 2');
  });

  it('searches, edits and deletes RSVPs', async () => {
    const guest = await seedGuest(2);
    const found = await request(app).get('/api/admin/rsvps?search=guest').set(auth());
    expect(found.body).toHaveLength(1);
    const edited = await request(app).put(`/api/admin/rsvps/${guest.id}`).set(auth()).send({
      name: 'Guest Renamed', contact: 'g@example.com', attending: true,
      partySize: 3, mealPreference: 'Halal', notes: '',
    });
    expect(edited.body.partySize).toBe(3);
    expect((await request(app).delete(`/api/admin/rsvps/${guest.id}`).set(auth())).status).toBe(204);
    expect(repo.rsvps).toHaveLength(0);
  });
});
