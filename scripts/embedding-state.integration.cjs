// Uses connection-local temporary tables; never reads or changes application records.
const assert = require('node:assert/strict');
const { Client } = require('../backend/node_modules/pg');
const { ensureEmbeddingState } = require('../backend/dist/embedding-state');

async function verify(sql) {
 await sql.query('BEGIN');
 try {
  await sql.query(`CREATE TEMP TABLE app_settings (key text PRIMARY KEY, value text NOT NULL);
   CREATE TEMP TABLE document_chunks (id integer PRIMARY KEY, embedding vector(1024));
   CREATE TEMP TABLE ai_jobs (status text NOT NULL)`);
  await sql.query("INSERT INTO app_settings VALUES ('embedding_identity','demo:legacy-model'),('embedding_dimensions','1024')");
  const identity = async () => (await sql.query("SELECT value FROM app_settings WHERE key='embedding_identity'"))[0].value;
  const chunk = () => sql.query('INSERT INTO document_chunks VALUES (1,array_fill(0.1::real,ARRAY[1024])::vector)');
  let checks = 0;
  async function scenario(run) {
   await sql.query('SAVEPOINT scenario');
   try { await run(); checks++; } finally { await sql.query('ROLLBACK TO SAVEPOINT scenario'); }
  }
  await scenario(async () => {
   await chunk();
   const before = await sql.query('SELECT embedding::text AS embedding FROM document_chunks');
   await ensureEmbeddingState(sql,'demo','gemini-embedding-2',1024);
   assert.equal(await identity(),'demo:hash-v1');
   assert.deepEqual(await sql.query('SELECT embedding::text AS embedding FROM document_chunks'),before);
  });
  await scenario(async () => {
   await ensureEmbeddingState(sql,'gemini','gemini-embedding-2',1024);
   assert.equal(await identity(),'gemini:gemini-embedding-2');
   await ensureEmbeddingState(sql,'gemini','gemini-embedding-2',1024);
   assert.equal(await identity(),'gemini:gemini-embedding-2');
  });
  await scenario(async () => {
   await chunk();
   await assert.rejects(ensureEmbeddingState(sql,'gemini','gemini-embedding-2',1024), /database=demo:legacy-model.*requested=gemini:gemini-embedding-2.*chunks=1/);
   assert.equal(await identity(),'demo:legacy-model');
   assert.equal((await sql.query('SELECT count(*)::int AS n FROM document_chunks'))[0].n,1);
  });
  for (const status of ['pending','running']) await scenario(async () => {
   await sql.query('INSERT INTO ai_jobs VALUES ($1)',[status]);
   await assert.rejects(ensureEmbeddingState(sql,'gemini','gemini-embedding-2',1024),/active_jobs=1/);
   assert.equal(await identity(),'demo:legacy-model');
  });
  await scenario(async () => {
   await assert.rejects(ensureEmbeddingState(sql,'gemini','gemini-embedding-2',768),/dimensions/);
   assert.equal(await identity(),'demo:legacy-model');
  });
  console.log(`PASS: ${checks} embedding configuration database regression checks`);
 } finally { await sql.query('ROLLBACK'); }
}

module.exports = { verify };
if (require.main === module) {
 const client = new Client({ connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false });
 (async () => {
  await client.connect();
  try { await verify({ query: async (text, params) => (await client.query(text, params)).rows }); }
  finally { await client.end(); }
 })().catch(error => { console.error(error); process.exitCode = 1; });
}
