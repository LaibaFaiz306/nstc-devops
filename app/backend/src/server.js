'use strict';

const { createApp } = require('./app');
const { createMemoryRepo } = require('./repo-memory');
const { createPgRepo } = require('./repo-pg');

const PORT = Number(process.env.PORT || 3000);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const VERSION = process.env.APP_VERSION || 'dev';

function buildRepo() {
  if (!process.env.DB_HOST) {
    console.log('DB_HOST not set: using the in-memory store');
    return createMemoryRepo();
  }
  return createPgRepo({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'nstc',
    user: process.env.DB_USER || 'nstc',
    password: process.env.DB_PASSWORD,
  });
}

async function initWithRetry(repo, attempts = 30) {
  for (let i = 1; i <= attempts; i += 1) {
    try {
      await repo.init();
      console.log(`Connected to ${repo.kind} store`);
      return;
    } catch (e) {
      console.log(`Database not ready (attempt ${i}/${attempts}): ${e.message}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Could not connect to the database');
}

async function main() {
  if (!ADMIN_TOKEN) console.warn('ADMIN_TOKEN is not set: the admin API is disabled');
  const repo = buildRepo();
  await initWithRetry(repo);
  const app = createApp({ repo, adminToken: ADMIN_TOKEN, version: VERSION });
  const server = app.listen(PORT, () => console.log(`NSTC API ${VERSION} listening on :${PORT}`));

  const shutdown = () => {
    console.log('Shutting down');
    server.close(() => repo.close().finally(() => process.exit(0)));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
