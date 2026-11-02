import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { db } from './db';
import { ObjectStorage, readStorageSettings } from './object-storage';
import { copyVerified } from './storage-copy';

async function main() {
 if (process.argv.includes('--help')) {
  console.log('storage:migrate: dry-run by default. --apply copies all referenced documents to S3, verifies SHA-256, and keeps source files and database records. Set target S3_DOCS_BUCKET/AWS_REGION and source SOURCE_STORAGE_PROVIDER with SOURCE_SUPABASE_*, SOURCE_R2_*, SOURCE_S3_DOCS_BUCKET or SOURCE_UPLOAD_DIR. Stop writes during final copy.');
  return;
 }
 const target = readStorageSettings({ ...process.env, STORAGE_PROVIDER: 's3' });
 const sourceEnv: NodeJS.ProcessEnv = {};
 for (const [key,value] of Object.entries(process.env)) if (key.startsWith('SOURCE_')) sourceEnv[key.slice(7)] = value;
 if (!sourceEnv.STORAGE_PROVIDER) throw new Error('SOURCE_STORAGE_PROVIDER is required');
 const settings = readStorageSettings(sourceEnv);
 if (settings.provider === 's3' && settings.bucket === target.bucket) throw new Error('Source and destination S3 buckets must differ');
 const localRoot = resolve(sourceEnv.UPLOAD_DIR || './uploads');
 if (settings.provider === 'local' && !sourceEnv.UPLOAD_DIR) throw new Error('SOURCE_UPLOAD_DIR is required for local source');
 const source = settings.provider === 'local' ? { get: (key: string) => {
  const path = resolve(localRoot, key);
  if (!path.startsWith(localRoot + sep)) throw new Error('Invalid source storage key');
  return readFile(path);
 } } : new ObjectStorage(settings);
 const destination = new ObjectStorage(target);
 await db.initialize();
 try {
  const documents: {storage_key:string; mime_type:string; filename:string}[] = await db.query('SELECT DISTINCT storage_key,mime_type,filename FROM documents ORDER BY storage_key');
  if (documents.some(d => !/^courses\/[a-f0-9-]+\/[a-f0-9-]+\.(pdf|docx|txt)$/.test(d.storage_key))) throw new Error('Unexpected document storage key; review source records before copying');
  console.log(`Plan: ${documents.length} referenced documents, ${settings.provider} -> S3. Database and source remain unchanged.`);
  if (!process.argv.includes('--apply')) { console.log('Dry-run complete. Use --apply to copy and verify.'); return; }
  let copied = 0;
  for (const [index,document] of documents.entries()) {
   if (await copyVerified(source,destination,document.storage_key,document.mime_type,document.filename) === 'copied') copied++;
   console.log(`Verified ${index + 1}/${documents.length}`);
  }
  console.log(`PASS: ${copied} copied; ${documents.length - copied} already identical. All referenced documents verified.`);
 } finally { await db.destroy(); }
}
main().catch(() => { console.error('Storage migration failed. Verify source settings, database access and S3 permissions; rerun to resume. No source objects were deleted.'); process.exitCode = 1; });
