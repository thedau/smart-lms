import { createHash } from 'node:crypto';

type Store = { get(key: string): Promise<Buffer>; put(key: string, body: Buffer, type: string, filename: string, ifAbsent?: boolean): Promise<void> };
const digest = (body: Buffer) => createHash('sha256').update(body).digest('hex');

// Idempotent: an existing different object is an error, never an overwrite.
export async function copyVerified(source: Pick<Store,'get'>, target: Store, key: string, mime: string, filename: string) {
 const body = await source.get(key);
 let existing: Buffer | undefined;
 try { existing = await target.get(key); }
 catch (error) { if (!['NoSuchKey','NotFound'].includes((error as Error).name)) throw error; }
 if (existing) {
  if (digest(existing) !== digest(body)) throw new Error('Destination object conflicts with source; no overwrite performed');
  return 'verified';
 }
 await target.put(key, body, mime, filename, true);
 if (digest(await target.get(key)) !== digest(body)) throw new Error('Destination checksum mismatch after copy');
 return 'copied';
}
