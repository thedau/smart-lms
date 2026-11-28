import { createHash } from 'node:crypto';
import type {Sql} from './db';

export async function migrationFiles(sql:Sql){
 const rows:{storage_key:string;mime_type:string|null;filename:string}[]=await sql.query(`SELECT storage_key,mime_type,filename FROM documents
 UNION ALL SELECT storage_key,NULL::text AS mime_type,filename FROM assignment_files ORDER BY storage_key`);
 const files=new Map<string,{storage_key:string;mime_type:string;filename:string}>();
 for(const row of rows){
  if(!/^courses\/[a-f0-9-]+\/[a-f0-9-]+\.(pdf|docx|txt)$/.test(row.storage_key))throw Error('Unexpected storage key; review source records before copying');
  const type=row.storage_key.endsWith('.pdf')?'application/pdf':row.storage_key.endsWith('.docx')?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'text/plain; charset=utf-8';
  if(!files.has(row.storage_key))files.set(row.storage_key,{...row,mime_type:row.mime_type||type});
 }
 return [...files.values()];
}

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
