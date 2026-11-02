// Isolated in-memory PostgreSQL/pgvector. Never connects to the application database.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
const require = createRequire(import.meta.url);
const { reindex } = require('../backend/dist/reindex.js');
const database = await PGlite.create({ extensions: { vector } });
const sql = { query: async (text,params) => (await database.query(text,params)).rows };
const identity = 'bedrock:amazon.titan-embed-text-v2:0';
let checks = 0;
try {
 await database.exec(`CREATE EXTENSION vector;
  CREATE TABLE app_settings (key text PRIMARY KEY,value text NOT NULL);
  CREATE TABLE document_chunks (id integer PRIMARY KEY,document_id integer,chunk_index integer,content text,embedding vector(256));
  CREATE TABLE ai_jobs (status text);
  INSERT INTO app_settings VALUES ('embedding_identity','demo:hash-v1'),('embedding_dimensions','256');
  INSERT INTO document_chunks VALUES (1,1,0,'first',array_fill(0.1::real,ARRAY[256])::vector),(2,1,1,'second',array_fill(0.2::real,ARRAY[256])::vector);`);
 const snapshot = async () => ({ settings:await sql.query('SELECT * FROM app_settings ORDER BY key'), chunks:await sql.query('SELECT id,content,embedding::text FROM document_chunks ORDER BY id') });
 const before = await snapshot();
 async function scenario(run) {
  await database.exec('BEGIN');
  try { await run(); checks++; } finally { await database.exec('ROLLBACK'); }
  assert.deepEqual(await snapshot(),before,'Rollback restores vectors, text and provider identity together');
 }
 await scenario(async()=>{
  assert.equal(await reindex(sql,async()=>Array(256).fill(0.3),identity,256),2);
  assert.equal((await sql.query("SELECT value FROM app_settings WHERE key='embedding_identity'"))[0].value,identity);
  assert.deepEqual((await snapshot()).chunks.map(c=>[c.id,c.content]),[[1,'first'],[2,'second']]);
 });
 await scenario(async()=>{
  let calls=0;
  await assert.rejects(reindex(sql,async()=>{if(++calls===2)throw new Error('provider failed');return Array(256).fill(0.4);},identity,256),/provider failed/);
  assert.equal(calls,2);
 });
 await scenario(async()=>{
  let called=false;
  await assert.rejects(reindex(sql,async()=>{called=true;return [];},identity,1024),/dimensions/);
  assert.equal(called,false);
 });
 for (const status of ['pending','running']) await scenario(async()=>{
  await sql.query('INSERT INTO ai_jobs VALUES ($1)',[status]);
  await assert.rejects(reindex(sql,async()=>{throw new Error('must not call model');},identity,256),/Drain/);
 });
 for (const invalid of [Array(256).fill(0),Array(255).fill(1),Array(256).fill(NaN)]) await scenario(async()=>{
  await assert.rejects(reindex(sql,async()=>invalid,identity,256),/Invalid replacement/);
 });
 console.log(`PASS: ${checks} isolated PostgreSQL/pgvector reindex regression checks`);
} finally { await database.close(); }
