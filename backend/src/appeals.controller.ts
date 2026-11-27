import {criteriaSchema} from './rubric';
import {Body,Controller,Get,Param,Post,Query,Req} from '@nestjs/common';
import {z} from 'zod';
import {db,one,Sql} from './db';
import {accessCourse,fail,id,parse,requireRole,User} from './security';
import {lockCourse} from './course-access';
import {coursePath,isManager,notify,reviewAvailable} from './teaching-common';
import {gradeAssignment} from './assignments.controller';
import {recalculate} from './exams.controller';
const targetSchema=z.object({answer_id:z.uuid().optional(),assignment_submission_id:z.uuid().optional()}).refine(v=>Boolean(v.answer_id)!==Boolean(v.assignment_submission_id),'Chọn đúng một câu trả lời hoặc bài tập');
export async function appealTarget(sql:Sql,target:{answer_id?:string;assignment_submission_id?:string}){
 const now=new Date((await one(sql,'SELECT clock_timestamp() AS now')).now);
 if(target.answer_id){const a=await one(sql,`SELECT a.*,s.student_id,s.snapshot,s.submitted_at,e.id AS exam_id,e.course_id,e.title,GREATEST(e.close_at,COALESCE((SELECT max(x.close_at) FROM exam_extensions x WHERE x.exam_id=e.id AND x.active),e.close_at)) AS close_at,e.feedback_policy,e.feedback_released_at,
 (SELECT max(created_at) FROM grade_events ge WHERE ge.answer_id=a.id) AS graded_at FROM answers a JOIN submissions s ON s.id=a.submission_id JOIN exams e ON e.id=s.exam_id WHERE a.id=$1`,[target.answer_id]);if(!a)fail(404,'Không tìm thấy câu trả lời');const q=a.snapshot.find((q:any)=>q.id===a.question_id);if(!q)fail(409,'Không khôi phục được câu hỏi');
  const released=reviewAvailable(a,now),base=Math.max(new Date(a.graded_at||a.submitted_at).getTime(),a.feedback_policy==='after_close'?new Date(a.close_at).getTime():a.feedback_policy==='manual'?new Date(a.feedback_released_at||0).getTime():0);
  return {...a,kind:'exam',essay_rubric:q.rubric_criteria||[],max_score:q.points,grade_revision:a.grade_revision,deadline:new Date(base+7*86400000),released,now,path:`/results/${a.submission_id}`};
 }
 const s=await one(sql,`SELECT s.*,a.course_id,a.title,a.max_score,a.rubric,(SELECT max(created_at) FROM assignment_grade_events ge WHERE ge.submission_id=s.id) AS graded_at FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id WHERE s.id=$1`,[target.assignment_submission_id]);if(!s)fail(404,'Không tìm thấy bài nộp');return {...s,kind:'assignment',deadline:new Date(new Date(s.graded_at||s.submitted_at||now).getTime()+7*86400000),released:true,now,path:coursePath(s.course_id,'assignments',`&assignment=${s.assignment_id}`)};
}
@Controller()
export class AppealsController {
 @Get('grade-appeals/eligibility') async eligibility(@Req() req:any,@Query() raw:unknown){requireRole(req.user,'student');const v=parse(targetSchema,raw),t=await appealTarget(db,v);if(t.student_id!==req.user.id)fail(404,'Không tìm thấy bài làm của bạn');await accessCourse(req.user,t.course_id);
  if(!t.released)return {eligible:false,message:'Chưa đến thời điểm công bố kết quả'};if(t.score===null||t.kind==='assignment'&&t.status!=='graded')return {eligible:false,message:'Bài đang chờ chấm'};
  const old=await one(db,`SELECT id,status FROM grade_appeals WHERE student_id=$1 AND ${v.answer_id?'answer_id':'assignment_submission_id'}=$2 AND original_grade_revision=$3`,[req.user.id,v.answer_id||v.assignment_submission_id,t.grade_revision]);
  return {eligible:!old&&t.now<=t.deadline,message:old?'Đã gửi yêu cầu cho lần chấm này':t.now>t.deadline?'Đã hết hạn 7 ngày gửi yêu cầu':'Có thể gửi yêu cầu trong 7 ngày từ khi kết quả được công bố',score:t.score,max_score:t.max_score,grade_revision:t.grade_revision,deadline:t.deadline,existing:old||null};
 }
 @Post('grade-appeals') async create(@Req() req:any,@Body() raw:unknown){requireRole(req.user,'student');const v=parse(targetSchema.and(z.object({reason:z.string().trim().min(10).max(3000),expected_grade_revision:z.number().int().min(0)})),raw);
  return db.transaction(async tx=>{const preview=await appealTarget(tx,v);if(preview.student_id!==req.user.id)fail(404,'Không tìm thấy bài làm của bạn');await tx.query('SELECT id FROM courses WHERE id=$1 FOR SHARE',[preview.course_id]);const c=await accessCourse(req.user,preview.course_id,false,tx),t=await appealTarget(tx,v);
   if(!t.released||t.score===null||t.kind==='assignment'&&t.status!=='graded')fail(409,'Kết quả chưa được chấm hoặc công bố');if(t.now>t.deadline)fail(409,'Đã hết hạn 7 ngày gửi yêu cầu');if(t.grade_revision!==v.expected_grade_revision)fail(409,'Điểm đã đổi. Hãy tải lại trước khi gửi');
   const old=await one(tx,`SELECT id,reason FROM grade_appeals WHERE student_id=$1 AND ${v.answer_id?'answer_id':'assignment_submission_id'}=$2 AND original_grade_revision=$3`,[req.user.id,v.answer_id||v.assignment_submission_id,t.grade_revision]);if(old){if(old.reason!==v.reason)fail(409,'Đã có yêu cầu cho lần chấm này');return {id:old.id};}
   const a=await one(tx,'INSERT INTO grade_appeals(course_id,student_id,answer_id,assignment_submission_id,reason,original_score,original_grade_revision) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id',[t.course_id,req.user.id,v.answer_id||null,v.assignment_submission_id||null,v.reason,t.score,t.grade_revision]);
   if(!a)fail(409,'Yêu cầu đã được gửi ở nơi khác. Hãy tải lại');await notify(tx,c.teacher_id,t.course_id,`appeal:${a.id}`,'Có yêu cầu xem lại điểm',coursePath(t.course_id,'appeals',`&appeal=${a.id}`));return a;
  });
 }
 @Get('courses/:id/appeals') async list(@Req() req:any,@Param('id') cid:string,@Query() raw:unknown){const c=await accessCourse(req.user,cid),manage=isManager(req.user,c),v=parse(z.object({page:z.coerce.number().int().min(1).max(10000).default(1),status:z.enum(['all','open','accepted','rejected']).default('all')}),raw),params=[cid,manage,req.user.id,v.status],from="FROM grade_appeals a JOIN users u ON u.id=a.student_id WHERE a.course_id=$1 AND ($2::boolean OR a.student_id=$3) AND ($4='all' OR a.status=$4)";
  return {items:await db.query(`SELECT a.*,u.full_name AS student_name ${from} ORDER BY a.created_at DESC,a.id DESC LIMIT 25 OFFSET $5`,[...params,(v.page-1)*25]),total:(await one(db,`SELECT count(*)::int AS total ${from}`,params)).total,page:v.page,manage};
 }
 @Get('grade-appeals/:id') async read(@Req() req:any,@Param('id') aid:string){const a=await one(db,'SELECT a.*,u.full_name AS student_name FROM grade_appeals a JOIN users u ON u.id=a.student_id WHERE a.id=$1',[id(aid)]);if(!a)fail(404,'Không tìm thấy yêu cầu');const c=await accessCourse(req.user,a.course_id),manage=isManager(req.user,c);if(!manage&&a.student_id!==req.user.id)fail(404,'Không tìm thấy yêu cầu');const target=await appealTarget(db,{answer_id:a.answer_id||undefined,assignment_submission_id:a.assignment_submission_id||undefined});
  return {appeal:a,manage,target:{title:target.title,kind:target.kind,rubric:target.rubric||[],rubric_scores:target.rubric_scores||[],path:target.path,max_score:target.max_score,...(manage||target.released?{score:target.score,grade_revision:target.grade_revision,attempt_no:target.attempt_no}:{}),answer_text:target.kind==='exam'?target.answer_text:target.text_answer}};
 }
 @Post('grade-appeals/:id/decision') async decide(@Req() req:any,@Param('id') aid:string,@Body() raw:unknown){const v=parse(z.object({criteria:criteriaSchema.optional(),status:z.enum(['accepted','rejected']),decision:z.string().trim().min(10).max(5000),score:z.number().min(0).max(100).optional(),feedback:z.string().max(10000).default(''),expected_revision:z.number().int().min(0),expected_grade_revision:z.number().int().min(0)}),raw);
  return db.transaction(async tx=>{const preview=await one(tx,'SELECT course_id FROM grade_appeals WHERE id=$1',[id(aid)]);if(!preview)fail(404,'Không tìm thấy yêu cầu');await lockCourse(tx,req.user,preview.course_id);const a=await one(tx,'SELECT * FROM grade_appeals WHERE id=$1 FOR UPDATE',[aid]);if(a.revision!==v.expected_revision||a.status!=='open')fail(409,'Yêu cầu đã được xử lý hoặc thay đổi');const t=await appealTarget(tx,{answer_id:a.answer_id||undefined,assignment_submission_id:a.assignment_submission_id||undefined});if(t.grade_revision!==v.expected_grade_revision)fail(409,'Điểm đã thay đổi. Hãy tải lại để đối chiếu');
   if(v.status==='accepted'){
    if(v.score===undefined||v.score>t.max_score)fail(400,'Nhập điểm hợp lệ trong điểm tối đa');
    const reason=('Xem lại điểm: '+v.decision).slice(0,1000);
    if(t.kind==='assignment')await gradeAssignment(tx,req.user,a.assignment_submission_id,{score:v.score!,criteria:v.criteria,feedback:v.feedback,reason,expected_grade_revision:t.grade_revision,expected_attempt_no:t.attempt_no});
    else{
     const current=await one(tx,'SELECT a.grade_revision FROM answers a JOIN submissions s ON s.id=a.submission_id WHERE a.id=$1 FOR UPDATE OF a,s',[a.answer_id]);if(current.grade_revision!==v.expected_grade_revision)fail(409,'Điểm đã thay đổi');
     await tx.query('INSERT INTO grade_events(answer_id,actor_id,actor_name,before_score,after_score,before_feedback,after_feedback,reason,revision,before_criteria_scores,after_criteria_scores,rubric_snapshot) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[a.answer_id,req.user.id,req.user.full_name,t.score,v.score,t.feedback,v.feedback,reason,t.grade_revision+1,JSON.stringify(t.criteria_scores||[]),'[]',JSON.stringify(t.essay_rubric)]);
     await tx.query("UPDATE answers SET score=$1,feedback=$2,graded_by='teacher',grade_revision=grade_revision+1,criteria_scores='[]' WHERE id=$3",[v.score,v.feedback,a.answer_id]);await recalculate(tx,t.submission_id);
    }
   }
   await tx.query('UPDATE grade_appeals SET status=$1,decision=$2,decided_by=$3,resolved_at=clock_timestamp(),revision=revision+1 WHERE id=$4',[v.status,v.decision,req.user.id,aid]);await notify(tx,a.student_id,a.course_id,`appeal:${aid}:decision`,'Yêu cầu xem lại điểm đã có phản hồi',coursePath(a.course_id,'appeals',`&appeal=${aid}`));return {ok:true};
  });
 }
}
