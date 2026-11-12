import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import pg from '../backend/node_modules/pg/lib/index.js';
import {createBackup,restoreBackup} from './backup.mjs';
const require=createRequire(import.meta.url),{db}=require('../backend/dist/db.js'),adminUrl=process.env.BACKUP_TEST_ADMIN_URL||process.env.DATABASE_URL;
if(!adminUrl)throw Error('BACKUP_TEST_ADMIN_URL or DATABASE_URL required. This test creates two new, uniquely named databases; it never restores into the configured database.');
const admin=new pg.Client({connectionString:adminUrl}),suffix=randomBytes(6).toString('hex'),sourceName='lms_drill_source_'+suffix,targetName='lms_drill_target_'+suffix;
const urlFor=name=>{const u=new URL(adminUrl);u.pathname='/'+name;return u.toString();};
await mkdir('.data',{recursive:true});const root=await mkdtemp(resolve('.data','backup-drill-')),uploads=join(root,'original'),restored=join(root,'restored'),bundle=join(root,'backup');await mkdir(join(uploads,'courses'),{recursive:true});
const source=new pg.Client({connectionString:urlFor(sourceName)}),target=new pg.Client({connectionString:urlFor(targetName)});let checks=0,sourceCreated=false,targetCreated=false;
try{
 await admin.connect();await admin.query(`CREATE DATABASE ${sourceName}`);sourceCreated=true;await admin.query(`CREATE DATABASE ${targetName}`);targetCreated=true;await source.connect();
 const vector=(await source.query("SELECT 1 FROM pg_available_extensions WHERE name='vector'")).rowCount>0;
 if(!vector&&process.env.BACKUP_TEST_NO_VECTOR!=='true')throw Error('pgvector unavailable. Only native local drills may explicitly set BACKUP_TEST_NO_VECTOR=true; CI requires pgvector.');
 for(const Migration of db.options.migrations)await new Migration().up({query:async(text,params)=>{
  if(!vector)text=text.replace('CREATE EXTENSION IF NOT EXISTS vector;','').replace(/embedding vector\(\d+\)/g,'embedding real[]').replace('CREATE INDEX idx_chunks_embedding ON document_chunks USING hnsw (embedding vector_cosine_ops);','');
  return source.query(text,params);
 }});
 const teacher=randomUUID(),student=randomUUID(),course=randomUUID(),lesson=randomUUID(),doc=randomUUID(),exam=randomUUID(),submission=randomUUID(),answer=randomUUID(),question=randomUUID();
 await source.query("INSERT INTO users(id,email,password_hash,full_name,role) VALUES($1,'teacher@example.test','test-hash','Giảng viên','teacher'),($2,'student@example.test','test-hash','Sinh viên','student')",[teacher,student]);
 await source.query("INSERT INTO courses(id,teacher_id,title) VALUES($1,$2,'Lớp sao lưu')",[course,teacher]);await source.query('INSERT INTO enrollments(course_id,student_id) VALUES($1,$2)',[course,student]);
 await source.query("INSERT INTO lessons(id,course_id,title,topic,content) VALUES($1,$2,'Bài học','Kiến thức','Bài giảng cần phục hồi')",[lesson,course]);await source.query('INSERT INTO lesson_progress(lesson_id,student_id) VALUES($1,$2)',[lesson,student]);
 const bytes=Buffer.from('Tài liệu thử nghiệm khôi phục\nDữ liệu UTF-8 và byte: 12345');await writeFile(join(uploads,'courses','restored.txt'),bytes);
 await source.query("INSERT INTO documents(id,course_id,filename,storage_key,mime_type,status) VALUES($1,$2,'restored.txt','courses/restored.txt','text/plain','ready')",[doc,course]);
 if(vector)await source.query('INSERT INTO document_chunks(document_id,chunk_index,content,embedding) VALUES($1,0,$2,$3)',[doc,'Nội dung vector khôi phục','['+Array(1024).fill('0.1').join(',')+']']);
 await source.query("INSERT INTO questions(id,course_id,type,topic,content,options,correct_answer,status) VALUES($1,$2,'mcq','Kiến thức','Câu hỏi phục hồi','{}','A','approved')",[question,course]);const snapshot=JSON.stringify([{id:question,type:'mcq',content:'Câu đã chốt',correct_answer:'A',points:10}]);
 await source.query("INSERT INTO exams(id,course_id,title,duration_min,open_at,close_at,content_snapshot) VALUES($1,$2,'Đề phục hồi',30,now(),now()+interval '1 hour',$3)",[exam,course,snapshot]);await source.query('INSERT INTO exam_questions VALUES($1,$2,10,0)',[exam,question]);
 await source.query("INSERT INTO submissions(id,exam_id,student_id,status,deadline_at,max_score,total_score,snapshot) VALUES($1,$2,$3,'graded',now(),10,8,$4)",[submission,exam,student,snapshot]);await source.query("INSERT INTO answers(id,submission_id,question_id,score,feedback,graded_by,grade_revision) VALUES($1,$2,$3,8,'Điểm chính thức','teacher',1)",[answer,submission,question]);
 await source.query("INSERT INTO grade_events(answer_id,actor_id,actor_name,after_score,after_feedback,reason,revision) VALUES($1,$2,'Giảng viên',8,'Điểm chính thức','Chấm lần đầu',1)",[answer,teacher]);await source.query("INSERT INTO study_notes(user_id,course_id,lesson_id,source_kind,source_label,title,body,request_id) VALUES($1,$2,$3,'lesson','Bài học','Ghi chú','Ghi chú không mất',$4)",[student,course,lesson,randomUUID()]);
 const tables=(await source.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows.map(r=>r.tablename),before={};
 for(const table of tables)before[table]=(await source.query(`SELECT row_to_json(t) AS row FROM public."${table}" t ORDER BY row_to_json(t)::text`)).rows;
 const manifest=await createBackup({url:urlFor(sourceName),uploads,destination:bundle,pgBin:process.env.PG_BIN,maintenance:true});assert.equal(manifest.files.length,1);checks++;
 await assert.rejects(restoreBackup({url:urlFor(sourceName),bundle,uploads:restored,pgBin:process.env.PG_BIN}),/database must be empty/);checks++;
 const path=join(bundle,'uploads','courses','restored.txt'),original=await readFile(path);await writeFile(path,'tampered');await assert.rejects(restoreBackup({url:urlFor(targetName),bundle,uploads:restored,pgBin:process.env.PG_BIN}),/checksum/);await writeFile(path,original);checks++;
 await restoreBackup({url:urlFor(targetName),bundle,uploads:restored,pgBin:process.env.PG_BIN});await target.connect();
 for(const table of tables){const after=(await target.query(`SELECT row_to_json(t) AS row FROM public."${table}" t ORDER BY row_to_json(t)::text`)).rows;assert.deepEqual(after,before[table],table+' restored byte-for-byte as JSON');checks++;}
 assert.deepEqual(await readFile(join(restored,'courses','restored.txt')),bytes);checks++;await assert.rejects(restoreBackup({url:urlFor(targetName),bundle,uploads:restored,pgBin:process.env.PG_BIN}),/uploads directory must be empty/);checks++;
 console.log(`PASS: ${checks} PostgreSQL backup/restore checks; all ${tables.length} tables and document bytes match. pgvector=${vector?'included':'unavailable; native local drill uses real[] fixture for embeddings only'}`);
}finally{
 await source.end().catch(()=>{});await target.end().catch(()=>{});
 if(targetCreated)await admin.query(`DROP DATABASE ${targetName}`).catch(()=>{});if(sourceCreated)await admin.query(`DROP DATABASE ${sourceName}`).catch(()=>{});await admin.end().catch(()=>{});
}
