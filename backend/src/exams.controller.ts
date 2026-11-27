import {analysisCsv,analysisFilter,examAnalysis} from './exam-analysis';
import {attemptSnapshot} from './exam-presentation';
import {criteriaScoresSchema,essayGrade} from './essay-rubric';
import {lockCourse} from './course-access';
import {notify,notifyCourse,coursePath,reviewAvailable} from './teaching-common';
import {Body,Controller,Get,Param,Patch,Post,Req,Query,Res} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {db,one,Sql} from './db';
import {accessCourse,fail,id,parse,requireRole,User} from './security';
import {calculateDeadline,examSchema,scoreMcq,submissionSchema,visibleQuestions} from './domain';
import {checkDraftVersion,lockExamDraft,saveExamDraft} from './exam-draft';
import {changeExamState,createAuthoredExam,examFields,managedExam,updateAuthoredExam} from './exam-authoring';
@ApiTags('Exams') @ApiBearerAuth() @Controller()
export class ExamsController {
 @Get('courses/:id/exams') async list(@Req() req:any,@Param('id') cid:string){const course=await accessCourse(req.user,cid),manage=req.user.role==='admin'||req.user.role==='teacher'&&course.teacher_id===req.user.id;return db.query(`SELECT ${examFields.replace('e.close_at',"CASE WHEN $3::boolean THEN e.close_at ELSE COALESCE(d.close_at,e.close_at) END AS close_at")},(SELECT count(*)::int FROM exam_questions q WHERE q.exam_id=e.id) AS question_count,(SELECT sum(points)::float FROM exam_questions q WHERE q.exam_id=e.id) AS total_points,s.id AS submission_id,s.status AS submission_status,CASE WHEN $3::boolean THEN EXISTS(SELECT 1 FROM submissions all_s WHERE all_s.exam_id=e.id) ELSE false END AS has_submissions FROM exams e LEFT JOIN submissions s ON s.exam_id=e.id AND s.student_id=$2 LEFT JOIN exam_deadlines d ON d.exam_id=e.id AND d.student_id=$2 WHERE e.course_id=$1 AND ($3::boolean OR e.publication_state='published' OR s.id IS NOT NULL) ORDER BY e.created_at DESC,e.id`,[cid,req.user.id,manage]);}
 @Post('courses/:id/exams') create(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){const data=parse(examSchema,body),receipt=parse(z.object({request_id:z.uuid().optional()}),body);return db.transaction(async tx=>{const exam=await createAuthoredExam(tx,req.user,cid,data,receipt.request_id);if(exam.publication_state==='published')await notifyCourse(tx,cid,req.user.id,`exam:${exam.id}:created`,'Có bài kiểm tra mới',coursePath(cid,'exams'));return exam;});}
 @Get('exams/:id/analysis') analysis(@Req() req:any,@Param('id') eid:string,@Query() raw:unknown){const filter=parse(analysisFilter,raw);return db.transaction('REPEATABLE READ',tx=>examAnalysis(tx,req.user,eid,filter));}
 @Get('exams/:id/analysis.csv') async analysisExport(@Req() req:any,@Param('id') eid:string,@Query() raw:unknown,@Res() res:any){const filter=parse(analysisFilter,raw),file=await db.transaction('REPEATABLE READ',async tx=>analysisCsv(await examAnalysis(tx,req.user,eid,filter,true)));res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="phan-tich-cau-hoi.csv"','Cache-Control':'private, no-store'}).send(file);}
 @Get('exams/:id/manage') manage(@Req() req:any,@Param('id') eid:string){return db.transaction('REPEATABLE READ',tx=>managedExam(tx,req.user,eid));}
 @Patch('exams/:id') edit(@Req() req:any,@Param('id') eid:string,@Body() body:unknown){const data=parse(examSchema,body),version=parse(z.object({expected_revision:z.number().int().min(0).max(2147483646)}),body);return db.transaction(tx=>updateAuthoredExam(tx,req.user,eid,data,version.expected_revision));}
 @Post('exams/:id/state') state(@Req() req:any,@Param('id') eid:string,@Body() body:unknown){const v=parse(z.object({state:z.enum(['draft','published','archived']),expected_revision:z.number().int().min(0)}),body);return db.transaction(async tx=>{const exam=await changeExamState(tx,req.user,eid,v.state,v.expected_revision);if(v.state==='published')await notifyCourse(tx,exam.course_id,req.user.id,`exam:${eid}:published:${exam.revision}`,'Bài kiểm tra đã được công bố',coursePath(exam.course_id,'exams'));return exam;});}
 @Post('exams/:id/start') async start(@Req() req:any,@Param('id') eid:string){requireRole(req.user,'student');id(eid);const sid=await db.transaction(async tx=>{
  const target=await one(tx,'SELECT course_id FROM exams WHERE id=$1',[eid]);if(!target)fail(404,'Không tìm thấy bài kiểm tra');const course=await one(tx,'SELECT archived_at FROM courses WHERE id=$1 FOR SHARE',[target.course_id]);const exam=await one(tx,'SELECT * FROM exams WHERE id=$1 FOR UPDATE',[eid]);if(!exam)fail(404,'Không tìm thấy bài kiểm tra');await accessCourse(req.user,exam.course_id,false,tx);
  const personal=await one(tx,'SELECT close_at,duration_min FROM exam_deadlines WHERE exam_id=$1 AND student_id=$2',[eid,req.user.id]);if(personal)Object.assign(exam,personal);
  const existing=await one(tx,'SELECT id FROM submissions WHERE exam_id=$1 AND student_id=$2',[eid,req.user.id]);if(existing)return existing.id;
  if(exam.publication_state!=='published'||course.archived_at)fail(409,'Đề chưa công bố hoặc đã lưu trữ');
  const clock=await one(tx,'SELECT clock_timestamp() AS now');const now=new Date(clock.now);if(now<new Date(exam.open_at)||now>=new Date(exam.close_at))fail(409,'Bài kiểm tra chưa mở hoặc đã kết thúc');
  let snapshot:any[]=[];try{snapshot=attemptSnapshot(exam.content_snapshot,exam);}catch{fail(409,'Cấu trúc đề chưa hợp lệ. Hãy nhờ giảng viên kiểm tra trước khi làm bài');}
  if(!snapshot.length)fail(409,'Bài kiểm tra chưa có câu hỏi');
  const s=await one(tx,'INSERT INTO submissions(exam_id,student_id,started_at,deadline_at,max_score,snapshot) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[eid,req.user.id,now,calculateDeadline(now,exam.duration_min,new Date(exam.close_at)),snapshot.reduce((n:number,q:any)=>n+q.points,0),JSON.stringify(snapshot)]);return s.id;
 });return submissionResult(req.user,sid);}
 @Get('submissions/:id') result(@Req() req:any,@Param('id') sid:string){return submissionResult(req.user,id(sid));}
 @Patch('submissions/:id/answers') async save(@Req() req:any,@Param('id') sid:string,@Body() body:unknown){
  requireRole(req.user,'student');const v=parse(submissionSchema,body);
  return db.transaction(tx=>saveExamDraft(tx,sid,req.user.id,v));
 }
 @Post('submissions/:id/submit') async submit(@Req() req:any,@Param('id') sid:string,@Body() body:unknown){requireRole(req.user,'student');const v=parse(submissionSchema,body);const expired=await db.transaction(async tx=>{
  const s=await lockExamDraft(tx,sid,req.user.id);if(s.status!=='in_progress')return false;
  if(v.answers.some(a=>!s.snapshot.some((q:any)=>q.id===a.question_id)))fail(400,'Có câu trả lời không thuộc bài kiểm tra');
  const isExpired=new Date(s.server_now)>=new Date(s.deadline_at);if(!isExpired)checkDraftVersion(s.draft_version,v.expected_version);await finalize(tx,s,isExpired?s.draft_answers:v.answers);return isExpired;
 });return submissionResult(req.user,sid);}
 @Get('courses/:id/submissions') async submissions(@Req() req:any,@Param('id') cid:string){await accessCourse(req.user,cid,true);return db.query('SELECT s.id,s.exam_id,s.student_id,s.status,s.started_at,s.deadline_at,s.submitted_at,s.total_score,s.max_score,e.title AS exam_title,u.full_name AS student_name,u.email FROM submissions s JOIN exams e ON e.id=s.exam_id JOIN users u ON u.id=s.student_id WHERE e.course_id=$1 ORDER BY s.started_at DESC',[cid]);}
 @Get('submissions/:id/grading-next') async nextGrading(@Req() req:any,@Param('id') sid:string){
  const current=await one(db,'SELECT e.course_id,e.id AS exam_id FROM submissions s JOIN exams e ON e.id=s.exam_id WHERE s.id=$1',[id(sid)]);if(!current)fail(404,'Không tìm thấy bài làm');await accessCourse(req.user,current.course_id,true);
  const next=await one(db,"SELECT id AS submission_id FROM submissions WHERE exam_id=$1 AND id<>$2 AND status='submitted' ORDER BY submitted_at,id LIMIT 1",[current.exam_id,sid]);return next||{submission_id:null};
 }
 @Get('answers/:id/grade-history') async gradeHistory(@Req() req:any,@Param('id') aid:string){const a=await one(db,'SELECT e.course_id FROM answers a JOIN submissions s ON s.id=a.submission_id JOIN exams e ON e.id=s.exam_id WHERE a.id=$1',[id(aid)]);if(!a)fail(404,'Không tìm thấy câu trả lời');await accessCourse(req.user,a.course_id,true);return db.query('SELECT actor_name,before_score,after_score,before_feedback,after_feedback,reason,revision,created_at,before_criteria_scores,after_criteria_scores,rubric_snapshot FROM grade_events WHERE answer_id=$1 ORDER BY revision',[aid]);}
 @Patch('answers/:id/grade') async grade(@Req() req:any,@Param('id') aid:string,@Body() body:unknown){const v=parse(z.object({score:z.number().min(0).max(100).optional(),criteria_scores:criteriaScoresSchema.optional(),feedback:z.string().max(10000).default(''),expected_revision:z.number().int().min(0).optional(),reason:z.string().trim().min(3).max(1000).optional()}),body);const sid=await db.transaction(async tx=>{
  const scope=await one(tx,'SELECT e.course_id FROM answers a JOIN submissions s ON s.id=a.submission_id JOIN exams e ON e.id=s.exam_id WHERE a.id=$1',[id(aid)]);if(!scope)fail(404,'Không tìm thấy câu trả lời');await lockCourse(tx,req.user,scope.course_id);
  const a=await one(tx,'SELECT a.*,e.course_id,s.snapshot,s.student_id FROM answers a JOIN submissions s ON s.id=a.submission_id JOIN exams e ON e.id=s.exam_id WHERE a.id=$1 FOR UPDATE OF s,a',[id(aid)]);if(!a)fail(404,'Không tìm thấy câu trả lời');await accessCourse(req.user,a.course_id,true,tx);const q=a.snapshot.find((x:any)=>x.id===a.question_id);if(q.type!=='essay')fail(400,'Chỉ chấm thủ công câu tự luận');const marked=essayGrade(q,v);if((v.expected_revision??0)!==a.grade_revision||(a.grade_revision>0||a.graded_by==='teacher')&&v.expected_revision===undefined)fail(409,'Điểm đã được cập nhật. Hãy tải lại bài làm.');if((a.grade_revision>0||a.graded_by==='teacher')&&!v.reason)fail(400,'Cần lý do sửa điểm');await tx.query('INSERT INTO grade_events(answer_id,actor_id,actor_name,before_score,after_score,before_feedback,after_feedback,reason,revision,before_criteria_scores,after_criteria_scores,rubric_snapshot) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[aid,req.user.id,req.user.full_name,a.score,marked.score,a.feedback,v.feedback,v.reason||'Chấm lần đầu',a.grade_revision+1,JSON.stringify(a.criteria_scores),JSON.stringify(marked.criteria_scores),JSON.stringify(q.rubric_criteria||[])]);await tx.query(`UPDATE answers SET score=$1,feedback=$2,graded_by='teacher',grade_revision=grade_revision+1,criteria_scores=$4 WHERE id=$3`,[marked.score,v.feedback,aid,JSON.stringify(marked.criteria_scores)]);await recalculate(tx,a.submission_id);await notify(tx,a.student_id,a.course_id,`grade:${aid}:${a.grade_revision+1}`,'Bài làm đã được giảng viên cập nhật',`/results/${a.submission_id}`);return a.submission_id;
 });return submissionResult(req.user,sid);}
}
export async function finalize(tx:Sql,s:any,answers:{question_id:string;answer_text:string}[]){
 for(const q of s.snapshot){const answer=answers.find(a=>a.question_id===q.id)?.answer_text || '';const score=q.type==='mcq'?scoreMcq(q.correct_answer,answer,q.points):null;await tx.query('INSERT INTO answers(submission_id,question_id,answer_text,score,graded_by,feedback) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',[s.id,q.id,answer,score,q.type==='mcq'?'auto':null,q.type==='mcq'?(score?'Đúng. ':'Chưa đúng. ')+q.explanation:null]);}
 await tx.query(`UPDATE submissions SET submitted_at=clock_timestamp(),status='submitted' WHERE id=$1`,[s.id]);await recalculate(tx,s.id);
}
export async function recalculate(tx:Sql,sid:string){await tx.query(`UPDATE submissions SET total_score=(SELECT COALESCE(sum(score),0) FROM answers WHERE submission_id=$1),status=CASE WHEN EXISTS(SELECT 1 FROM answers WHERE submission_id=$1 AND score IS NULL) THEN 'submitted' ELSE 'graded' END WHERE id=$1`,[sid]);}
export async function submissionResult(u:User,sid:string){
 const s=await db.transaction(async tx=>{
  const target=await one(tx,'SELECT e.course_id FROM submissions s JOIN exams e ON e.id=s.exam_id WHERE s.id=$1',[id(sid)]);if(!target)fail(404,'Không tìm thấy bài làm');await tx.query('SELECT id FROM courses WHERE id=$1 FOR SHARE',[target.course_id]);
  const s=await one(tx,'SELECT s.*,e.course_id,c.teacher_id,e.title AS exam_title,e.feedback_policy,e.feedback_released_at,GREATEST(e.close_at,COALESCE((SELECT max(x.close_at) FROM exam_extensions x WHERE x.exam_id=e.id AND x.active),e.close_at)) AS exam_close_at,u.full_name AS student_name FROM submissions s JOIN exams e ON e.id=s.exam_id JOIN users u ON u.id=s.student_id JOIN courses c ON c.id=e.course_id WHERE s.id=$1 FOR UPDATE OF s',[id(sid)]);if(!s)fail(404,'Không tìm thấy bài làm');if(u.id!==s.student_id)await accessCourse(u,s.course_id,true,tx);
  s.server_now=(await one(tx,'SELECT clock_timestamp() AS server_now')).server_now;
  if(s.status==='in_progress'&&new Date(s.server_now)>=new Date(s.deadline_at)){await finalize(tx,s,s.draft_answers);Object.assign(s,await one(tx,'SELECT status,submitted_at,total_score FROM submissions WHERE id=$1',[sid]));}
  return s;
 });
 const submitted=s.status!=='in_progress',released=(u.role==='admin'||u.role==='teacher'&&s.teacher_id===u.id)||reviewAvailable({...s,close_at:s.exam_close_at},new Date(s.server_now));const {snapshot,...publicSubmission}=s;
 const answers=submitted?await db.query('SELECT * FROM answers WHERE submission_id=$1 ORDER BY id',[sid]):[];
 return {...publicSubmission,...(!released?{total_score:null,status:submitted?'submitted':s.status}:{}),feedback_available:submitted&&released,questions:visibleQuestions(snapshot,submitted&&released),answers:released?answers:answers.map((a:any)=>({id:a.id,question_id:a.question_id,answer_text:a.answer_text,score:null,feedback:null,graded_by:null,grade_revision:a.grade_revision}))};
}
