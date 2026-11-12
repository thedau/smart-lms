import {Body,Controller,Delete,Get,Param,Patch,Post,Query,Req,Res,UploadedFile,UseInterceptors} from '@nestjs/common';
import {FileInterceptor} from '@nestjs/platform-express';
import {memoryStorage} from 'multer';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {db,one,Sql} from './db';
import {accessCourse,fail,id,parse,requireRole,title,User} from './security';
import {lockCourse} from './course-access';
import {activeCourse,coursePath,isManager,notify,notifyCourse} from './teaching-common';
import {fileBuffer,storeUpload} from './storage';

const version=z.number().int().min(0).max(2147483646);
const assignmentSchema=z.object({title,description:z.string().trim().max(20000).default(''),due_at:z.iso.datetime({offset:true}),close_at:z.iso.datetime({offset:true}),max_score:z.number().positive().max(100).default(10),allow_resubmit:z.boolean().default(true),publication_state:z.enum(['draft','published','archived']).default('draft')}).refine(v=>Date.parse(v.close_at)>=Date.parse(v.due_at),'Hạn cuối phải bằng hoặc sau hạn đúng giờ');
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const fields='a.id,a.course_id,a.title,a.description,a.due_at,a.close_at,a.max_score,a.allow_resubmit,a.publication_state,a.revision,a.created_at';
export async function assignmentAccess(sql:Sql,user:User,aid:string,write=false){const a=await one(sql,'SELECT * FROM assignments WHERE id=$1',[id(aid)]);if(!a)fail(404,'Không tìm thấy bài tập');const c=await accessCourse(user,a.course_id,write,sql);if(!isManager(user,c)&&a.publication_state==='draft')fail(404,'Không tìm thấy bài tập');return {a,c,manage:isManager(user,c)};}
async function editableSubmission(sql:Sql,user:User,aid:string,expected:number){
 requireRole(user,'student');const target=await one(sql,'SELECT course_id FROM assignments WHERE id=$1',[id(aid)]);if(!target)fail(404,'Không tìm thấy bài tập');await activeCourse(sql,user,target.course_id);
 const a=await one(sql,'SELECT *,clock_timestamp() AS server_now FROM assignments WHERE id=$1 FOR UPDATE',[aid]);
 if(a.publication_state!=='published'||new Date(a.server_now)>new Date(a.close_at))fail(409,'Bài tập chưa mở hoặc đã hết hạn nộp');
 await sql.query('INSERT INTO assignment_submissions(assignment_id,student_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[aid,user.id]);
 const s=await one(sql,'SELECT * FROM assignment_submissions WHERE assignment_id=$1 AND student_id=$2 FOR UPDATE',[aid,user.id]);
 if(s.revision!==expected)fail(409,'Bài nộp đã đổi ở nơi khác. Hãy tải lại.');
 if(s.status==='graded')fail(409,'Bài đã chấm. Hãy gửi yêu cầu xem lại điểm thay vì sửa bài.');
 if(s.status==='submitted'&&!a.allow_resubmit)fail(409,'Bài tập không cho phép nộp lại');return {a,s};
}
export async function gradeAssignment(sql:Sql,user:User,sid:string,v:{score:number;feedback:string;reason:string;expected_grade_revision:number;expected_attempt_no:number}){
 const target=await one(sql,'SELECT a.course_id,a.id AS assignment_id FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id WHERE s.id=$1',[id(sid)]);if(!target)fail(404,'Không tìm thấy bài nộp');await lockCourse(sql,user,target.course_id);
 const a=await one(sql,'SELECT * FROM assignments WHERE id=$1 FOR UPDATE',[target.assignment_id]),s=await one(sql,'SELECT * FROM assignment_submissions WHERE id=$1 FOR UPDATE',[sid]);
 if(s.status==='draft'||s.attempt_no!==v.expected_attempt_no||s.grade_revision!==v.expected_grade_revision)fail(409,'Sinh viên đã nộp lại hoặc điểm đã đổi. Hãy tải lại.');if(v.score>a.max_score)fail(400,'Điểm vượt điểm tối đa');
 await sql.query('INSERT INTO assignment_grade_events(submission_id,attempt_no,actor_id,actor_name,before_score,after_score,before_feedback,after_feedback,reason,revision) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[sid,s.attempt_no,user.id,user.full_name,s.score,v.score,s.feedback,v.feedback,v.reason,s.grade_revision+1]);
 await sql.query("UPDATE assignment_submissions SET status='graded',score=$1,feedback=$2,grade_revision=grade_revision+1 WHERE id=$3",[v.score,v.feedback,sid]);
 await sql.query('UPDATE assignment_attempts SET score=$1,feedback=$2 WHERE submission_id=$3 AND attempt_no=$4',[v.score,v.feedback,sid,s.attempt_no]);
 await notify(sql,s.student_id,a.course_id,`assignment-grade:${sid}:${s.grade_revision+1}`,'Bài tập đã có cập nhật điểm',coursePath(a.course_id,'assignments',`&assignment=${a.id}`));return {ok:true};
}
@Controller()
export class AssignmentsController {
 @Get('courses/:id/assignments') async list(@Req() req:any,@Param('id') cid:string){const c=await accessCourse(req.user,cid),manage=isManager(req.user,c);return db.query(`SELECT ${fields},s.status AS my_status,s.revision AS my_revision,s.score AS my_score,s.submitted_at FROM assignments a LEFT JOIN assignment_submissions s ON s.assignment_id=a.id AND s.student_id=$2 WHERE a.course_id=$1 AND ($3::boolean OR a.publication_state!='draft') ORDER BY a.created_at DESC,a.id`,[cid,req.user.id,manage]);}
 @Post('courses/:id/assignments') async create(@Req() req:any,@Param('id') cid:string,@Body() raw:unknown){const v=parse(assignmentSchema,raw),{request_id}=parse(z.object({request_id:z.uuid()}),raw);
  return db.transaction(async tx=>{const c=await lockCourse(tx,req.user,cid);if(c.archived_at)fail(409,'Khóa học đã lưu trữ');const hash=digest(v),old=await one(tx,'SELECT id,course_id,digest FROM assignments WHERE created_by=$1 AND request_id=$2',[req.user.id,request_id]);if(old){if(old.course_id!==cid||old.digest!==hash)fail(409,'Mã tạo không khớp bài tập');return one(tx,`SELECT ${fields} FROM assignments a WHERE id=$1`,[old.id]);}
   const a=await one(tx,'INSERT INTO assignments(course_id,created_by,title,description,due_at,close_at,max_score,allow_resubmit,publication_state,request_id,digest) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id',[cid,req.user.id,v.title,v.description,v.due_at,v.close_at,v.max_score,v.allow_resubmit,v.publication_state,request_id,hash]);
   if(v.publication_state==='published')await notifyCourse(tx,cid,req.user.id,`assignment:${a.id}:published:0`,'Có bài tập mới',coursePath(cid,'assignments',`&assignment=${a.id}`));return one(tx,`SELECT ${fields} FROM assignments a WHERE id=$1`,[a.id]);});
 }
 @Patch('assignments/:id') async edit(@Req() req:any,@Param('id') aid:string,@Body() raw:unknown){const v=parse(assignmentSchema,raw),{expected_revision}=parse(z.object({expected_revision:version}),raw);return db.transaction(async tx=>{
  const {a:target}=await assignmentAccess(tx,req.user,aid,true);const c=await lockCourse(tx,req.user,target.course_id),a=await one(tx,'SELECT * FROM assignments WHERE id=$1 FOR UPDATE',[aid]);if(a.revision!==expected_revision)fail(409,'Bài tập đã đổi. Hãy tải lại.');
  if(c.archived_at&&v.publication_state==='published')fail(409,'Hãy khôi phục khóa học trước');
  const started=await one(tx,'SELECT 1 FROM assignment_submissions WHERE assignment_id=$1 AND attempt_no>0 LIMIT 1',[aid]);
  if(started&&(a.max_score!==v.max_score||a.description!==v.description||a.title!==v.title||v.publication_state==='draft'))fail(409,'Đã có bài nộp: giữ đề/điểm tối đa, chỉ đổi hạn, chế độ nộp lại hoặc lưu trữ.');
  await tx.query('UPDATE assignments SET title=$1,description=$2,due_at=$3,close_at=$4,max_score=$5,allow_resubmit=$6,publication_state=$7,revision=revision+1 WHERE id=$8',[v.title,v.description,v.due_at,v.close_at,v.max_score,v.allow_resubmit,v.publication_state,aid]);
  if(v.publication_state==='published'&&a.publication_state!=='published')await notifyCourse(tx,a.course_id,req.user.id,`assignment:${aid}:published:${a.revision+1}`,'Bài tập đã được công bố',coursePath(a.course_id,'assignments',`&assignment=${aid}`));return {ok:true};});
 }
 @Get('assignments/:id') async detail(@Req() req:any,@Param('id') aid:string){const {a,c,manage}=await assignmentAccess(db,req.user,aid);const {digest,request_id,created_by,...assignment}=a;return {assignment:{...assignment,course_archived:Boolean(c.archived_at)},manage,server_now:new Date().toISOString()};}
 @Get('assignments/:id/mine') async mine(@Req() req:any,@Param('id') aid:string){requireRole(req.user,'student');await assignmentAccess(db,req.user,aid);const s=await one(db,'SELECT * FROM assignment_submissions WHERE assignment_id=$1 AND student_id=$2',[aid,req.user.id]);if(!s)return {submission:null,files:[],attempts:[],grade_history:[]};return this.readSubmission(s,req.user);}
 async readSubmission(s:any,user:User){
  const attempts=await db.query('SELECT attempt_no,text_answer,files,submitted_at,late,score,feedback FROM assignment_attempts WHERE submission_id=$1 ORDER BY attempt_no DESC',[s.id]);
  if(s.student_id!==user.id&&!attempts.length)fail(404,'Sinh viên chưa nộp bài tập');
  const currentFiles=await db.query('SELECT id,filename,size FROM assignment_files WHERE submission_id=$1 AND removed_at IS NULL ORDER BY created_at,id',[s.id]);
  const official=s.student_id!==user.id||s.status==='graded';
  return {submission:official?{...s,text_answer:attempts[0].text_answer}:s,
   files:official?attempts[0].files:currentFiles,attempts,
   ...(s.student_id===user.id&&s.status==='graded'&&s.draft_changed?{unsubmitted_draft:{text_answer:s.text_answer,files:currentFiles}}:{}),
   grade_history:await db.query('SELECT actor_name,attempt_no,before_score,after_score,before_feedback,after_feedback,reason,revision,created_at FROM assignment_grade_events WHERE submission_id=$1 ORDER BY revision',[s.id])};
 }
 @Get('assignments/:id/submissions') async submissions(@Req() req:any,@Param('id') aid:string,@Query() raw:unknown){await assignmentAccess(db,req.user,aid,true);const v=parse(z.object({page:z.coerce.number().int().min(1).max(10000).default(1)}),raw);return {items:await db.query('SELECT s.id,s.assignment_id,s.student_id,s.status,s.draft_changed,s.revision,s.attempt_no,s.submitted_at,s.score,s.feedback,s.grade_revision,u.full_name,u.email FROM assignment_submissions s JOIN users u ON u.id=s.student_id WHERE s.assignment_id=$1 AND s.attempt_no>0 ORDER BY s.submitted_at DESC,s.id LIMIT 25 OFFSET $2',[aid,(v.page-1)*25]),total:(await one(db,'SELECT count(*)::int AS total FROM assignment_submissions WHERE assignment_id=$1 AND attempt_no>0',[aid])).total,page:v.page};}
 @Get('assignment-submissions/:id') async read(@Req() req:any,@Param('id') sid:string){const s=await one(db,'SELECT * FROM assignment_submissions WHERE id=$1',[id(sid)]);if(!s)fail(404,'Không tìm thấy bài nộp');await assignmentAccess(db,req.user,s.assignment_id,s.student_id!==req.user.id);return this.readSubmission(s,req.user);}
 @Patch('assignments/:id/mine') async save(@Req() req:any,@Param('id') aid:string,@Body() raw:unknown){const v=parse(z.object({text_answer:z.string().max(20000),expected_revision:version}),raw);return db.transaction(async tx=>{const {s}=await editableSubmission(tx,req.user,aid,v.expected_revision);await tx.query("UPDATE assignment_submissions SET text_answer=$1,draft_changed=attempt_no>0,revision=revision+1 WHERE id=$2",[v.text_answer,s.id]);return one(tx,'SELECT revision FROM assignment_submissions WHERE id=$1',[s.id]);});}
 @Post('assignments/:id/files') @UseInterceptors(FileInterceptor('file',{storage:memoryStorage(),limits:{fileSize:10*1024*1024,files:1}})) async upload(@Req() req:any,@Param('id') aid:string,@Body() raw:unknown,@UploadedFile() file:Express.Multer.File){
  const v=parse(z.object({expected_revision:z.coerce.number().int().min(0),request_id:z.uuid()}),raw);if(!file)fail(400,'Chọn tệp để nộp');
  return db.transaction(async tx=>{const target=await one(tx,'SELECT course_id FROM assignments WHERE id=$1',[id(aid)]);if(!target)fail(404,'Không tìm thấy bài tập');await activeCourse(tx,req.user,target.course_id);requireRole(req.user,'student');
   const old=await one(tx,'SELECT f.id,f.digest,f.filename,f.size FROM assignment_files f JOIN assignment_submissions s ON s.id=f.submission_id WHERE s.assignment_id=$1 AND s.student_id=$2 AND f.request_id=$3',[aid,req.user.id,v.request_id]),hash=digest([file.originalname,createHash('sha256').update(file.buffer).digest('hex')]);if(old){if(old.digest!==hash)fail(409,'Lần tải không khớp tệp cũ');return {id:old.id,filename:old.filename,size:old.size};}
   const {s,a}=await editableSubmission(tx,req.user,aid,v.expected_revision);if((await one(tx,'SELECT count(*)::int AS n FROM assignment_files WHERE submission_id=$1 AND removed_at IS NULL',[s.id])).n>=5)fail(409,'Tối đa 5 tệp mỗi bài nộp');
   const stored=await storeUpload(a.course_id,file),row=await one(tx,'INSERT INTO assignment_files(submission_id,filename,storage_key,size,request_id,digest) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,filename,size',[s.id,stored.filename,stored.key,file.buffer.length,v.request_id,hash]);await tx.query("UPDATE assignment_submissions SET draft_changed=attempt_no>0,revision=revision+1 WHERE id=$1",[s.id]);return row;
  });
 }
 @Delete('assignment-files/:id') async remove(@Req() req:any,@Param('id') fid:string,@Body() raw:unknown){const v=parse(z.object({expected_revision:version}),raw);return db.transaction(async tx=>{const target=await one(tx,'SELECT s.assignment_id FROM assignment_files f JOIN assignment_submissions s ON s.id=f.submission_id WHERE f.id=$1 AND s.student_id=$2',[id(fid),req.user.id]);if(!target)fail(404,'Không tìm thấy tệp');const {s}=await editableSubmission(tx,req.user,target.assignment_id,v.expected_revision);await tx.query('UPDATE assignment_files SET removed_at=COALESCE(removed_at,clock_timestamp()) WHERE id=$1',[fid]);await tx.query("UPDATE assignment_submissions SET draft_changed=attempt_no>0,revision=revision+1 WHERE id=$1",[s.id]);return {ok:true};});}
 @Get('assignment-files/:id/download') async download(@Req() req:any,@Param('id') fid:string,@Res() res:any){const f=await one(db,'SELECT f.*,s.student_id,s.assignment_id FROM assignment_files f JOIN assignment_submissions s ON s.id=f.submission_id WHERE f.id=$1',[id(fid)]);if(!f)fail(404,'Không tìm thấy tệp');await assignmentAccess(db,req.user,f.assignment_id,f.student_id!==req.user.id);if(f.student_id!==req.user.id&&!await one(db,'SELECT 1 FROM assignment_attempts WHERE submission_id=$1 AND files @> $2::jsonb LIMIT 1',[f.submission_id,JSON.stringify([{id:fid}])]))fail(404,'Tệp chưa được sinh viên nộp');res.setHeader('Cache-Control','no-store');res.attachment(f.filename);res.type('application/octet-stream');res.send(await fileBuffer(f.storage_key));}
 @Post('assignments/:id/submit') async submit(@Req() req:any,@Param('id') aid:string,@Body() raw:unknown){const v=parse(z.object({expected_revision:version}),raw);return db.transaction(async tx=>{const {a,s}=await editableSubmission(tx,req.user,aid,v.expected_revision);const files=await tx.query('SELECT id,filename,size FROM assignment_files WHERE submission_id=$1 AND removed_at IS NULL ORDER BY created_at,id',[s.id]);if(!s.text_answer.trim()&&!files.length)fail(400,'Cần nội dung hoặc tệp bài làm');
  const now=(await one(tx,'SELECT clock_timestamp() AS now')).now;if(new Date(now)>new Date(a.close_at))fail(409,'Đã hết hạn nộp');
  await tx.query('INSERT INTO assignment_attempts(submission_id,attempt_no,text_answer,files,submitted_at,late) VALUES($1,$2,$3,$4,$5,$6)',[s.id,s.attempt_no+1,s.text_answer,JSON.stringify(files),now,new Date(now)>new Date(a.due_at)]);
  await tx.query("UPDATE assignment_submissions SET status='submitted',draft_changed=false,attempt_no=attempt_no+1,submitted_at=$1,score=NULL,feedback=NULL,revision=revision+1 WHERE id=$2",[now,s.id]);
  const c=await one(tx,'SELECT teacher_id FROM courses WHERE id=$1',[a.course_id]);await notify(tx,c.teacher_id,a.course_id,`assignment-submit:${s.id}:${s.attempt_no+1}`,'Sinh viên đã nộp bài tập',coursePath(a.course_id,'assignments',`&assignment=${aid}&submission=${s.id}`));return {ok:true,late:new Date(now)>new Date(a.due_at)};});}
 @Patch('assignment-submissions/:id/grade') grade(@Req() req:any,@Param('id') sid:string,@Body() raw:unknown){const v=parse(z.object({score:z.number().min(0).max(100),feedback:z.string().max(10000),reason:z.string().trim().min(3).max(1000),expected_grade_revision:version,expected_attempt_no:version}),raw);return db.transaction(tx=>gradeAssignment(tx,req.user,sid,v));}
}
