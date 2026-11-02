import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { ObjectStorage, readStorageSettings } from './object-storage';

async function checkStorage() {
  if (process.argv.includes('--help')) {
    console.log('storage:check: upload, read, signed download, then delete one newly created courses/healthchecks/<uuid>.txt object. Configure STORAGE_PROVIDER=s3 with S3_DOCS_BUCKET/AWS_REGION (or a previous remote provider) in backend/.env or the host environment. Secrets and signed URLs are never printed.');
    return;
  }
  const settings = readStorageSettings();
  if (settings.provider === 'local') throw new Error('Set STORAGE_PROVIDER=supabase, r2 or s3 before running the remote storage check');
  const storage = new ObjectStorage(settings);
  const key = `courses/healthchecks/${randomUUID()}.txt`;
  const payload = Buffer.from(`Smart LMS storage check ${randomUUID()}`, 'utf8');
  let uploaded = false;
  try {
    await storage.put(key, payload, 'text/plain; charset=utf-8', 'storage-check.txt');
    uploaded = true;
    if (!(await storage.get(key)).equals(payload)) throw new Error('Object read-back did not match the uploaded content');
    const url = await storage.downloadUrl(key, 'storage-check.txt');
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok || !Buffer.from(await response.arrayBuffer()).equals(payload)) throw new Error('Signed download verification failed');
    console.log('PASS: upload, authenticated read and signed download');
  } finally {
    if (uploaded) {
      try { await storage.remove(key); console.log('PASS: temporary check object removed'); }
      catch { throw new Error(`Could not clean up the temporary object ${key}; remove this check object from your bucket`); }
    }
  }
}

checkStorage().catch((error: unknown) => {
  // Avoid printing SDK error objects, headers, credentials or presigned query strings.
  const name = error instanceof Error ? error.name : 'StorageError';
  const safeMessage = error instanceof Error && !error.message.includes('http') && !error.message.includes('X-Amz-') ? error.message : 'Remote storage check failed; verify endpoint, credentials and bucket permissions';
  console.error(`${name}: ${safeMessage}`);
  process.exitCode = 1;
});
