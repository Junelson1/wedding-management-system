import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { PgRepo } from '../src/repo.js';
import {
  DEFAULT_SETTINGS,
  type FaqInput,
  type FaqItem,
  type GalleryInput,
  type Invite,
  type InviteInput,
  type GalleryItem,
  type Repo,
  type Rsvp,
  type RsvpInput,
  type RundownInput,
  type RundownItem,
  type Settings,
  type StoryEntry,
  type StoryInput,
  type WeddingTable,
  type Wish,
} from '../src/types.js';

class InMemoryRepo implements Repo {
  settings: Settings = { ...DEFAULT_SETTINGS, coupleNames: 'Test & Partner' };
  rsvps: Rsvp[] = [];
  tables: WeddingTable[] = [];
  gallery: GalleryItem[] = [];
  rundown: RundownItem[] = [];
  story: StoryEntry[] = [];
  faqs: FaqItem[] = [];
  wishes: Wish[] = [];
  invites: Invite[] = [];
  private nextId = 1;

  async getSettings() { return { ...this.settings }; }
  async updateSettings(s: Settings) { this.settings = { ...s }; return this.getSettings(); }
  async createRsvp(input: RsvpInput): Promise<Rsvp> {
    const rsvp: Rsvp = {
      id: this.nextId++, ...input, inviteId: input.inviteId ?? null,
      tableId: null, seatNumber: null, checkedInAt: null,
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
  async setCheckedIn(rsvpId: number, checkedIn: boolean) {
    const r = await this.getRsvp(rsvpId); if (!r) return null;
    r.checkedInAt = checkedIn ? new Date().toISOString() : null;
    return { ...r };
  }
  async findRsvpByInvite(inviteId: number) {
    return this.rsvps.find((r) => r.inviteId === inviteId) ?? null;
  }
  private withStatus(i: Invite): Invite {
    const r = this.rsvps.find((x) => x.inviteId === i.id);
    return { ...i, respondedAttending: r ? r.attending : null, rsvpId: r ? r.id : null };
  }
  async listInvites() { return this.invites.map((i) => this.withStatus(i)); }
  async getInvite(id: number) {
    const i = this.invites.find((x) => x.id === id);
    return i ? this.withStatus(i) : null;
  }
  async createInvite(input: InviteInput): Promise<Invite> {
    const invite: Invite = {
      id: this.nextId++, ...input, createdAt: new Date().toISOString(),
      respondedAttending: null, rsvpId: null,
    };
    this.invites.push(invite);
    return { ...invite };
  }
  async updateInvite(id: number, input: InviteInput) {
    const i = this.invites.find((x) => x.id === id); if (!i) return null;
    Object.assign(i, input);
    return this.withStatus(i);
  }
  async deleteInvite(id: number) {
    const before = this.invites.length;
    this.invites = this.invites.filter((i) => i.id !== id);
    return this.invites.length < before;
  }
  async importInvites(inputs: InviteInput[]) {
    const out: Invite[] = [];
    for (const input of inputs) out.push(await this.createInvite(input));
    return out;
  }
  async swapGuests(aId: number, bId: number) {
    const a = await this.getRsvp(aId); const b = await this.getRsvp(bId);
    if (!a || !b) return null;
    [a.tableId, b.tableId] = [b.tableId, a.tableId];
    [a.seatNumber, b.seatNumber] = [b.seatNumber, a.seatNumber];
    if (a.tableId === null) a.seatNumber = null;
    if (b.tableId === null) b.seatNumber = null;
    return [{ ...a }, { ...b }] as [Rsvp, Rsvp];
  }

  private sorted<T extends { sortOrder: number; id: number }>(items: T[]) {
    return [...items].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id).map((i) => ({ ...i }));
  }
  async listGallery() { return this.sorted(this.gallery); }
  async createGallery(input: GalleryInput) {
    const item = { id: this.nextId++, ...input }; this.gallery.push(item); return { ...item };
  }
  async updateGallery(id: number, input: GalleryInput) {
    const item = this.gallery.find((i) => i.id === id); if (!item) return null;
    Object.assign(item, input); return { ...item };
  }
  async deleteGallery(id: number) {
    const before = this.gallery.length;
    this.gallery = this.gallery.filter((i) => i.id !== id);
    return this.gallery.length < before;
  }
  async listRundown() { return this.sorted(this.rundown); }
  async createRundown(input: RundownInput) {
    const item = { id: this.nextId++, ...input }; this.rundown.push(item); return { ...item };
  }
  async updateRundown(id: number, input: RundownInput) {
    const item = this.rundown.find((i) => i.id === id); if (!item) return null;
    Object.assign(item, input); return { ...item };
  }
  async deleteRundown(id: number) {
    const before = this.rundown.length;
    this.rundown = this.rundown.filter((i) => i.id !== id);
    return this.rundown.length < before;
  }
  async listStory() { return this.sorted(this.story); }
  async createStory(input: StoryInput) {
    const item = { id: this.nextId++, ...input }; this.story.push(item); return { ...item };
  }
  async updateStory(id: number, input: StoryInput) {
    const item = this.story.find((i) => i.id === id); if (!item) return null;
    Object.assign(item, input); return { ...item };
  }
  async deleteStory(id: number) {
    const before = this.story.length;
    this.story = this.story.filter((i) => i.id !== id);
    return this.story.length < before;
  }
  async listFaqs() { return this.sorted(this.faqs); }
  async createFaq(input: FaqInput) {
    const item = { id: this.nextId++, ...input }; this.faqs.push(item); return { ...item };
  }
  async updateFaq(id: number, input: FaqInput) {
    const item = this.faqs.find((i) => i.id === id); if (!item) return null;
    Object.assign(item, input); return { ...item };
  }
  async deleteFaq(id: number) {
    const before = this.faqs.length;
    this.faqs = this.faqs.filter((i) => i.id !== id);
    return this.faqs.length < before;
  }
  async createWish(name: string, message: string): Promise<Wish> {
    const wish: Wish = {
      id: this.nextId++, name, message, visible: true, createdAt: new Date().toISOString(),
    };
    this.wishes.push(wish);
    return { ...wish };
  }
  async listVisibleWishes() {
    return [...this.wishes].reverse().filter((w) => w.visible).map((w) => ({ ...w }));
  }
  async listWishes() { return [...this.wishes].reverse().map((w) => ({ ...w })); }
  async setWishVisible(id: number, visible: boolean) {
    const wish = this.wishes.find((w) => w.id === id); if (!wish) return null;
    wish.visible = visible; return { ...wish };
  }
  async deleteWish(id: number) {
    const before = this.wishes.length;
    this.wishes = this.wishes.filter((w) => w.id !== id);
    return this.wishes.length < before;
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
      partySize: 2, mealPreference: 'Vegan', notes: 'No nuts',
    });
    expect(res.status).toBe(201);
    expect(repo.rsvps).toHaveLength(1);
    expect(repo.rsvps[0].partySize).toBe(2);
  });

  it('accepts an RSVP without phone or email', async () => {
    const res = await request(app).post('/api/rsvps').send({
      name: 'No Contact', attending: true, partySize: 1,
    });
    expect(res.status).toBe(201);
    expect(repo.rsvps[0].contact).toBe('');
  });

  it('rejects invalid RSVPs', async () => {
    expect((await request(app).post('/api/rsvps').send({ contact: 'x' })).status).toBe(400);
    expect((await request(app).post('/api/rsvps')
      .send({ name: 'A', contact: 'x', partySize: 0 })).status).toBe(400);
    expect((await request(app).post('/api/rsvps')
      .send({ name: 'A', contact: 'x', partySize: 1.5 })).status).toBe(400);
  });

  it('caps party size at 3 total', async () => {
    const res = await request(app).post('/api/rsvps').send({
      name: 'Big Party', contact: 'x', attending: true, partySize: 99,
    });
    expect(res.status).toBe(201);
    expect(repo.rsvps[0].partySize).toBe(3);
  });

  it('normalises a declined RSVP party size to 1', async () => {
    await request(app).post('/api/rsvps')
      .send({ name: 'Bob', contact: 'bob@example.com', attending: false, partySize: 5 });
    expect(repo.rsvps[0].partySize).toBe(1);
  });

  it('stores no meal or notes for a declined RSVP', async () => {
    await request(app).post('/api/rsvps').send({
      name: 'Bob', contact: 'bob@example.com', attending: false,
      partySize: 2, mealPreference: 'Vegan', notes: 'Allergic to nuts, play ABBA',
    });
    expect(repo.rsvps[0].mealPreference).toBe('');
    expect(repo.rsvps[0].notes).toBe('');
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

  it('swaps guests between tables and with an unassigned guest', async () => {
    const t1 = await repo.createTable('Table 1', 10);
    const t2 = await repo.createTable('Table 2', 10);
    const a = await seedGuest(2); const b = await seedGuest(3); const c = await seedGuest(1);
    await repo.assignGuest(a.id, t1.id, 1);
    await repo.assignGuest(b.id, t2.id, 4);
    const res = await request(app).post('/api/admin/rsvps/swap').set(auth())
      .send({ aId: a.id, bId: b.id });
    expect(res.status).toBe(200);
    expect(res.body.a).toMatchObject({ tableId: t2.id, seatNumber: 4 });
    expect(res.body.b).toMatchObject({ tableId: t1.id, seatNumber: 1 });
    const res2 = await request(app).post('/api/admin/rsvps/swap').set(auth())
      .send({ aId: c.id, bId: a.id });
    expect(res2.body.a).toMatchObject({ tableId: t2.id, seatNumber: 4 });
    expect(res2.body.b.tableId).toBeNull();
    expect(res2.body.b.seatNumber).toBeNull();
  });

  it('rejects swaps over capacity or involving declined guests', async () => {
    const small = await repo.createTable('Small', 3);
    const big = await repo.createTable('Big', 10);
    const a = await seedGuest(3); const b = await seedGuest(4);
    const declined = await seedGuest(1, false);
    await repo.assignGuest(a.id, small.id, 1);
    await repo.assignGuest(b.id, big.id, 1);
    const res = await request(app).post('/api/admin/rsvps/swap').set(auth())
      .send({ aId: a.id, bId: b.id });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('over its capacity');
    expect((await request(app).post('/api/admin/rsvps/swap').set(auth())
      .send({ aId: a.id, bId: declined.id })).status).toBe(409);
    // Nothing moved.
    expect((await repo.getRsvp(a.id))?.tableId).toBe(small.id);
  });

  it('searches, edits and deletes RSVPs', async () => {
    const guest = await seedGuest(2);
    const found = await request(app).get('/api/admin/rsvps?search=guest').set(auth());
    expect(found.body).toHaveLength(1);
    const edited = await request(app).put(`/api/admin/rsvps/${guest.id}`).set(auth()).send({
      name: 'Guest Renamed', contact: 'g@example.com', attending: true,
      partySize: 4, mealPreference: 'Non-vegan', notes: '',
    });
    // Admin edits are capped at 3 total as well.
    expect(edited.body.partySize).toBe(3);
    expect((await request(app).delete(`/api/admin/rsvps/${guest.id}`).set(auth())).status).toBe(204);
    expect(repo.rsvps).toHaveLength(0);
  });
});

describe('content sections', () => {
  it('requires admin auth for content writes', async () => {
    expect((await request(app).post('/api/admin/gallery')
      .send({ imageUrl: 'https://example.com/a.jpg' })).status).toBe(401);
    expect((await request(app).post('/api/admin/rundown')
      .send({ title: 'Ceremony' })).status).toBe(401);
    expect((await request(app).get('/api/admin/wishes')).status).toBe(401);
  });

  it('creates, orders, edits and deletes gallery and rundown items', async () => {
    const second = await request(app).post('/api/admin/gallery').set(auth())
      .send({ imageUrl: 'https://example.com/b.jpg', caption: 'B', sortOrder: 2 });
    expect(second.status).toBe(201);
    await request(app).post('/api/admin/gallery').set(auth())
      .send({ imageUrl: 'https://example.com/a.jpg', caption: 'A', sortOrder: 1 });
    expect((await request(app).post('/api/admin/gallery').set(auth())
      .send({ imageUrl: 'not-a-url' })).status).toBe(400);

    await request(app).post('/api/admin/rundown').set(auth())
      .send({ timeLabel: '18:00', title: 'Dinner', description: '', sortOrder: 2 });
    const ceremony = await request(app).post('/api/admin/rundown').set(auth())
      .send({ timeLabel: '17:00', title: 'Ceremony', description: 'Vows', sortOrder: 1 });
    expect(ceremony.status).toBe(201);
    expect((await request(app).post('/api/admin/rundown').set(auth()).send({})).status).toBe(400);

    const content = await request(app).get('/api/content');
    expect(content.status).toBe(200);
    expect(content.body.gallery.map((g: GalleryItem) => g.caption)).toEqual(['A', 'B']);
    expect(content.body.rundown.map((r: RundownItem) => r.title)).toEqual(['Ceremony', 'Dinner']);
    expect(content.body.settings.coupleNames).toBe('Test & Partner');

    const edited = await request(app).put(`/api/admin/rundown/${ceremony.body.id}`).set(auth())
      .send({ timeLabel: '16:30', title: 'Ceremony', description: 'Vows', sortOrder: 1 });
    expect(edited.body.timeLabel).toBe('16:30');
    expect((await request(app).delete(`/api/admin/gallery/${second.body.id}`).set(auth())).status).toBe(204);
    expect(repo.gallery).toHaveLength(1);
    expect((await request(app).put('/api/admin/gallery/9999').set(auth())
      .send({ imageUrl: 'https://example.com/x.jpg' })).status).toBe(404);
  });

  it('serves story and FAQ content publicly', async () => {
    await request(app).post('/api/admin/story').set(auth())
      .send({ dateLabel: '2022', title: 'How we met', description: 'A cafe.', imageUrl: '', sortOrder: 1 });
    await request(app).post('/api/admin/faqs').set(auth())
      .send({ question: 'Plus-one?', answer: 'Check your invitation.', sortOrder: 1 });
    const content = await request(app).get('/api/content');
    expect(content.body.story[0].title).toBe('How we met');
    expect(content.body.faqs[0].question).toBe('Plus-one?');
  });
});

describe('wishes wall', () => {
  it('accepts a public wish and shows it on the wall', async () => {
    const res = await request(app).post('/api/wishes')
      .send({ name: 'Aunt May', message: 'Congratulations!' });
    expect(res.status).toBe(201);
    expect((await request(app).post('/api/wishes').send({ name: 'X' })).status).toBe(400);
    const content = await request(app).get('/api/content');
    expect(content.body.wishes).toHaveLength(1);
    expect(content.body.wishes[0].message).toBe('Congratulations!');
  });

  it('saves a wish sent together with an RSVP', async () => {
    await request(app).post('/api/rsvps').send({
      name: 'Bob', contact: 'bob@example.com', attending: true, partySize: 1,
      wish: 'So happy for you both!',
    });
    expect(repo.wishes).toHaveLength(1);
    expect(repo.wishes[0].name).toBe('Bob');
  });

  it('lets admin hide and delete wishes; hidden wishes leave the public wall', async () => {
    const wish = await repo.createWish('Spam', 'Buy stuff');
    const hidden = await request(app).put(`/api/admin/wishes/${wish.id}`).set(auth())
      .send({ visible: false });
    expect(hidden.body.visible).toBe(false);
    expect((await request(app).get('/api/content')).body.wishes).toHaveLength(0);
    const adminList = await request(app).get('/api/admin/wishes').set(auth());
    expect(adminList.body).toHaveLength(1);
    expect((await request(app).delete(`/api/admin/wishes/${wish.id}`).set(auth())).status).toBe(204);
    expect(repo.wishes).toHaveLength(0);
  });
});

describe('invites, check-in and health', () => {
  it('serves /health for keep-alive pings', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('imports invites and tracks who has not replied', async () => {
    const res = await request(app).post('/api/admin/invites/import').set(auth()).send({
      rows: [
        { name: 'Aunt May', contact: '+628123', partySize: 9 },
        { name: 'Uncle Ben', contact: '', partySize: 1 },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.imported).toBe(2);
    expect((await request(app).post('/api/admin/invites/import').set(auth())
      .send({ rows: [{ name: '', partySize: 1 }] })).status).toBe(400);
    const list = await request(app).get('/api/admin/invites').set(auth());
    expect(list.body).toHaveLength(2);
    // Imported invite party sizes are capped at 3.
    expect(list.body[0].partySize).toBe(3);
    expect(list.body.every((i: Invite) => i.respondedAttending === null)).toBe(true);
  });

  it('locks name to the invitation, lets party size be chosen up to it, single-use link', async () => {
    const created = await request(app).post('/api/admin/invites').set(auth())
      .send({ name: 'Aunt May', contact: '', partySize: 2 });
    const inviteToken = created.body.inviteToken as string;
    expect(inviteToken).toBeTruthy();
    // The token carries only the invite id — no name or party size.
    expect(inviteToken).not.toContain('Aunt');
    const lookup = await request(app).get(`/api/invite?token=${encodeURIComponent(inviteToken)}`);
    expect(lookup.status).toBe(200);
    expect(lookup.body).toEqual({
      name: 'Aunt May', partySize: 2, responded: false,
      attending: null, tableName: null, seatNumber: null,
    });
    // Edited name is ignored (DB invite name wins); party size above
    // the invitation is clamped to it.
    const first = await request(app).post('/api/rsvps').send({
      inviteToken, name: 'Someone Else', attending: true, partySize: 9,
    });
    expect(first.status).toBe(201);
    expect(repo.rsvps).toHaveLength(1);
    expect(repo.rsvps[0].name).toBe('Aunt May');
    expect(repo.rsvps[0].partySize).toBe(2);
    expect(repo.rsvps[0].inviteId).toBe(created.body.id);
    const table = await repo.createTable('Table 3', 10);
    await repo.assignGuest(repo.rsvps[0].id, table.id, 1);
    // Single-use link: a second submit is rejected and changes
    // nothing (no update, no duplicate, no extra wish).
    const second = await request(app).post('/api/rsvps').send({
      inviteToken, name: 'Edited Again', attending: false, partySize: 1,
      wish: 'second wish',
    });
    expect(second.status).toBe(409);
    expect(second.body.error).toContain('already been recorded');
    expect(repo.rsvps).toHaveLength(1);
    expect(repo.rsvps[0].name).toBe('Aunt May');
    expect(repo.rsvps[0].attending).toBe(true);
    expect(repo.rsvps[0].partySize).toBe(2);
    expect(repo.wishes).toHaveLength(0);
    // Reopening the link reports the recorded reply for the
    // already-responded state.
    const reopened = await request(app).get(`/api/invite?token=${encodeURIComponent(inviteToken)}`);
    expect(reopened.body).toEqual({
      name: 'Aunt May', partySize: 2, responded: true,
      attending: true, tableName: 'Table 3', seatNumber: 1,
    });
    const list = await request(app).get('/api/admin/invites').set(auth());
    expect(list.body[0].respondedAttending).toBe(true);
    expect(list.body[0].inviteToken).toBe(inviteToken);
    // Admin reset (deleting the RSVP) re-enables the same link.
    expect((await request(app).delete(`/api/admin/rsvps/${repo.rsvps[0].id}`).set(auth())).status).toBe(204);
    const afterReset = await request(app).get(`/api/invite?token=${encodeURIComponent(inviteToken)}`);
    expect(afterReset.body.responded).toBe(false);
    const third = await request(app).post('/api/rsvps').send({
      inviteToken, name: 'Edited Again', attending: true, partySize: 1,
    });
    expect(third.status).toBe(201);
    expect(repo.rsvps).toHaveLength(1);
    expect(repo.rsvps[0].name).toBe('Aunt May');
    expect(repo.rsvps[0].partySize).toBe(1);
  });

  it('plain RSVP without an invite link can still be submitted more than once', async () => {
    const body = { name: 'Walk In', attending: true, partySize: 1 };
    expect((await request(app).post('/api/rsvps').send(body)).status).toBe(201);
    expect((await request(app).post('/api/rsvps').send(body)).status).toBe(201);
    expect(repo.rsvps).toHaveLength(2);
    expect(repo.rsvps.every((r) => r.inviteId === null)).toBe(true);
  });

  it('rejects tampered or unsigned invite tokens', async () => {
    const created = await request(app).post('/api/admin/invites').set(auth())
      .send({ name: 'Aunt May', contact: '', partySize: 1 });
    const inviteToken = created.body.inviteToken as string;
    const [payload, sig] = inviteToken.split('.');
    // Forged payload pointing at another id, keeping the old signature.
    const forgedPayload = Buffer.from(JSON.stringify({ v: 1, id: 9999 })).toString('base64url');
    const tampered = [
      `${forgedPayload}.${sig}`,
      `${payload}.${sig.slice(0, -1)}${sig.endsWith('A') ? 'B' : 'A'}`,
      String(created.body.id), // unsigned legacy id
      'not-a-token',
    ];
    for (const bad of tampered) {
      expect((await request(app).get(`/api/invite?token=${encodeURIComponent(bad)}`)).status).toBe(404);
      expect((await request(app).post('/api/rsvps')
        .send({ inviteToken: bad, name: 'X', attending: true, partySize: 3 })).status).toBe(400);
    }
    expect(repo.rsvps).toHaveLength(0);
  });

  it('ignores legacy guest/party/inviteId values instead of locking to them', async () => {
    const invite = await repo.createInvite({ name: 'Aunt May', contact: '', partySize: 1 });
    // Old-style link values (and a raw inviteId in the body) must not
    // link the RSVP to the invitation or lock the party size; it is a
    // plain RSVP under the global cap of 3.
    const res = await request(app).post('/api/rsvps').send({
      inviteId: invite.id, guest: 'Aunt May', party: 1,
      name: 'Someone Else', attending: true, partySize: 9,
    });
    expect(res.status).toBe(201);
    expect(repo.rsvps[0].inviteId).toBeNull();
    expect(repo.rsvps[0].partySize).toBe(3);
  });

  it('caps invite party size at 3 on create and update', async () => {
    const created = await request(app).post('/api/admin/invites').set(auth())
      .send({ name: 'Cousin', contact: '', partySize: 7 });
    expect(created.status).toBe(201);
    expect(created.body.partySize).toBe(3);
    const updated = await request(app).put(`/api/admin/invites/${created.body.id}`).set(auth())
      .send({ name: 'Cousin', contact: '', partySize: 5 });
    expect(updated.body.partySize).toBe(3);
  });

  it('clamps RSVPs from legacy invites over the cap to 3', async () => {
    await repo.createInvite({ name: 'Legacy', contact: '', partySize: 6 });
    const list = await request(app).get('/api/admin/invites').set(auth());
    const res = await request(app).post('/api/rsvps').send({
      inviteToken: list.body[0].inviteToken, name: 'Legacy', attending: true, partySize: 6,
    });
    expect(res.status).toBe(201);
    expect(repo.rsvps[0].partySize).toBe(3);
  });

  it('creates an invite when invites.id has no database default (live TEXT id)', async () => {
    // Regression: live Neon has invites.id TEXT PRIMARY KEY with no default,
    // unlike the repo schema's SERIAL. The plain insert fails 23502 on id;
    // PgRepo must retry supplying the next numeric id explicitly.
    const calls: string[] = [];
    const pool = {
      query: async (sql: string) => {
        calls.push(sql);
        if (calls.length === 1) {
          throw Object.assign(new Error('null value in column "id"'), { code: '23502', column: 'id' });
        }
        return {
          rows: [{
            id: '1', name: 'Aunt May', contact: '', party_size: 2,
            created_at: new Date().toISOString(),
          }],
        };
      },
    };
    const pgRepo = new PgRepo(pool as never);
    const invite = await pgRepo.createInvite({ name: 'Aunt May', contact: '', partySize: 2 });
    expect(invite.id).toBe(1);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toContain('INSERT INTO invites (id, name, contact, party_size)');
  });

  it('marks guests checked in and back out', async () => {
    const guest = await repo.createRsvp({
      name: 'Guest', contact: '', attending: true, partySize: 1,
      mealPreference: 'No preference', notes: '',
    });
    const inRes = await request(app).post(`/api/admin/rsvps/${guest.id}/checkin`)
      .set(auth()).send({ checkedIn: true });
    expect(inRes.body.checkedInAt).toBeTruthy();
    const outRes = await request(app).post(`/api/admin/rsvps/${guest.id}/checkin`)
      .set(auth()).send({ checkedIn: false });
    expect(outRes.body.checkedInAt).toBeNull();
    expect((await request(app).post('/api/admin/rsvps/9999/checkin')
      .set(auth()).send({})).status).toBe(404);
  });
});
