type Sql = { query: (query: string, params?: any[]) => Promise<any> };

// Demo vectors always use hash-v1, regardless of an unused model environment variable.
export function embeddingIdentity(provider: string, model?: string): string {
 return `${provider}:${provider === 'demo' ? 'hash-v1' : model?.trim() || 'hash-v1'}`;
}

// Run inside a transaction before starting HTTP handlers or background workers.
export async function ensureEmbeddingState(sql: Sql, provider: string, model: string | undefined, dimensions: number) {
 await sql.query('LOCK TABLE app_settings, document_chunks, ai_jobs IN SHARE ROW EXCLUSIVE MODE');
 const values = Object.fromEntries((await sql.query('SELECT key,value FROM app_settings')).map((s: any) => [s.key, s.value]));
 const desired = embeddingIdentity(provider, model);
 const stored = String(values.embedding_identity || 'missing');
 const sameDimensions = Number(values.embedding_dimensions) === dimensions;
 if (sameDimensions && stored === desired) return;

 // Legacy demo identities could include an arbitrary, unused EMBEDDING_MODEL_ID.
 // Their vectors are compatible; no documents or vectors need to change.
 const sameDemo = sameDimensions && provider === 'demo' && stored.startsWith('demo:');
 if (!sameDemo) {
  const [counts] = await sql.query(`SELECT
   (SELECT count(*)::int FROM document_chunks) AS chunks,
   (SELECT count(*)::int FROM ai_jobs WHERE status IN ('pending','running')) AS active_jobs`);
  if (!sameDimensions || counts.chunks > 0 || counts.active_jobs > 0) {
   throw new Error(`Embedding configuration mismatch: database=${stored} (${values.embedding_dimensions} dimensions); requested=${desired} (${dimensions} dimensions); chunks=${counts.chunks}; active_jobs=${counts.active_jobs}. Restore the database provider/model/dimensions, or run embeddings:reindex with API/workers stopped before switching. No vectors were changed.`);
  }
 }
 // With no vectors and no queued/running work, only metadata needs to change.
 // A dimension change still needs an explicit schema migration, even on an empty index.
 await sql.query('UPDATE app_settings SET value=$1 WHERE key=$2', [desired, 'embedding_identity']);
}
