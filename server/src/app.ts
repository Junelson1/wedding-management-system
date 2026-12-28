import express, { type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Repo, Settings } from './types.js';
import { checkAssignment, tableOccupancy, toCsv, validateRsvp } from './validate.js';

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

  // ---- Public ----
  app.get('/api/config', wrap(async (_req, res) => {
    res.json(await repo.getSettings());
  }));

  app.post('/api/rsvps', wrap(async (req, res) => {
    const result = validateRsvp(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const rsvp = await repo.createRsvp(result.value);
    res.status(201).json({ id: rsvp.id, attending: rsvp.attending });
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
      venue: clean(b.venue, 200),
      rsvpDeadline: clean(b.rsvpDeadline, 40),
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
