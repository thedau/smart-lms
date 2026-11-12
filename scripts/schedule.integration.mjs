import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url),{scheduleList,scheduleItems,scheduleQuery,scheduleCalendar}=require('../backend/dist/schedule.js');
const database=await PGlite.create(),sql={query:async(text,params)=>(await database.query(text,params)).rows};
const uuid=n=>`33333333-3333-4333-8333-${String(n).padStart(12,'0')}`,teacher={id:uuid(1),role:'teacher'},student={id:uuid(2),role:'student'},other={id:uuid(3),role:'student'},admin={id:uuid(4),role:'admin'},now=new Date('2026-11-05T12:00:00Z');
let checks=0;
try{
 await database.exec(`CREATE TABLE courses(id uuid PRIMARY KEY,teacher_id uuid,title text);CREATE TABLE enrollments(course_id uuid,student_id uuid);
 CREATE TABLE exams(id uuid PRIMARY KEY,course_id uuid,title text,open_at timestamptz,close_at timestamptz,duration_min integer);
 CREATE TABLE submissions(id uuid PRIMARY KEY,exam_id uuid,student_id uuid,status text,deadline_at timestamptz);`);
 await database.exec("ALTER TABLE courses ADD COLUMN archived_at timestamptz;ALTER TABLE exams ADD COLUMN publication_state text DEFAULT 'published';");
 await sql.query("INSERT INTO courses(id,teacher_id,title) VALUES($1,$3,'Lớp riêng'),($2,$4,'Lớp khác')",[uuid(10),uuid(11),teacher.id,uuid(5)]);
 await sql.query('INSERT INTO enrollments VALUES($1,$2)',[uuid(10),student.id]);
 const exam=async(n,open,close,course=10)=>sql.query('INSERT INTO exams(id,course_id,title,open_at,close_at,duration_min) VALUES($1,$2,$3,$4,$5,30)',[uuid(n),uuid(course),'Bài '+n,open,close]);
 await exam(20,'2026-11-05T13:00:00Z','2026-11-05T16:00:00Z');
 await exam(21,'2026-11-05T10:00:00Z','2026-11-05T16:00:00Z');
 await exam(22,'2026-11-05T08:00:00Z','2026-11-05T10:00:00Z');
 for(let n=23;n<=26;n++)await exam(n,'2026-11-05T08:00:00Z','2026-11-05T16:00:00Z');
 await exam(27,'2026-11-05T08:00:00Z','2026-11-05T16:00:00Z',11);
 await exam(28,'2026-10-31T23:00:00Z','2026-11-01T00:00:00Z'); // Ends exactly at range start: excluded.
 await exam(29,'2026-12-01T00:00:00Z','2026-12-02T00:00:00Z'); // Starts exactly at range end: excluded.
 await exam(30,'2026-10-31T00:00:00Z','2026-11-01T00:01:00Z'); // Overlap is included.
 for(const [n,status,deadline] of [[23,'in_progress','2026-11-05T12:15:00Z'],[24,'in_progress','2026-11-05T12:00:00Z'],[25,'submitted','2026-11-05T11:00:00Z'],[26,'graded','2026-11-05T11:00:00Z']])await sql.query('INSERT INTO submissions VALUES($1,$2,$3,$4,$5)',[uuid(n+100),uuid(n),student.id,status,deadline]);
 const filter=scheduleQuery.parse({from:'2026-11-01T00:00:00Z',to:'2026-12-01T00:00:00Z'});
 const own=await scheduleList(sql,student,filter,now);assert.equal(own.total,8);assert.equal(own.courses.length,1);assert.ok(own.items.every(item=>item.course_id===uuid(10)));checks++;
 const states=Object.fromEntries(own.items.map(item=>[item.id,item.state]));for(const [n,state] of [[20,'upcoming'],[21,'open'],[22,'closed'],[23,'in_progress'],[24,'expired'],[25,'submitted'],[26,'graded']])assert.equal(states[uuid(n)],state);checks++;
 assert.equal((await scheduleList(sql,other,filter,now)).total,0);assert.equal((await scheduleList(sql,other,filter,now)).courses.length,0);checks++;
 const teacherList=await scheduleList(sql,teacher,filter,now);assert.equal(teacherList.total,8);assert.ok(teacherList.items.every(item=>item.submission_id===null&&['upcoming','open','closed'].includes(item.state)));checks++;
 assert.equal((await scheduleList(sql,admin,filter,now)).total,9);checks++;
 assert.equal((await scheduleList(sql,student,{...filter,course_id:uuid(11)},now)).total,0);checks++;
 assert.equal((await scheduleList(sql,student,{...filter,state:'expired'},now)).items[0].id,uuid(24));checks++;
 const page1=await scheduleList(sql,student,{...filter,limit:2},now),page2=await scheduleList(sql,student,{...filter,limit:2,page:2},now);assert.equal(page2.total,8);assert.equal(page1.items.filter(item=>page2.items.some(next=>next.id===item.id)).length,0);checks++;
 const all=await scheduleItems(sql,student,{...filter,limit:1,page:2},now,true);assert.equal(all.length,8);assert.equal((scheduleCalendar(all,now).match(/BEGIN:VEVENT/g)||[]).length,8);checks++;
 await sql.query('DELETE FROM enrollments WHERE student_id=$1',[student.id]);assert.equal((await scheduleList(sql,student,filter,now)).total,0);checks++;
 await sql.query('UPDATE courses SET teacher_id=$1 WHERE id=$2',[uuid(5),uuid(10)]);assert.equal((await scheduleList(sql,teacher,filter,now)).total,0);checks++;
 await sql.query('INSERT INTO enrollments VALUES($1,$2)',[uuid(10),student.id]);const expired=(await scheduleList(sql,student,{...filter,state:'expired'},new Date('2026-11-05T12:20:00Z')));assert.equal(expired.total,2);assert.equal((await sql.query('SELECT status FROM submissions WHERE id=$1',[uuid(123)]))[0].status,'in_progress');checks++;
 console.log(`PASS: ${checks} isolated schedule scope, deadlines, boundaries and pagination checks`);
}finally{await database.close();}
