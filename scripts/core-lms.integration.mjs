import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,rm} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
const workspace=resolve('.data');await mkdir(workspace,{recursive:true});const uploads=await mkdtemp(resolve(workspace,'core-lms-test-'));
process.env.UPLOAD_DIR=uploads;process.env.STORAGE_PROVIDER='local';
// Obsolete provider settings must not affect normal LMS startup or processing.
process.env.LLM_PROVIDER='retired';process.env.EMBEDDING_PROVIDER='retired';process.env.AI_DAILY_LIMIT_PER_USER='0';process.env.JWT_SECRET='test-only-core-lms-secret-at-least-32-characters';
const require=createRequire(import.meta.url),{db}=require('../backend/dist/db.js'),{validateConfig}=require('../backend/dist/config.js'),{DocumentsController}=require('../backend/dist/documents.controller.js'),{DocumentWorker,createDocumentJob}=require('../backend/dist/document-jobs.js'),{storeUpload}=require('../backend/dist/storage.js');
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++;},ok=v=>{assert.ok(v);checks++;},reject=async(fn,status)=>{await assert.rejects(fn,e=>e.getStatus?.()===status);checks++;};
validateConfig();checks++;
// Fresh PostgreSQL needs no extension. Legacy vector support below is upgrade-only.
const fresh=await PGlite.create();try{for(const M of db.options.migrations)await new M().up({query:(t,p)=>p?fresh.query(t,p).then(r=>r.rows):fresh.exec(t)});eq((await fresh.query("SELECT extname FROM pg_extension WHERE extname='vector'")).rows,[]);eq((await fresh.query("SELECT data_type,is_nullable FROM information_schema.columns WHERE table_name='document_chunks' AND column_name='embedding'")).rows,[{data_type:'ARRAY',is_nullable:'YES'}]);}finally{await fresh.close();}
const database=await PGlite.create({extensions:{vector}}),q=async(t,p)=>(await database.query(t,p)).rows;
db.query=q;db.transaction=(...args)=>database.transaction(tx=>args.at(-1)({query:async(t,p)=>(await tx.query(t,p)).rows}));
const teacher={id:randomUUID(),role:'teacher',email:'teacher@test.local',full_name:'Giảng viên'},student={id:randomUUID(),role:'student',email:'student@test.local',full_name:'Sinh viên'},outsider={id:randomUUID(),role:'teacher',email:'other@test.local',full_name:'Giảng viên khác'},admin={id:randomUUID(),role:'admin',email:'admin@test.local',full_name:'Quản trị'},cid=randomUUID();
const api=new DocumentsController(),worker=new DocumentWorker(),req=user=>({user});
try{
 const migrations=db.options.migrations,upgradeAt=migrations.findIndex(M=>M.name==='CoreLms1795651200000');assert.ok(upgradeAt>0);for(const M of migrations.slice(0,upgradeAt))await new M().up({query:(t,p)=>p?q(t,p):database.exec(t)});
 await database.exec('CREATE EXTENSION vector; ALTER TABLE document_chunks ALTER COLUMN embedding TYPE vector(3) USING NULL; ALTER TABLE document_chunks ALTER COLUMN embedding SET NOT NULL; CREATE INDEX idx_chunks_embedding ON document_chunks USING hnsw(embedding vector_cosine_ops);');
 for(const u of [teacher,student,outsider,admin])await q("INSERT INTO users(id,email,full_name,role,password_hash) VALUES($1,$2,$3,$4,'unused')",[u.id,u.email,u.full_name,u.role]);
 await q("INSERT INTO courses(id,teacher_id,title) VALUES($1,$2,'Chuyển đổi LMS')",[cid,teacher.id]);await q('INSERT INTO enrollments(course_id,student_id) VALUES($1,$2)',[cid,student.id]);
 const content='Nội dung tài liệu có thể đọc, tải và dùng để ôn tập. '.repeat(100),stored=await storeUpload(cid,{originalname:'bai-hoc.txt',buffer:Buffer.from(content)});
 const doc=(await q("INSERT INTO documents(course_id,filename,storage_key,mime_type,status) VALUES($1,$2,$3,'text/plain','processing') RETURNING id",[cid,stored.filename,stored.key]))[0];
 await q("INSERT INTO document_chunks(document_id,chunk_index,content,embedding) VALUES($1,0,'Nội dung cũ','[1,2,3]')",[doc.id]);
 const legacyJob=(await q("INSERT INTO ai_jobs(user_id,course_id,type,payload,status,started_at) VALUES($1,$2,'document',$3,'running',now()) RETURNING id",[teacher.id,cid,JSON.stringify({document_id:doc.id})]))[0];
 const quiz=(await q("INSERT INTO ai_jobs(user_id,course_id,type,status) VALUES($1,$2,'quiz','pending') RETURNING id",[teacher.id,cid]))[0];
 const question=(await q("INSERT INTO questions(course_id,type,topic,content,rubric,status,ai_generated) VALUES($1,'essay','Kỹ năng','Trình bày nội dung','Đúng ý','approved',true) RETURNING *",[cid]))[0];
 const exam=(await q("INSERT INTO exams(course_id,title,duration_min,open_at,close_at) VALUES($1,'Đề cũ',30,now(),now()+interval '1 day') RETURNING id",[cid]))[0];
 const submission=(await q("INSERT INTO submissions(exam_id,student_id,status,deadline_at,max_score,total_score,snapshot) VALUES($1,$2,'graded',now(),10,8,$3) RETURNING *",[exam.id,student.id,JSON.stringify([{...question,points:10}])]))[0];
 const answer=(await q("INSERT INTO answers(submission_id,question_id,score,feedback,graded_by,ai_suggestion) VALUES($1,$2,8,'Nhận xét chính thức','teacher',$3) RETURNING *",[submission.id,question.id,JSON.stringify({score:7,feedback:'Lịch sử gợi ý'})]))[0];
 for(const M of migrations.slice(upgradeAt))await new M().up({query:(t,p)=>p?q(t,p):database.exec(t)});
 eq(Object.fromEntries(Object.entries((await q('SELECT * FROM questions WHERE id=$1',[question.id]))[0]).filter(([k])=>k in question)),question);eq(Object.fromEntries(Object.entries((await q('SELECT * FROM submissions WHERE id=$1',[submission.id]))[0]).filter(([k])=>k in submission)),submission);eq(Object.fromEntries(Object.entries((await q('SELECT * FROM answers WHERE id=$1',[answer.id]))[0]).filter(([k])=>k in answer)),answer);
 eq((await q('SELECT embedding FROM document_chunks WHERE document_id=$1',[doc.id]))[0].embedding,[1,2,3]);eq((await q('SELECT status FROM ai_jobs WHERE id=$1',[quiz.id]))[0].status,'failed');
 eq((await q('SELECT status,started_at FROM document_jobs WHERE id=$1',[legacyJob.id]))[0],{status:'pending',started_at:null});
 eq((await api.job(req(teacher),legacyJob.id)).document_id,doc.id);await reject(()=>api.job(req(student),legacyJob.id),403);await reject(()=>api.job(req(outsider),legacyJob.id),403);eq((await api.job(req(admin),legacyJob.id)).id,legacyJob.id);
 await assert.rejects(()=>createDocumentJob(teacher,cid,doc.id),/duplicate key/);checks++;
 // Occupied shared slots defer work; no second processing job is started.
 await q("UPDATE heavy_slots SET lease_id=$1,expires_at=now()+interval '1 minute' WHERE kind='document'",[randomUUID()]);await worker.tick();eq((await api.job(req(teacher),legacyJob.id)).status,'pending');
 await q("UPDATE heavy_slots SET lease_id=NULL,expires_at=NULL WHERE kind='document'");await worker.tick();const done=await api.job(req(teacher),legacyJob.id);eq(done.status,'done');ok(done.result.chunk_count>1);eq((await api.study(req(student),doc.id)).text,content.trim());
 ok((await q('SELECT embedding FROM document_chunks WHERE document_id=$1',[doc.id])).every(c=>c.embedding===null));eq((await q("SELECT count(*)::int n FROM heavy_slots WHERE kind='document' AND lease_id IS NOT NULL"))[0].n,0);
 await reject(()=>api.study(req(outsider),doc.id),403);await reject(()=>api.retryDocument(req(teacher),doc.id),409);
 const badStored=await storeUpload(cid,{originalname:'short.txt',buffer:Buffer.from('test')}),bad=(await q("INSERT INTO documents(course_id,filename,storage_key,mime_type) VALUES($1,$2,$3,'text/plain') RETURNING id",[cid,badStored.filename,badStored.key]))[0];
 const badJob=await createDocumentJob(teacher,cid,bad.id);await worker.tick();eq((await api.job(req(teacher),badJob.id)).status,'failed');await reject(()=>api.retryDocument(req(student),bad.id),403);
 const retry=await api.retryDocument(req(teacher),bad.id);ok(retry.job_id!==badJob.id);await reject(()=>api.retryDocument(req(teacher),bad.id),409);await worker.tick();eq((await api.job(req(teacher),retry.job_id)).status,'failed');
 await q('DELETE FROM enrollments WHERE course_id=$1 AND student_id=$2',[cid,student.id]);await reject(()=>api.study(req(student),doc.id),403);
 eq((await q("SELECT count(*)::int n FROM ai_jobs WHERE status IN ('pending','running')"))[0].n,0);eq((await q('SELECT score,feedback FROM answers WHERE id=$1',[answer.id]))[0],{score:8,feedback:'Nhận xét chính thức'});
 console.log(`PASS: ${checks} no-AI migration, document processing and data preservation checks`);
}finally{worker.onModuleDestroy();await database.close();if(uploads.startsWith(workspace+sep))await rm(uploads,{recursive:true,force:true});}
