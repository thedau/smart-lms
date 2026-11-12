import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url),{PersonalStudy1793836800000}=require('../backend/dist/db.js'),{listCourses}=require('../backend/dist/core.controller.js'),{joinPublic,joinWithInvite,inviteHash,noteSource}=require('../backend/dist/course-access.js'),{listNotes,listWrongAnswers}=require('../backend/dist/study-tools.js');
const database=await PGlite.create(),sql={query:async(text,params)=>(await database.query(text,params)).rows};
const uuid=n=>`22222222-2222-4222-8222-${String(n).padStart(12,'0')}`,owner={id:uuid(1),role:'teacher'},student={id:uuid(2),role:'student'},other={id:uuid(3),role:'student'},pub=uuid(10),priv=uuid(11),lesson=uuid(20),doc=uuid(21),exam=uuid(30),otherExam=uuid(31);
let checks=0;
try{
 await database.exec(`CREATE TABLE users(id uuid PRIMARY KEY,full_name text,role text);CREATE TABLE courses(id uuid PRIMARY KEY,teacher_id uuid,title text,description text DEFAULT '',created_at timestamptz DEFAULT now());
 CREATE TABLE enrollments(course_id uuid,student_id uuid,PRIMARY KEY(course_id,student_id));CREATE TABLE lessons(id uuid PRIMARY KEY,course_id uuid,title text);CREATE TABLE documents(id uuid PRIMARY KEY,course_id uuid,filename text);
 CREATE TABLE exam_extensions(exam_id uuid,close_at timestamptz,active boolean);CREATE TABLE exams(id uuid PRIMARY KEY,course_id uuid,title text);CREATE TABLE lesson_progress(lesson_id uuid,student_id uuid);CREATE TABLE course_announcements(id uuid,course_id uuid,revision int,archived_at timestamptz);CREATE TABLE announcement_reads(announcement_id uuid,user_id uuid,revision int);
 CREATE TABLE submissions(id uuid PRIMARY KEY,exam_id uuid,student_id uuid,status text,snapshot jsonb,submitted_at timestamptz);CREATE TABLE answers(id uuid PRIMARY KEY,submission_id uuid,question_id uuid,answer_text text,score float);`);
 await new PersonalStudy1793836800000().up({query:text=>database.exec(text)});
 await database.exec("ALTER TABLE courses ADD COLUMN archived_at timestamptz,ADD COLUMN lifecycle_version integer DEFAULT 0;ALTER TABLE exams ADD COLUMN feedback_policy text NOT NULL DEFAULT 'immediate',ADD COLUMN feedback_released_at timestamptz,ADD COLUMN close_at timestamptz DEFAULT now(),ADD COLUMN publication_state text DEFAULT 'published';");
 for(const user of [owner,student,other])await sql.query('INSERT INTO users VALUES($1,$2,$3)',[user.id,'Người thử '+user.role,user.role]);
 await sql.query("INSERT INTO courses(id,teacher_id,title) VALUES($1,$3,'Lớp công khai'),($2,$3,'Lớp riêng')",[pub,priv,owner.id]);
 await sql.query("UPDATE courses SET visibility='private',invite_hash=$1 WHERE id=$2",[inviteHash('A'.repeat(22)),priv]);
 assert.deepEqual((await listCourses(undefined,undefined,sql)).map(c=>c.id),[pub]);assert.ok(!JSON.stringify(await listCourses(owner,undefined,sql)).includes('invite_hash'));checks++;
 await assert.rejects(joinPublic(sql,student,priv));assert.equal((await listCourses(student,priv,sql)).length,0);checks++;
 await joinWithInvite(sql,student,'A'.repeat(22));await joinWithInvite(sql,student,'A'.repeat(22));assert.equal((await sql.query('SELECT * FROM enrollments WHERE course_id=$1',[priv])).length,1);assert.equal((await listCourses(student,priv,sql)).length,1);checks++;
 await sql.query('UPDATE courses SET invite_hash=$1 WHERE id=$2',[inviteHash('B'.repeat(22)),priv]);await assert.rejects(joinWithInvite(sql,other,'A'.repeat(22)));await joinWithInvite(sql,other,'B'.repeat(22));checks++;
 await sql.query('UPDATE courses SET enrollment_open=false WHERE id=$1',[pub]);await assert.rejects(joinPublic(sql,other,pub));checks++;
 await sql.query("INSERT INTO lessons VALUES($1,$2,'Bài giao dịch')",[lesson,priv]);await sql.query("INSERT INTO documents VALUES($1,$2,'Tài liệu.txt')",[doc,pub]);
 assert.equal((await noteSource(sql,priv,lesson)).label,'Bài giao dịch');await assert.rejects(noteSource(sql,priv,undefined,doc));await assert.rejects(noteSource(sql,priv,lesson,doc));checks++;
 const note=uuid(40);await sql.query("INSERT INTO study_notes(id,user_id,course_id,lesson_id,source_kind,source_label,title,body,request_id) VALUES($1,$2,$3,$4,'lesson','Bài giao dịch','An_100%','Ghi chú riêng',$5)",[note,student.id,priv,lesson,uuid(41)]);
 const filter={q:'',archived:false,page:1,limit:10};assert.equal((await listNotes(sql,student.id,priv,filter)).total,1);assert.equal((await listNotes(sql,other.id,priv,filter)).total,0);assert.equal((await listNotes(sql,student.id,priv,{...filter,q:'_100%'})).total,1);checks++;
 await sql.query('DELETE FROM lessons WHERE id=$1',[lesson]);const kept=(await listNotes(sql,student.id,priv,filter)).items[0];assert.equal(kept.lesson_id,null);assert.equal(kept.source_label,'Bài giao dịch');checks++;
 await sql.query('UPDATE study_notes SET archived_at=now() WHERE id=$1',[note]);assert.equal((await listNotes(sql,student.id,priv,filter)).total,0);assert.equal((await listNotes(sql,student.id,priv,{...filter,archived:true})).total,1);checks++;
 await sql.query("INSERT INTO exams(id,course_id,title) VALUES($1,$3,'Bài thi'),($2,$4,'Lớp khác')",[exam,otherExam,priv,pub]);
 const questions=[{id:uuid(50),type:'mcq',topic:'T_100%',content:'Nội dung đề cũ',options:{A:'Đúng',B:'Sai'},correct_answer:'A',points:1},{id:uuid(51),type:'mcq',topic:'T',content:'Đã trả lời đúng',points:1},{id:uuid(52),type:'mcq',topic:'T',content:'Bỏ trống',points:1},{id:uuid(53),type:'essay',topic:'T',content:'Tự luận',points:1}];
 for(const [sid,eid,uid,status] of [[60,exam,student.id,'graded'],[61,exam,other.id,'graded'],[62,exam,student.id,'in_progress'],[63,otherExam,student.id,'graded']]){
  await sql.query('INSERT INTO submissions VALUES($1,$2,$3,$4,$5,now())',[uuid(sid),eid,uid,status,JSON.stringify(questions)]);
  for(let index=0;index<questions.length;index++)await sql.query('INSERT INTO answers VALUES($1,$2,$3,$4,$5)',[uuid(sid*10+index),uuid(sid),questions[index].id,index===2?'':'B',index===1?1:0]);
 }
 const wrongFilter={q:'',review:'all',page:1,limit:10},wrong=await listWrongAnswers(sql,student.id,priv,wrongFilter);
 assert.equal(wrong.total,2);assert.ok(wrong.items.every(item=>item.submission_id===uuid(60)));assert.equal(wrong.items.find(item=>item.question.id===uuid(50)).question.content,'Nội dung đề cũ');checks++;
 assert.equal((await listWrongAnswers(sql,student.id,priv,{...wrongFilter,q:'_100%'})).total,1);checks++;
 await sql.query('INSERT INTO wrong_answer_reviews VALUES($1,$2,now())',[uuid(600),student.id]);const reviewed=await listWrongAnswers(sql,student.id,priv,{...wrongFilter,review:'reviewed'});assert.equal(reviewed.total,1);assert.equal(reviewed.summary.reviewed,1);assert.equal((await listWrongAnswers(sql,student.id,priv,{...wrongFilter,review:'unreviewed'})).total,1);checks++;
 console.log(`PASS: ${checks} isolated private course, personal note and wrong answer checks`);
}finally{await database.close();}
