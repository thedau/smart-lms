import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,readdir,lstat,readFile,writeFile,copyFile,realpath} from 'node:fs/promises';
import {resolve,relative,join,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import pg from '../backend/node_modules/pg/lib/index.js';

const digest=async path=>{const hash=createHash('sha256');for await(const chunk of createReadStream(path))hash.update(chunk);return hash.digest('hex');};
async function files(root,prefix=''){const out=[];for(const entry of await readdir(join(root,prefix),{withFileTypes:true})){const name=join(prefix,entry.name),path=join(root,name),stat=await lstat(path);if(stat.isSymbolicLink())throw Error('Backups cannot contain symbolic links');if(stat.isDirectory())out.push(...await files(root,name));else if(stat.isFile())out.push(name);else throw Error('Unsupported backup file');}return out;}
function pgEnv(url){const u=new URL(url);if(!['postgresql:','postgres:'].includes(u.protocol))throw Error('Expected PostgreSQL URL');const env={...process.env,PGHOST:u.hostname,PGPORT:u.port||'5432',PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGDATABASE:decodeURIComponent(u.pathname.slice(1))};for(const [k,v] of u.searchParams){if(k==='sslmode')env.PGSSLMODE=v;else throw Error('Unsupported backup connection option: '+k);}return env;}
function run(program,args,url,pgBin){return new Promise((done,fail)=>{const child=spawn(pgBin?join(pgBin,program+(process.platform==='win32'?'.exe':'')):program,args,{env:pgEnv(url),windowsHide:true,stdio:['ignore','ignore','pipe']});let detail='';child.stderr.on('data',c=>{detail+=c;});child.on('error',fail);child.on('exit',code=>code===0?done():fail(Error(`${program} failed (${code}): ${detail.replaceAll(new URL(url).password,'[redacted]')}`)));});}
function within(root,name){if(!name||name.includes('\\')||isAbsolute(name)||name.split('/').some(p=>!p||p==='..'||p==='.'))throw Error('Invalid manifest path');const path=resolve(root,name),rel=relative(root,path);if(rel.startsWith('..')||isAbsolute(rel))throw Error('Backup path escapes bundle');return path;}
export async function createBackup({url,uploads,destination,pgBin,maintenance}){
 if(!maintenance)throw Error('Pause all application writes and workers before backing up database and files; pass --maintenance only after doing so');
 const source=await realpath(uploads),target=resolve(destination);if(target===source||!relative(source,target).startsWith('..'))throw Error('Backup must be outside uploads');
 await mkdir(target,{recursive:false,mode:0o700});await mkdir(join(target,'uploads'),{mode:0o700});
 await run('pg_dump',['--format=custom','--no-owner','--no-acl','--file',join(target,'database.dump')],url,pgBin);
 const entries=[];for(const name of await files(source)){const normalized=name.replaceAll('\\','/'),to=within(join(target,'uploads'),normalized);await mkdir(resolve(to,'..'),{recursive:true});await copyFile(join(source,name),to);entries.push({path:normalized,sha256:await digest(to),size:(await lstat(to)).size});}
 const manifest={format:1,created_at:new Date().toISOString(),database_sha256:await digest(join(target,'database.dump')),files:entries};await writeFile(join(target,'manifest.json'),JSON.stringify(manifest,null,2),{mode:0o600});return manifest;
}
export async function restoreBackup({url,bundle,uploads,pgBin}){
 const root=await realpath(bundle),manifest=JSON.parse(await readFile(join(root,'manifest.json'),'utf8'));
 if(manifest.format!==1||!Array.isArray(manifest.files))throw Error('Unsupported backup manifest');
 if((await lstat(join(root,'database.dump'))).isSymbolicLink()||await digest(join(root,'database.dump'))!==manifest.database_sha256)throw Error('Database checksum mismatch');
 const seen=new Set();for(const item of manifest.files){const from=within(join(root,'uploads'),item.path);if(seen.has(item.path))throw Error('Duplicate backup path');seen.add(item.path);if((await realpath(from))!==from||(await lstat(from)).size!==item.size||await digest(from)!==item.sha256)throw Error('Upload checksum or path mismatch');}
 const dest=resolve(uploads);await mkdir(dest,{recursive:true});if(await realpath(dest)!==dest)throw Error('Restore destination cannot contain symbolic links');if((await readdir(dest)).length)throw Error('Restore uploads directory must be empty');
 const client=new pg.Client({connectionString:url});await client.connect();try{const result=await client.query("SELECT count(*)::int AS count FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND c.relkind IN ('r','p','v','m','S')");if(result.rows[0].count)throw Error('Restore database must be empty; existing data will never be overwritten');}finally{await client.end();}
 await run('pg_restore',['--exit-on-error','--single-transaction','--no-owner','--no-acl','--dbname',decodeURIComponent(new URL(url).pathname.slice(1)),join(root,'database.dump')],url,pgBin);
 // pg_restore needs the archive path, not stdin (stdin is deliberately unavailable).
 for(const item of manifest.files){const to=within(dest,item.path);await mkdir(resolve(to,'..'),{recursive:true});await copyFile(within(join(root,'uploads'),item.path),to);}
 return manifest;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [command,bundle,uploads]=process.argv.slice(2);if(!['create','restore'].includes(command)||!bundle||!uploads||!process.env.DATABASE_URL)throw Error('Usage: DATABASE_URL=... node scripts/backup.mjs create|restore BUNDLE UPLOADS [--maintenance]. PG_BIN can select PostgreSQL tools.');
 const options={url:process.env.DATABASE_URL,uploads,pgBin:process.env.PG_BIN,maintenance:process.argv.includes('--maintenance')};
 const result=command==='create'?await createBackup({...options,destination:bundle}):await restoreBackup({...options,bundle});console.log(JSON.stringify({event:command==='create'?'backup_complete':'restore_complete',files:result.files.length}));
}
