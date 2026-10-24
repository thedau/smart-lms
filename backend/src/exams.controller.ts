import {Body,Controller,Get,Param,Patch,Post,Req} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {db,one,Sql} from './db';
import {accessCourse,fail,id,parse,requireRole,User} from './security';
import {calculateDeadline,examSchema,scoreMcq,submissionSchema,visibleQuestions} from './domain';
@ApiTags('Exams') @ApiBearerAuth() @Controller()
export class ExamsController {
 @Get('courses/:id/exams') async list(@Req() req:any,@Param('id') cid:string){await accessCourse(req.user,cid);return db.query(`SELECT e.*,(SELECT count(*)::int FROM exam_questions q WHERE q.exam_id=e.id) AS question_count,(SELECT sum(points)::float FROM exam_questions q WHERE q.exam_id=e.id) AS total_points,s.id AS submission_id,s.status AS submission_status FROM exams e LEFT JOIN submissions s ON s.exam_id=e.id AND s.student_id=$2 WHERE e.course_id=$1 ORDER BY e.created_at DESC`,[cid,req.user.id]);}
 @Post('courses/:id/exams') async create(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){await accessCourse(req.user,cid,true);const v=parse(examSchema,body);return db.transaction(async tx=>{
  const questions=await tx.query(`SELECT * FROM questions WHERE id=ANY($1::uuid[]) AND course_id=$2 AND status='approved' FOR SHARE`,[v.questions.map(q=>q.question_id),cid]);if(questions.length!==v.questions.length)fail(400,'Mọi câu hỏi phải được duyệt và thuộc khóa học');
  const exam=await one(tx,'INSERT INTO exams(course_id,title,duration_min,open_at,close_at) VALUES($1,$2,$3,$4,$5) RETURNING *',[cid,v.title,v.duration_min,v.open_at,v.close_at]);
  for(const [index,q] of v.questions.entries())await tx.query('INSERT INTO exam_questions(exam_id,question_id,points,order_no) VALUES($1,$2,$3,$4)',[exam.id,q.question_id,q.points,index]);return {...exam,question_count:v.questions.length,total_points:v.questions.reduce((s,q)=>s+q.points,0)};
 });}
 @Post('exams/:id/start') async start(@Req() req:any,@Param('id') eid:string){requireRole(req.user,'student');id(eid);const sid=await db.transaction(async tx=>{
  const exam=await one(tx,'SELECT * FROM exams WHERE id=$1 FOR UPDATE',[eid]);if(!exam)fail(404,'Không tìm thấy bài kiểm tra');await accessCourse(req.user,exam.course_id,false,tx);
  const existing=await one(tx,'SELECT id FROM submissions WHERE exam_id=$1 AND student_id=$2',[eid,req.user.id]);if(existing)return existing.id;
  const clock=await one(tx,'SELECT clock_timestamp() AS now');const now=new Date(clock.now);if(now<new Date(exam.open_at)||now>=new Date(exam.close_at))fail(409,'Bài kiểm tra chưa mở hoặc đã kết thúc');
  const snapshot=await tx.query(`SELECT q.id,q.type,q.topic,q.content,q.options,q.correct_answer,q.rubric,q.explanation,eq.points FROM exam_questions eq JOIN questions q ON q.id=eq.question_id WHERE eq.exam_id=$1 ORDER BY eq.order_no`,[eid]);
  if(!snapshot.length)fail(409,'Bài kiểm tra chưa có câu hỏi');
  const s=await one(tx,'INSERT INTO submissions(exam_id,student_id,started_at,deadline_at,max_score,snapshot) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[eid,req.user.id,now,calculateDeadline(now,exam.duration_min,new Date(exam.close_at)),snapshot.reduce((n:number,q:any)=>n+q.points,0),JSON.stringify(snapshot)]);return s.id;
 });return submissionResult(req.user,sid);}
 @Get('submissions/:id') result(@Req() req:any,@Param('id') sid:string){return submissionResult(req.user,id(sid));}
 @Patch('submissions/:id/answers') async save(@Req() req:any,@Param('id') sid:string,@Body() body:unknown){
  requireRole(req.user,'student');const v=parse(submissionSchema,body);
  return db.transaction(async tx=>{
   const s=await one(tx,'SELECT *,clock_timestamp() AS server_now FROM submissions WHERE id=$1 FOR UPDATE',[id(sid)]);
   if(!s)fail(404,'Không tìm thấy bài làm');if(s.student_id!==req.user.id)fail(403,'Không phải bài làm của bạn');
   if(s.status!=='in_progress'||new Date(s.server_now)>=new Date(s.deadline_at))fail(409,'Bài đã nộp hoặc hết thời gian');
   if(v.answers.some(a=>!s.snapshot.some((q:any)=>q.id===a.question_id)))fail(400,'Có câu trả lời không thuộc bài kiểm tra');
   await tx.query('UPDATE submissions SET draft_answers=$1 WHERE id=$2',[JSON.stringify(v.answers),sid]);return {saved:true};
  });
 }
 @Post('submissions/:id/submit') async submit(@Req() req:any,@Param('id') sid:string,@Body() body:unknown){requireRole(req.user,'student');const v=parse(submissionSchema,body);const expired=await db.transaction(async tx=>{
  const s=await one(tx,'SELECT *,clock_timestamp() AS server_now FROM submissions WHERE id=$1 FOR UPDATE',[id(sid)]);if(!s)fail(404,'Không tìm thấy bài làm');if(s.student_id!==req.user.id)fail(403,'Không phải bài làm của bạn');if(s.status!=='in_progress')return false;
  if(v.answers.some(a=>!s.snapshot.some((q:any)=>q.id===a.question_id)))fail(400,'Có câu trả lời không thuộc bài kiểm tra');
  const isExpired=new Date(s.server_now)>new Date(s.deadline_at);await finalize(tx,s,isExpired?s.draft_answers:v.answers);return isExpired;
 });return submissionResult(req.user,sid);}
 @Get('courses/:id/submissions') async submissions(@Req() req:any,@Param('id') cid:string){await accessCourse(req.user,cid,true);return db.query('SELECT s.id,s.exam_id,s.student_id,s.status,s.started_at,s.deadline_at,s.submitted_at,s.total_score,s.max_score,e.title AS exam_title,u.full_name AS student_name,u.email FROM submissions s JOIN exams e ON e.id=s.exam_id JOIN users u ON u.id=s.student_id WHERE e.course_id=$1 ORDER BY s.started_at DESC',[cid]);}
 @Patch('answers/:id/grade') async grade(@Req() req:any,@Param('id') aid:string,@Body() body:unknown){const v=parse(z.object({score:z.number().min(0).max(100),feedback:z.string().max(10000).default('')}),body);const sid=await db.transaction(async tx=>{
  const a=await one(tx,'SELECT a.*,e.course_id,s.snapshot FROM answers a JOIN submissions s ON s.id=a.submission_id JOIN exams e ON e.id=s.exam_id WHERE a.id=$1 FOR UPDATE OF s',[id(aid)]);if(!a)fail(404,'Không tìm thấy câu trả lời');await accessCourse(req.user,a.course_id,true,tx);const q=a.snapshot.find((x:any)=>x.id===a.question_id);if(q.type!=='essay')fail(400,'Chỉ chấm thủ công câu tự luận');if(v.score>q.points)fail(400,'Điểm vượt điểm tối đa');await tx.query(`UPDATE answers SET score=$1,feedback=$2,graded_by='teacher' WHERE id=$3`,[v.score,v.feedback,aid]);await recalculate(tx,a.submission_id);return a.submission_id;
 });return submissionResult(req.user,sid);}
}
export async function finalize(tx:Sql,s:any,answers:{question_id:string;answer_text:string}[]){
 for(const q of s.snapshot){const answer=answers.find(a=>a.question_id===q.id)?.answer_text || '';const score=q.type==='mcq'?scoreMcq(q.correct_answer,answer,q.points):null;await tx.query('INSERT INTO answers(submission_id,question_id,answer_text,score,graded_by,feedback) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',[s.id,q.id,answer,score,q.type==='mcq'?'auto':null,q.type==='mcq'?(score?'Đúng. ':'Chưa đúng. ')+q.explanation:null]);}
 await tx.query(`UPDATE submissions SET submitted_at=clock_timestamp(),status='submitted' WHERE id=$1`,[s.id]);await recalculate(tx,s.id);
}
export async function recalculate(tx:Sql,sid:string){await tx.query(`UPDATE submissions SET total_score=(SELECT COALESCE(sum(score),0) FROM answers WHERE submission_id=$1),status=CASE WHEN EXISTS(SELECT 1 FROM answers WHERE submission_id=$1 AND score IS NULL) THEN 'submitted' ELSE 'graded' END WHERE id=$1`,[sid]);}
export async function submissionResult(u:User,sid:string){
 const s=await db.transaction(async tx=>{
  const s=await one(tx,'SELECT s.*,e.course_id,e.title AS exam_title,u.full_name AS student_name,clock_timestamp() AS server_now FROM submissions s JOIN exams e ON e.id=s.exam_id JOIN users u ON u.id=s.student_id WHERE s.id=$1 FOR UPDATE OF s',[id(sid)]);if(!s)fail(404,'Không tìm thấy bài làm');if(u.id!==s.student_id)await accessCourse(u,s.course_id,true,tx);
  if(s.status==='in_progress'&&new Date(s.server_now)>new Date(s.deadline_at)){await finalize(tx,s,s.draft_answers);Object.assign(s,await one(tx,'SELECT status,submitted_at,total_score FROM submissions WHERE id=$1',[sid]));}
  return s;
 });
 const show=s.status!=='in_progress';const {snapshot,...publicSubmission}=s;
 return {...publicSubmission,questions:visibleQuestions(snapshot,show),answers:show?await db.query('SELECT * FROM answers WHERE submission_id=$1 ORDER BY id',[sid]):[]};
}
