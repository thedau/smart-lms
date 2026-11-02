import { db } from './db';
import { config, validateConfig } from './config';
import { embed } from './ai.provider';
import { embeddingIdentity } from './embedding-state';

// The caller must stop API/workers. All changes commit together, including identity.
export async function reindex(sql: {query: (query:string, params?:any[])=>Promise<any>}, embedding:(text:string)=>Promise<number[]>, identity:string, dimensions:number) {
 await sql.query('LOCK TABLE app_settings, document_chunks, ai_jobs IN EXCLUSIVE MODE');
 const settings = Object.fromEntries((await sql.query('SELECT key,value FROM app_settings')).map((s:any) => [s.key,s.value]));
 if (Number(settings.embedding_dimensions) !== dimensions) throw new Error('Keep the existing embedding dimensions; dimension changes require a reviewed schema migration');
 const [jobs] = await sql.query("SELECT count(*)::int AS n FROM ai_jobs WHERE status IN ('pending','running')");
 if (jobs.n) throw new Error('Drain pending/running AI jobs before stopping workers and reindexing');
 const chunks = await sql.query('SELECT id,content FROM document_chunks ORDER BY document_id,chunk_index');
 for (const chunk of chunks) {
  const vector = await embedding(chunk.content);
  if (vector.length !== dimensions || vector.some(v=>!Number.isFinite(v)) || !vector.some(v=>v!==0)) throw new Error('Invalid replacement embedding');
  await sql.query('UPDATE document_chunks SET embedding=$1::vector WHERE id=$2',[`[${vector.join(',')}]`,chunk.id]);
 }
 await sql.query('UPDATE app_settings SET value=$1 WHERE key=$2',[identity,'embedding_identity']);
 return chunks.length;
}

async function main() {
 if (process.argv.includes('--help')) { console.log('embeddings:reindex: dry-run by default; --apply calls the configured embedding model and atomically replaces existing vectors/identity. Keep existing dimensions, back up DB, drain jobs and stop API/workers first. Failure rolls back all DB changes; provider calls can still consume quota.'); return; }
 validateConfig();
 await db.initialize();
 try {
  const [count] = await db.query('SELECT count(*)::int AS n FROM document_chunks');
  console.log(`Plan: ${count.n} chunks -> ${config.embedding}/${config.dimensions} dimensions.`);
  if (!process.argv.includes('--apply')) { console.log('Dry-run complete. Stop API/workers, then use --apply.'); return; }
  const updated = await db.transaction(tx => reindex(tx,embed,embeddingIdentity(config.embedding,process.env.EMBEDDING_MODEL_ID),config.dimensions));
  console.log(`PASS: ${updated} embeddings and provider identity committed together.`);
 } finally { await db.destroy(); }
}
if (require.main === module) main().catch(() => { console.error('Reindex failed; database changes rolled back. Check provider access, dimensions and active jobs.'); process.exitCode = 1; });
