import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export async function startDatabase() {
  const directory = fileURLToPath(new URL('../.data/postgres', import.meta.url));
  await mkdir(directory, { recursive: true });
  const db = await PGlite.create(directory, { extensions: { vector } });
  const port = Number(process.env.LOCAL_DB_PORT || 55432);
  const server = new PGLiteSocketServer({ db, host: '127.0.0.1', port });
  await server.start();
  return { url: `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`, close: async () => { await server.stop(); await db.close(); } };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const database = await startDatabase();
  // The vector loader above is retained only to open databases from older releases.
  console.log('PostgreSQL WASM local: 127.0.0.1:55432. Chỉ dùng phát triển.');
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await database.close(); process.exit(0); });
}
