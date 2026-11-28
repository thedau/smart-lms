import {PGlite} from '@electric-sql/pglite';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),{migrationFiles,copyVerified}=require('../backend/dist/storage-copy.js'),db=await PGlite.create(),query=async(t,p)=>(await db.query(t,p)).rows;let checks=0;
try{
 await db.exec('CREATE TABLE documents(storage_key text,mime_type text,filename text);CREATE TABLE assignment_files(storage_key text,filename text,removed_at timestamptz);');
 const course=randomUUID(),keys=['pdf','docx','txt'].map(ext=>`courses/${course}/${randomUUID()}.${ext}`);
 await query('INSERT INTO documents VALUES($1,$2,$3),($1,$2,$3)',[keys[0],'application/pdf','Bài giảng.pdf']);
 await query('INSERT INTO assignment_files VALUES($1,$2,NULL),($3,$4,now())',[keys[1],'Bài nộp mới.docx',keys[2],'Bài nộp lịch sử.txt']);
 const files=await migrationFiles({query});assert.equal(files.length,3);assert.deepEqual(new Set(files.map(f=>f.storage_key)),new Set(keys));assert.equal(files.find(f=>f.storage_key===keys[2]).mime_type,'text/plain; charset=utf-8');assert.match(files.find(f=>f.storage_key===keys[1]).mime_type,/wordprocessingml/);checks+=4;
 const target=new Map(),source=new Map(keys.map((key,i)=>[key,Buffer.from(`Original file ${i}`)])),reader={get:async key=>source.get(key)},writer={get:async key=>{if(!target.has(key))throw Object.assign(Error('missing'),{name:'NoSuchKey'});return target.get(key);},put:async(key,body,_mime,_name,absent)=>{assert.equal(absent,true);target.set(key,Buffer.from(body));}};
 for(const file of files){assert.equal(await copyVerified(reader,writer,file.storage_key,file.mime_type,file.filename),'copied');assert.deepEqual(target.get(file.storage_key),source.get(file.storage_key));checks+=2;}
 for(const file of files){assert.equal(await copyVerified(reader,writer,file.storage_key,file.mime_type,file.filename),'verified');checks++;}
 assert.equal(source.size,3);checks++;
 target.set(keys[2],Buffer.from('Conflicting historical attachment'));await assert.rejects(copyVerified(reader,writer,keys[2],'text/plain','old.txt'),/conflicts/);checks++;
 await query("INSERT INTO assignment_files VALUES('../escape.txt','bad.txt',NULL)");await assert.rejects(migrationFiles({query}),/Unexpected storage key/);checks++;
 console.log(`PASS: ${checks} storage migration checks: documents, current/historical assignment files, duplicate references, inferred MIME, verified copies, resume, conflict and traversal rejection`);
}finally{await db.close();}
