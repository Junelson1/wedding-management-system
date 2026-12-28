import { createApp } from './app.js';
import { createPool } from './db/pool.js';
import { PgRepo } from './repo.js';

const port = Number(process.env.PORT || 3000);
const adminPassword = process.env.ADMIN_PASSWORD || '';
const jwtSecret = process.env.JWT_SECRET || '';
if (!adminPassword) console.warn('WARNING: ADMIN_PASSWORD is not set — admin login is disabled.');
if (!jwtSecret) console.warn('WARNING: JWT_SECRET is not set — set a long random string.');

const app = createApp(new PgRepo(createPool()), {
  adminPassword,
  jwtSecret: jwtSecret || 'dev-only-secret',
});

app.listen(port, () => {
  console.log(`Wedding management system listening on port ${port}`);
});
