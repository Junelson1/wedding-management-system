import express, { type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AdminInvite, Invite, Repo, Settings } from './types.js';
import { signInviteToken, verifyInviteToken } from './invite-token.js';
import {
  checkAssignment, checkSwap, tableOccupancy, toCsv, validateFaq, validateGallery,
  validateInvite, validateRsvp, validateRundown, validateStory, validateWish,
} from './validate.js';

export interface AppOptions {
  adminPassword: string;
  jwtSecret: string;
}

const wrap = (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

export function createApp(repo: Repo, opts: AppOptions): express.Express {
  const app = express();
  app.use(express.json());

  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    try {
      jwt.verify(token, opts.jwtSecret);
      next();
    } catch {
      res.status(401).json({ error: 'Admin login required.' });
    }
  };

  // Keep-alive / uptime ping (Render free tier sleeps when idle).
  app.get('/health', (_req, res) => { res.json({ ok: true }); });

  const withToken = (invite: Invite): AdminInvite => ({
    ...invite,
    inviteToken: signInviteToken(invite.id, opts.jwtSecret),
  });

  // ---- Public ----
  app.get('/api/config', wrap(async (_req, res) => {
    res.json(await repo.getSettings());
  }));

  // Personalized invite lookup for /?invite=<signed token>. The token
  // carries only the invite id; name and party size come from the
  // database. Tampered, unsigned or legacy links get a plain 404 and
  // the landing falls back to a normal (unlocked, cap 3) RSVP.
  app.get('/api/invite', wrap(async (req, res) => {
    const inviteId = verifyInviteToken(req.query.token, opts.jwtSecret);
    const invite = inviteId ? await repo.getInvite(inviteId) : null;
    if (!invite) {
      res.status(404).json({ error: 'This invitation link is not recognised.' });
      return;
    }
    // Invite links are single-use: once this invitation has an RSVP,
    // reopening the link shows the recorded reply instead of the form.
    const existing = await repo.findRsvpByInvite(invite.id);
    const table = existing?.tableId ? await repo.getTable(existing.tableId) : null;
    res.json({
      name: invite.name,
      partySize: Math.min(invite.partySize, 3),
      responded: Boolean(existing),
      attending: existing?.attending ?? null,
      tableName: table?.name ?? null,
      seatNumber: existing?.seatNumber ?? null,
    });
  }));

  app.post('/api/rsvps', wrap(async (req, res) => {
    const result = validateRsvp(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    let value = result.value;
    // Only a signed invite token links an RSVP to an invitation. Any
    // inviteId/guest/party values a guest puts in the URL or request
    // body are ignored, so they cannot claim another name or a bigger
    // party; without a genuine token this is a plain RSVP (cap 3).
    value = { ...value, inviteId: null };
    const inviteToken = (req.body as { inviteToken?: unknown })?.inviteToken;
    if (typeof inviteToken === 'string' && inviteToken) {
      const inviteId = verifyInviteToken(inviteToken, opts.jwtSecret);
      const invite = inviteId ? await repo.getInvite(inviteId) : null;
      if (!invite) {
        res.status(400).json({ error: 'This invitation link is not recognised.' });
        return;
      }
      // Personalized link: the name always comes from the invitation in
      // the database, never from what the guest submits, so it cannot
      // be edited into someone else. Party size is the guest's choice
      // from 1 up to the invitation size (never above the cap of 3).
      value = { ...value, inviteId: invite.id, name: invite.name };
      const inviteCap = Math.min(invite.partySize, 3);
      if (value.attending && value.partySize > inviteCap) {
        value = { ...value, partySize: inviteCap };
      }
      const existing = await repo.findRsvpByInvite(invite.id);
      if (existing) {
        res.status(409).json({
          error: 'Your reply has already been recorded. Please contact the couple if you need to change it.',
        });
        return;
      }
    }
    let rsvp;
    try {
      rsvp = await repo.createRsvp(value);
    } catch (err) {
      // Simultaneous submits can both pass the check above; the unique
      // invite index then rejects the second insert. Surface that as
      // the same already-recorded conflict, not a generic 500.
      const pgErr = err as { code?: string; constraint?: string };
      if (value.inviteId && pgErr.code === '23505'
        && (!pgErr.constraint || pgErr.constraint.includes('invite'))) {
        res.status(409).json({
          error: 'Your reply has already been recorded. Please contact the couple if you need to change it.',
        });
        return;
      }
      throw err;
    }
    // Optional wish sent together with the RSVP goes on the wishes wall.
    const wish = (req.body as { wish?: unknown })?.wish;
    if (typeof wish === 'string' && wish.trim()) {
      await repo.createWish(value.name, wish.trim().slice(0, 500));
    }
    const table = rsvp.tableId ? await repo.getTable(rsvp.tableId) : null;
    res.status(201).json({
      id: rsvp.id, attending: rsvp.attending,
      tableName: table?.name ?? null, seatNumber: rsvp.seatNumber,
    });
  }));

  // Everything the public landing renders, in one call.
  app.get('/api/content', wrap(async (_req, res) => {
    const [settings, gallery, rundown, story, faqs, wishes] = await Promise.all([
      repo.getSettings(), repo.listGallery(), repo.listRundown(),
      repo.listStory(), repo.listFaqs(), repo.listVisibleWishes(),
    ]);
    res.json({ settings, gallery, rundown, story, faqs, wishes });
  }));

  app.post('/api/wishes', wrap(async (req, res) => {
    const result = validateWish(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const wish = await repo.createWish(result.value.name, result.value.message);
    res.status(201).json(wish);
  }));

  // ---- Admin auth ----
  app.post('/api/admin/login', (req, res) => {
    const password = (req.body as { password?: unknown })?.password;
    if (!opts.adminPassword || password !== opts.adminPassword) {
      res.status(401).json({ error: 'Wrong password.' });
      return;
    }
    const token = jwt.sign({ role: 'admin' }, opts.jwtSecret, { expiresIn: '7d' });
    res.json({ token });
  });

  app.use('/api/admin', requireAdmin);

  app.get('/api/admin/settings', wrap(async (_req, res) => {
    res.json(await repo.getSettings());
  }));

  app.put('/api/admin/settings', wrap(async (req, res) => {
    const b = (req.body ?? {}) as Partial<Settings>;
    const clean = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const settings: Settings = {
      coupleNames: clean(b.coupleNames, 120),
      weddingDate: clean(b.weddingDate, 40),
      countdownAt: clean(b.countdownAt, 40),
      venue: clean(b.venue, 200),
      venueAddress: clean(b.venueAddress, 300),
      mapsUrl: clean(b.mapsUrl, 1000),
      dressCode: clean(b.dressCode, 300),
      giftInfo: clean(b.giftInfo, 2000),
      heroImageUrl: clean(b.heroImageUrl, 1000),
      rsvpDeadline: clean(b.rsvpDeadline, 40),
      parkingInfo: clean(b.parkingInfo, 1000),
      message: clean(b.message, 1000),
    };
    res.json(await repo.updateSettings(settings));
  }));

  // ---- Admin RSVPs ----
  app.get('/api/admin/rsvps', wrap(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    res.json(await repo.listRsvps(search));
  }));

  app.put('/api/admin/rsvps/:id', wrap(async (req, res) => {
    const result = validateRsvp(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const updated = await repo.updateRsvp(Number(req.params.id), result.value);
    if (!updated) {
      res.status(404).json({ error: 'RSVP not found.' });
      return;
    }
    res.json(updated);
  }));

  app.delete('/api/admin/rsvps/:id', wrap(async (req, res) => {
    const ok = await repo.deleteRsvp(Number(req.params.id));
    res.status(ok ? 204 : 404).end();
  }));

  app.post('/api/admin/rsvps/:id/assign', wrap(async (req, res) => {
    const guest = await repo.getRsvp(Number(req.params.id));
    if (!guest) {
      res.status(404).json({ error: 'RSVP not found.' });
      return;
    }
    const body = (req.body ?? {}) as { tableId?: unknown; seatNumber?: unknown };
    const tableId = body.tableId === null || body.tableId === undefined ? null : Number(body.tableId);
    const seatNumber = body.seatNumber === null || body.seatNumber === undefined || body.seatNumber === ''
      ? null
      : Number(body.seatNumber);
    if (tableId === null) {
      res.json(await repo.assignGuest(guest.id, null, null));
      return;
    }
    const table = await repo.getTable(tableId);
    if (!table) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    const check = checkAssignment(guest, table, seatNumber, await repo.listRsvps());
    if (!check.ok) {
      res.status(409).json({ error: check.error });
      return;
    }
    res.json(await repo.assignGuest(guest.id, tableId, seatNumber));
  }));

  app.post('/api/admin/rsvps/swap', wrap(async (req, res) => {
    const body = (req.body ?? {}) as { aId?: unknown; bId?: unknown };
    const [a, b] = await Promise.all([repo.getRsvp(Number(body.aId)), repo.getRsvp(Number(body.bId))]);
    if (!a || !b) {
      res.status(404).json({ error: 'RSVP not found.' });
      return;
    }
    const check = checkSwap(a, b, await repo.listTables(), await repo.listRsvps());
    if (!check.ok) {
      res.status(409).json({ error: check.error });
      return;
    }
    const swapped = await repo.swapGuests(a.id, b.id);
    res.json(swapped ? { a: swapped[0], b: swapped[1] } : { error: 'RSVP not found.' });
  }));

  app.post('/api/admin/rsvps/:id/checkin', wrap(async (req, res) => {
    const checkedIn = (req.body as { checkedIn?: unknown })?.checkedIn !== false;
    const updated = await repo.setCheckedIn(Number(req.params.id), checkedIn);
    if (!updated) { res.status(404).json({ error: 'RSVP not found.' }); return; }
    res.json(updated);
  }));

  // ---- Admin invites (personalized links / not-replied list) ----
  app.get('/api/admin/invites', wrap(async (_req, res) => {
    res.json((await repo.listInvites()).map(withToken));
  }));
  app.post('/api/admin/invites/import', wrap(async (req, res) => {
    const rows = (req.body as { rows?: unknown })?.rows;
    if (!Array.isArray(rows) || rows.length === 0 || rows.length > 500) {
      res.status(400).json({ error: 'Send between 1 and 500 invite rows.' });
      return;
    }
    const inputs = [];
    for (const row of rows) {
      const r = validateInvite(row);
      if (!r.ok) { res.status(400).json({ error: r.error }); return; }
      inputs.push(r.value);
    }
    res.status(201).json({ imported: (await repo.importInvites(inputs)).length });
  }));
  app.post('/api/admin/invites', wrap(async (req, res) => {
    const r = validateInvite(req.body);
    if (!r.ok) { res.status(400).json({ error: r.error }); return; }
    res.status(201).json(withToken(await repo.createInvite(r.value)));
  }));
  app.put('/api/admin/invites/:id', wrap(async (req, res) => {
    const r = validateInvite(req.body);
    if (!r.ok) { res.status(400).json({ error: r.error }); return; }
    const updated = await repo.updateInvite(Number(req.params.id), r.value);
    if (!updated) { res.status(404).json({ error: 'Invite not found.' }); return; }
    res.json(withToken(updated));
  }));
  app.delete('/api/admin/invites/:id', wrap(async (req, res) => {
    const ok = await repo.deleteInvite(Number(req.params.id));
    res.status(ok ? 204 : 404).end();
  }));

  // ---- Admin tables ----
  app.get('/api/admin/tables', wrap(async (_req, res) => {
    const [tables, rsvps] = await Promise.all([repo.listTables(), repo.listRsvps()]);
    res.json(tables.map((t) => ({
      ...t,
      occupied: tableOccupancy(t.id, rsvps),
      guests: rsvps.filter((r) => r.tableId === t.id),
    })));
  }));

  const parseTable = (body: unknown) => {
    const b = (body ?? {}) as { name?: unknown; capacity?: unknown };
    const name = typeof b.name === 'string' ? b.name.trim().slice(0, 80) : '';
    const capacity = Number(b.capacity);
    if (!name) return { error: 'Table name is required.' };
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100) {
      return { error: 'Capacity must be a whole number between 1 and 100.' };
    }
    return { name, capacity };
  };

  app.post('/api/admin/tables', wrap(async (req, res) => {
    const parsed = parseTable(req.body);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    res.status(201).json(await repo.createTable(parsed.name, parsed.capacity));
  }));

  app.put('/api/admin/tables/:id', wrap(async (req, res) => {
    const parsed = parseTable(req.body);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const occupied = tableOccupancy(Number(req.params.id), await repo.listRsvps());
    if (parsed.capacity < occupied) {
      res.status(409).json({ error: `Capacity cannot be below the ${occupied} seat(s) already assigned.` });
      return;
    }
    const updated = await repo.updateTable(Number(req.params.id), parsed.name, parsed.capacity);
    if (!updated) {
      res.status(404).json({ error: 'Table not found.' });
      return;
    }
    res.json(updated);
  }));

  app.delete('/api/admin/tables/:id', wrap(async (req, res) => {
    const ok = await repo.deleteTable(Number(req.params.id));
    res.status(ok ? 204 : 404).end();
  }));


  // ---- Admin content (gallery / rundown / story / FAQ) ----
  const contentRoutes = <T,>(
    pathName: string,
    validate: (body: unknown) => { ok: true; value: T } | { ok: false; error: string },
    list: () => Promise<unknown[]>,
    create: (input: T) => Promise<unknown>,
    update: (id: number, input: T) => Promise<unknown>,
    remove: (id: number) => Promise<boolean>,
  ) => {
    app.get(`/api/admin/${pathName}`, wrap(async (_req, res) => {
      res.json(await list());
    }));
    app.post(`/api/admin/${pathName}`, wrap(async (req, res) => {
      const result = validate(req.body);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.status(201).json(await create(result.value));
    }));
    app.put(`/api/admin/${pathName}/:id`, wrap(async (req, res) => {
      const result = validate(req.body);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      const updated = await update(Number(req.params.id), result.value);
      if (!updated) {
        res.status(404).json({ error: 'Item not found.' });
        return;
      }
      res.json(updated);
    }));
    app.delete(`/api/admin/${pathName}/:id`, wrap(async (req, res) => {
      const ok = await remove(Number(req.params.id));
      res.status(ok ? 204 : 404).end();
    }));
  };

  contentRoutes('gallery', validateGallery,
    () => repo.listGallery(), (i) => repo.createGallery(i),
    (id, i) => repo.updateGallery(id, i), (id) => repo.deleteGallery(id));
  contentRoutes('rundown', validateRundown,
    () => repo.listRundown(), (i) => repo.createRundown(i),
    (id, i) => repo.updateRundown(id, i), (id) => repo.deleteRundown(id));
  contentRoutes('story', validateStory,
    () => repo.listStory(), (i) => repo.createStory(i),
    (id, i) => repo.updateStory(id, i), (id) => repo.deleteStory(id));
  contentRoutes('faqs', validateFaq,
    () => repo.listFaqs(), (i) => repo.createFaq(i),
    (id, i) => repo.updateFaq(id, i), (id) => repo.deleteFaq(id));

  // ---- Admin wishes moderation ----
  app.get('/api/admin/wishes', wrap(async (_req, res) => {
    res.json(await repo.listWishes());
  }));

  app.put('/api/admin/wishes/:id', wrap(async (req, res) => {
    const visible = (req.body as { visible?: unknown })?.visible !== false;
    const updated = await repo.setWishVisible(Number(req.params.id), visible);
    if (!updated) {
      res.status(404).json({ error: 'Wish not found.' });
      return;
    }
    res.json(updated);
  }));

  app.delete('/api/admin/wishes/:id', wrap(async (req, res) => {
    const ok = await repo.deleteWish(Number(req.params.id));
    res.status(ok ? 204 : 404).end();
  }));

  app.get('/api/admin/export.csv', wrap(async (_req, res) => {
    const [rsvps, tables] = await Promise.all([repo.listRsvps(), repo.listTables()]);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="guest-list.csv"');
    res.send(toCsv(rsvps, tables));
  }));

  // ---- Serve built client (single-service deploy) ----
  const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong.' });
  });

  return app;
}
