import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
const require=createRequire(import.meta.url),{db}=require('../backend/dist/db.js'),{AssignmentsController}=require('../backend/dist/assignments.controller.js'),{AppealsController}=require('../backend/dist/appeals.controller.js'),{workItems,createDeadlineReminders}=require('../backend/dist/work-items.controller.js'),{unifiedList}=require('../backend/dist/unified-schedule.js'),{scheduleCalendar}=require('../backend/dist/schedule.js');
const database=await PGlite.create({extensions:{vector}}),q=async(t,p)=>(await database.query(t,p)).rows;
db.query=q;db.transaction=(...args)=>database.transaction(tx=>args.at(-1)({query:async(t,p)=>(await tx.query(t,p)).rows}));
const uuid=()=>randomUUID(),req=user=>({user}),teacher={id:uuid(),email:'teacher@test.local',full_name:'Giảng viên',role:'teacher'},student={id:uuid(),email:'student@test.local',full_name:'Sinh viên',role:'student'},outside={id:uuid(),email:'outside@test.local',full_name:'Người ngoài',role:'student'},other={id:uuid(),email:'other@test.local',full_name:'Giảng viên khác',role:'teacher'},cid=uuid(),a=new AssignmentsController(),appeals=new AppealsController(),time=n=>new Date(Date.now()+n).toISOString();let checks=0;
const eq=(a,b)=>{assert.deepEqual(a,b);checks++;},ok=v=>{assert.ok(v);checks++;},reject=async(fn,status)=>{await assert.rejects(fn,e=>(e.getStatus?.()??(e.name==='ZodError'?400:0))===status);checks++;};
try{
 for(const M of db.options.migrations)await new M().up({query:(t,p)=>p?q(t,p):database.exec(t)});
 for(const u of [teacher,student,outside,other])await q("INSERT INTO users(id,email,full_name,role,password_hash) VALUES($1,$2,$3,$4,'unused')",[u.id,u.email,u.full_name,u.role]);
 await q("INSERT INTO courses(id,teacher_id,title,visibility) VALUES($1,$2,'Quy trình đầy đủ','private')",[cid,teacher.id]);await q('INSERT INTO enrollments(course_id,student_id) VALUES($1,$2)',[cid,student.id]);
 const rubric=[{id:uuid(),label:'Nội dung',description:'Đúng và đủ ý',max_score:6},{id:uuid(),label:'Trình bày',description:'Rõ ràng',max_score:4}],input={title:'Bài tập theo tiêu chí',description:'Nộp bài có hai tiêu chí',due_at:time(3600000),close_at:time(7200000),max_score:10,publication_state:'published',allow_resubmit:true,rubric,request_id:uuid()};
 await reject(()=>a.create(req(teacher),cid,{...input,rubric:[rubric[0]]}),400);const assignment=await a.create(req(teacher),cid,input);eq(assignment.rubric.length,2);eq((await a.create(req(teacher),cid,input)).id,assignment.id);
 eq((await workItems(db,student)).total,1);eq((await workItems(db,outside)).total,0);eq((await workItems(db,other)).total,0);
 const query={from:time(-86400000),to:time(86400000),state:'all',page:1,limit:20};const calendar=await unifiedList(db,student,query,new Date());eq(calendar.total,1);eq(calendar.items[0].kind,'assignment');ok(scheduleCalendar(calendar.items,new Date()).includes('Hạn bài tập'));eq((await unifiedList(db,outside,query,new Date())).total,0);
 eq((await createDeadlineReminders(db)).length,1);eq((await createDeadlineReminders(db)).length,0);
 await a.save(req(student),assignment.id,{text_answer:'Bài làm chính thức',expected_revision:0});await a.submit(req(student),assignment.id,{expected_revision:1});const mine=await a.mine(req(student),assignment.id),sid=mine.submission.id;eq((await workItems(db,student)).total,0);eq((await workItems(db,teacher)).items[0].amount,1);
 await reject(()=>a.edit(req(teacher),assignment.id,{...input,rubric:[{...rubric[0],label:'Đổi tiêu chí'},rubric[1]],expected_revision:0}),409);await a.edit(req(teacher),assignment.id,{...input,close_at:time(9000000),expected_revision:0});
 const grade={feedback:'Phản hồi theo tiêu chí',reason:'Đối chiếu rubric',expected_grade_revision:0,expected_attempt_no:1};await reject(()=>a.grade(req(teacher),sid,{...grade,score:8}),400);await reject(()=>a.grade(req(teacher),sid,{...grade,criteria:[{id:rubric[0].id,score:7},{id:rubric[1].id,score:1}]}),400);
 await a.grade(req(teacher),sid,{...grade,criteria:[{id:rubric[0].id,score:5},{id:rubric[1].id,score:3}]});eq((await a.mine(req(student),assignment.id)).submission.score,8);eq((await a.mine(req(student),assignment.id)).grade_history[0].after_criteria.length,2);eq((await workItems(db,teacher)).total,0);
 const appeal=await appeals.create(req(student),{assignment_submission_id:sid,reason:'Xin đối chiếu tiêu chí trình bày',expected_grade_revision:1});eq((await workItems(db,teacher)).items[0].kind,'appeal');await appeals.decide(req(teacher),appeal.id,{status:'accepted',score:9,criteria:[{id:rubric[0].id,score:5},{id:rubric[1].id,score:4}],feedback:'Đã đối chiếu tiêu chí',decision:'Chấp nhận thêm điểm trình bày',expected_revision:0,expected_grade_revision:1});eq((await a.mine(req(student),assignment.id)).submission.score,9);
 await q('UPDATE courses SET archived_at=now() WHERE id=$1',[cid]);eq((await workItems(db,student)).total,0);eq((await unifiedList(db,student,query,new Date())).total,0);
 console.log(`PASS: ${checks} workflow checks: work queue, unified calendar, reminders and audited rubric scoring`);
}finally{await database.close();}
