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
 const assignment=randomUUID(),assignmentSubmission=randomUUID(),assignmentFile=randomUUID(),thread=randomUUID();
 await source.query("INSERT INTO assignments(id,course_id,created_by,title,due_at,close_at,max_score,publication_state,request_id,digest) VALUES($1,$2,$3,'Báo cáo khôi phục',now(),now()+interval '1 day',10,'published',$4,'test-digest')",[assignment,course,teacher,randomUUID()]);
 await source.query("INSERT INTO assignment_submissions(id,assignment_id,student_id,text_answer,status,attempt_no,submitted_at,score,feedback,grade_revision) VALUES($1,$2,$3,'Bản nộp giữ nguyên','graded',1,now(),9,'Đã chấm',1)",[assignmentSubmission,assignment,student]);
 const assignmentBytes=Buffer.from('Tệp bài tập riêng tư cần khôi phục đúng byte');await writeFile(join(uploads,'courses','assignment.txt'),assignmentBytes);
 await source.query("INSERT INTO assignment_files(id,submission_id,filename,storage_key,size,request_id,digest) VALUES($1,$2,'assignment.txt','courses/assignment.txt',$3,$4,'file-digest')",[assignmentFile,assignmentSubmission,assignmentBytes.length,randomUUID()]);
 await source.query("INSERT INTO assignment_attempts(submission_id,attempt_no,text_answer,files,submitted_at,late,score,feedback) VALUES($1,1,'Bản nộp giữ nguyên',$2,now(),false,9,'Đã chấm')",[assignmentSubmission,JSON.stringify([{id:assignmentFile,filename:'assignment.txt',size:assignmentBytes.length}])]);
 await source.query("INSERT INTO assignment_grade_events(submission_id,attempt_no,actor_id,actor_name,after_score,after_feedback,reason,revision) VALUES($1,1,$2,'Giảng viên',9,'Đã chấm','Chấm theo tiêu chí',1)",[assignmentSubmission,teacher]);
 await source.query('INSERT INTO course_grade_schemes(course_id,revision) VALUES($1,1)',[course]);await source.query('INSERT INTO course_grade_items(course_id,assignment_id,weight) VALUES($1,$2,10000)',[course,assignment]);
 await source.query("INSERT INTO discussion_threads(id,course_id,lesson_id,source_label,author_id,title,body,request_id,digest) VALUES($1,$2,$3,'Bài học',$4,'Hỏi đáp cần giữ','Giải thích giao dịch',$5,'thread-digest')",[thread,course,lesson,student,randomUUID()]);
 await source.query("INSERT INTO discussion_replies(thread_id,author_id,body,request_id,digest) VALUES($1,$2,'Phản hồi giảng viên',$3,'reply-digest')",[thread,teacher,randomUUID()]);
 await source.query("INSERT INTO grade_appeals(course_id,student_id,assignment_submission_id,reason,original_score,original_grade_revision) VALUES($1,$2,$3,'Xin đối chiếu tiêu chí',9,1)",[course,student,assignmentSubmission]);
 await source.query("INSERT INTO notifications(user_id,course_id,event_key,title,path) VALUES($1,$2,'restored:notification','Có phản hồi mới',$3)",[student,course,`/courses/${course}?tab=discussions&thread=${thread}`]);
 const criterion=randomUUID(),criteria=JSON.stringify([{id:criterion,label:'Chất lượng',description:'Đối chiếu đầy đủ',max_score:10,score:9}]);await source.query('UPDATE assignments SET rubric=$1 WHERE id=$2',[JSON.stringify([{id:criterion,label:'Chất lượng',description:'Đối chiếu đầy đủ',max_score:10}]),assignment]);await source.query('UPDATE assignment_submissions SET rubric_scores=$1 WHERE id=$2',[criteria,assignmentSubmission]);await source.query('UPDATE assignment_attempts SET rubric_scores=$1 WHERE submission_id=$2',[criteria,assignmentSubmission]);await source.query('UPDATE assignment_grade_events SET after_criteria=$1 WHERE submission_id=$2',[criteria,assignmentSubmission]);
 await source.query("INSERT INTO assignment_extensions(assignment_id,student_id,due_at,close_at,reason) VALUES($1,$2,now()+interval '1 day',now()+interval '2 days','Bổ sung thời gian')",[assignment,student]);await source.query("INSERT INTO exam_extensions(exam_id,student_id,close_at,extra_minutes,reason) VALUES($1,$2,now()+interval '2 hours',10,'Bù thời gian gián đoạn')",[exam,student]);await source.query("INSERT INTO extension_events(course_id,kind,target_id,student_id,actor_id,actor_name,reason,after_value) SELECT $1,'assignment',$2,$3,$4,'Giảng viên','Bổ sung thời gian',row_to_json(x)::jsonb FROM assignment_extensions x WHERE assignment_id=$2 AND student_id=$3",[course,assignment,student,teacher]);await source.query("INSERT INTO feedback_templates(course_id,title,body) VALUES($1,'Đạt yêu cầu','Nhận xét có thể tái sử dụng')",[course]);const copiedCourse=randomUUID();await source.query("INSERT INTO courses(id,teacher_id,title,visibility,enrollment_open) VALUES($1,$2,'Bản sao lớp riêng','private',false)",[copiedCourse,teacher]);await source.query("INSERT INTO course_copy_receipts(actor_id,request_id,source_id,result_id,digest) VALUES($1,$2,$3,$4,'fixture')",[teacher,randomUUID(),course,copiedCourse]);
 const tables=(await source.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows.map(r=>r.tablename),before={};
 for(const table of tables)before[table]=(await source.query(`SELECT row_to_json(t) AS row FROM public."${table}" t ORDER BY row_to_json(t)::text`)).rows;
 const manifest=await createBackup({url:urlFor(sourceName),uploads,destination:bundle,pgBin:process.env.PG_BIN,maintenance:true});assert.equal(manifest.files.length,2);checks++;
 await assert.rejects(restoreBackup({url:urlFor(sourceName),bundle,uploads:restored,pgBin:process.env.PG_BIN}),/database must be empty/);checks++;
 const path=join(bundle,'uploads','courses','restored.txt'),original=await readFile(path);await writeFile(path,'tampered');await assert.rejects(restoreBackup({url:urlFor(targetName),bundle,uploads:restored,pgBin:process.env.PG_BIN}),/checksum/);await writeFile(path,original);checks++;
 await restoreBackup({url:urlFor(targetName),bundle,uploads:restored,pgBin:process.env.PG_BIN});await target.connect();
 for(const table of tables){const after=(await target.query(`SELECT row_to_json(t) AS row FROM public."${table}" t ORDER BY row_to_json(t)::text`)).rows;assert.deepEqual(after,before[table],table+' restored byte-for-byte as JSON');checks++;}
 for(const view of ['assignment_deadlines','exam_deadlines']){assert.deepEqual((await target.query(`SELECT row_to_json(t) AS row FROM ${view} t ORDER BY row_to_json(t)::text`)).rows,(await source.query(`SELECT row_to_json(t) AS row FROM ${view} t ORDER BY row_to_json(t)::text`)).rows);checks++;}
 assert.deepEqual(await readFile(join(restored,'courses','assignment.txt')),assignmentBytes);checks++;
 assert.deepEqual(await readFile(join(restored,'courses','restored.txt')),bytes);checks++;await assert.rejects(restoreBackup({url:urlFor(targetName),bundle,uploads:restored,pgBin:process.env.PG_BIN}),/uploads directory must be empty/);checks++;
 console.log(`PASS: ${checks} PostgreSQL backup/restore checks; all ${tables.length} tables and document bytes match. pgvector=${vector?'included':'unavailable; native local drill uses real[] fixture for embeddings only'}`);
}finally{
 await source.end().catch(()=>{});await target.end().catch(()=>{});
 if(targetCreated)await admin.query(`DROP DATABASE ${targetName}`).catch(()=>{});if(sourceCreated)await admin.query(`DROP DATABASE ${sourceName}`).catch(()=>{});await admin.end().catch(()=>{});
}
