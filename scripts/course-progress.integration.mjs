import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url),{readCourseProgress,readStudentLessons,progressFilters,courseProgressCsv}=require('../backend/dist/course-progress.js');
const database=await PGlite.create(),sql={query:async(text,params)=>(await database.query(text,params)).rows},uuid=n=>`55555555-5555-4555-8555-${String(n).padStart(12,'0')}`,course=uuid(10),empty=uuid(11),now=new Date('2026-11-05T12:00:00Z'),filter=progressFilters.parse({});let checks=0;
try{
 await database.exec(`CREATE TABLE users(id uuid PRIMARY KEY,full_name text,email text);CREATE TABLE enrollments(course_id uuid,student_id uuid);CREATE TABLE lessons(id uuid PRIMARY KEY,course_id uuid,title text,topic text,order_no int);CREATE TABLE lesson_progress(lesson_id uuid,student_id uuid,completed_at timestamptz,PRIMARY KEY(lesson_id,student_id));CREATE TABLE exams(id uuid PRIMARY KEY,course_id uuid,open_at timestamptz);CREATE TABLE submissions(id uuid PRIMARY KEY,exam_id uuid,student_id uuid,status text,total_score float,max_score float);`);
 for(const [n,name] of [[1,'An_100%'],[2,'Bình'],[3,'Chi'],[4,'Đã rời lớp']])await sql.query('INSERT INTO users VALUES($1,$2,$3)',[uuid(n),name,`student-${n}@example.test`]);
 for(const n of [1,2,3])await sql.query('INSERT INTO enrollments VALUES($1,$2)',[course,uuid(n)]);await sql.query('INSERT INTO enrollments VALUES($1,$2)',[empty,uuid(1)]);
 for(const [n,cid] of [[20,course],[21,course],[22,course],[23,empty]])await sql.query('INSERT INTO lessons VALUES($1,$2,$3,$4,$5)',[uuid(n),cid,'Bài '+n,'SQL',n]);
 for(const [lesson,student] of [[20,2],[20,3],[21,3],[22,3],[23,1],[20,4]])await sql.query('INSERT INTO lesson_progress VALUES($1,$2,$3)',[uuid(lesson),uuid(student),now]);
 for(const [n,cid,open] of [[30,course,'2026-11-04T12:00:00Z'],[31,course,'2026-11-05T12:00:00Z'],[32,course,'2026-11-06T12:00:00Z'],[33,empty,'2026-11-04T12:00:00Z']])await sql.query('INSERT INTO exams VALUES($1,$2,$3)',[uuid(n),cid,open]);
 for(const [n,exam,student,state,score] of [[40,30,2,'graded',8.75],[41,31,2,'submitted',2],[42,32,2,'graded',10],[43,33,2,'graded',0],[44,30,3,'in_progress',0],[45,31,3,'graded',5],[46,30,4,'graded',10]])await sql.query('INSERT INTO submissions VALUES($1,$2,$3,$4,$5,10)',[uuid(n),uuid(exam),uuid(student),state,score]);
 const result=await readCourseProgress(sql,course,filter,now);assert.equal(result.total,3);assert.equal(result.summary.total_lessons,3);assert.equal(result.summary.opened_exams,2);assert.equal(result.summary.completed_students,1);assert.ok(Math.abs(result.summary.average_lesson_percent-400/9)<0.0001);checks++;
 assert.deepEqual(result.items.map(item=>item.student_id),[uuid(1),uuid(2),uuid(3)]);assert.deepEqual(result.items.map(item=>item.stage),['not_started','learning','complete']);checks++;
 const middle=result.items[1];assert.equal(middle.completed_lessons,1);assert.equal(middle.submitted_exams,2);assert.equal(middle.pending_exams,1);assert.equal(middle.average_percent,87.5);assert.equal(middle.graded_exams,1);checks++;
 assert.equal(result.items[0].average_percent,null);assert.equal(result.items[2].in_progress_exams,1);assert.equal(result.items[2].submitted_exams,1);checks++;
 const selected=await readCourseProgress(sql,course,{...filter,q:'_100%'},now);assert.equal(selected.total,1);assert.equal(selected.summary.students,3);checks++;
 const stage=await readCourseProgress(sql,course,{...filter,stage:'complete'},now);assert.equal(stage.items[0].student_id,uuid(3));checks++;
 const reversed=await readCourseProgress(sql,course,{...filter,sort:'most',limit:1,page:2},now);assert.equal(reversed.items[0].student_id,uuid(2));assert.equal(reversed.total,3);checks++;
 const detail=await readStudentLessons(sql,course,uuid(2),{status:'incomplete',limit:1,page:2});assert.equal(detail.total,2);assert.equal(detail.items[0].id,uuid(22));assert.ok(detail.items.every(item=>!item.completed));checks++;
 assert.equal(await readStudentLessons(sql,course,uuid(4),{status:'all',page:1,limit:25}),null);checks++;
 await sql.query('DELETE FROM lessons WHERE id=$1',[uuid(22)]);const updated=await readCourseProgress(sql,course,filter,now);assert.equal(updated.summary.total_lessons,2);assert.equal(updated.items.find(item=>item.student_id===uuid(3)).completed_lessons,2);checks++;
 await sql.query('DELETE FROM lessons WHERE course_id=$1',[empty]);const noLessons=await readCourseProgress(sql,empty,filter,now);assert.equal(noLessons.items[0].stage,'no_lessons');assert.equal(noLessons.items[0].lesson_percent,null);assert.equal(noLessons.summary.completed_students,0);checks++;
 const noRoster=await readCourseProgress(sql,uuid(99),filter,now);assert.equal(noRoster.total,0);assert.equal(noRoster.summary.students,0);assert.equal(noRoster.summary.average_lesson_percent,null);checks++;
 const csv=courseProgressCsv(result.items);assert.equal(csv.split('\r\n').length,5);assert.ok(csv.includes('87.5'));assert.ok(!csv.includes('Đã rời lớp'));checks++;
 assert.equal((await sql.query("SELECT count(*)::int AS n FROM submissions WHERE status='in_progress'"))[0].n,1);checks++;
 console.log(`PASS: ${checks} isolated roster, lesson progress, official scores and CSV checks`);
}finally{await database.close();}
