import {reviewSql,notifyCourse,coursePath} from './teaching-common';
import {Body,Controller,Delete,Get,Param,Patch,Post,Put,Req} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {db,one,Sql} from './db';
import {accessCourse,credentials,fail,hash,id,login,parse,Public,refresh,register,requireRole,title,User} from './security';
import {config} from './config';
import {courseSchema,lessonSchema,priority,questionSchema} from './domain';
import {joinPublic,lockCourse} from './course-access';
@ApiTags('Learning management')
@ApiBearerAuth()
@Controller()
export class CoreController {
 @Public() @Get('health') async health(){await db.query('SELECT 1');return {status:'ok',database:'connected',build_revision:process.env.RENDER_GIT_COMMIT?.slice(0,12)||null,llm_provider:config.llm,embedding_provider:config.embedding,mode:config.llm==='demo'?'demo-deterministic':'live-ai'};}
 @Public() @Post('auth/register') register(@Body() body:unknown){return register(body);}
 @Public() @Post('auth/login') login(@Body() body:unknown){return login(body);}
 @Public() @Post('auth/refresh') refresh(@Body() body:unknown){return refresh(body);}
 @Post('auth/logout') async logout(@Req() req:any,@Body() body:any){
  const {refresh_token}=parse(z.object({refresh_token:z.string().min(30).max(300)}),body);
  await db.query('UPDATE refresh_tokens SET revoked_at=now() WHERE user_id=$1 AND token_hash=$2',[req.user.id,hash(refresh_token)]);return {ok:true};
 }
 @Get('me') me(@Req() req:any){return req.user;}
 @Patch('me') async profile(@Req() req:any,@Body() body:unknown){const data=parse(z.object({full_name:title}),body);return one(db,'UPDATE users SET full_name=$1 WHERE id=$2 RETURNING id,email,full_name,role,created_at',[data.full_name,req.user.id]);}
 @Get('users') users(@Req() req:any){requireRole(req.user,'admin');return db.query('SELECT id,email,full_name,role,created_at FROM users ORDER BY created_at DESC LIMIT 500');}
 @Patch('users/:id/role') async role(@Req() req:any,@Param('id') uid:string,@Body() body:unknown){
  requireRole(req.user,'admin');const {role}=parse(z.object({role:z.enum(['admin','teacher','student'])}),body);
  if(req.user.id===uid)fail(400,'Không được tự thay đổi vai trò của chính bạn');
  return db.transaction(async tx=>{
   const target=await one(tx,'SELECT id FROM users WHERE id=$1 FOR UPDATE',[id(uid)]);if(!target)fail(404,'Không tìm thấy tài khoản');
   if(role==='student'&&await one(tx,'SELECT 1 FROM courses WHERE teacher_id=$1 LIMIT 1',[uid]))fail(409,'Hãy phân công các khóa học cho giảng viên khác trước khi chuyển tài khoản này thành Sinh viên');
   await tx.query('UPDATE users SET role=$1 WHERE id=$2',[role,uid]);
   await tx.query('UPDATE refresh_tokens SET revoked_at=now() WHERE user_id=$1',[uid]);return one(tx,'SELECT id,email,full_name,role,created_at FROM users WHERE id=$1',[uid]);
  });
 }
 @Public() @Get('courses') courses(@Req() req:any){return listCourses(req.user);}
 @Get('courses/:id') async course(@Req() req:any,@Param('id') cid:string){const courses=await listCourses(req.user,id(cid));if(!courses[0])fail(404,'Không tìm thấy khóa học');return courses[0];}
 @Post('courses') async createCourse(@Req() req:any,@Body() body:unknown){requireRole(req.user,'teacher','admin');const v=parse(courseSchema,body);return one(db,'INSERT INTO courses(teacher_id,title,description,visibility,enrollment_open) VALUES($1,$2,$3,$4,$5) RETURNING id,teacher_id,title,description,created_at,visibility,enrollment_open',[req.user.id,v.title,v.description,v.visibility,v.enrollment_open]);}
 @Put('courses/:id') async updateCourse(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){const v=parse(courseSchema,body);return db.transaction(async tx=>{await lockCourse(tx,req.user,cid);await tx.query('UPDATE courses SET title=$1,description=$2 WHERE id=$3',[v.title,v.description,cid]);return one(tx,'SELECT id,teacher_id,title,description,created_at,visibility,enrollment_open FROM courses WHERE id=$1',[cid]);});}
 @Delete('courses/:id') async deleteCourse(@Req() req:any,@Param('id') cid:string){return db.transaction(async tx=>{await lockCourse(tx,req.user,cid);if(await one(tx,'SELECT 1 FROM submissions s JOIN exams e ON e.id=s.exam_id WHERE e.course_id=$1 UNION ALL SELECT 1 FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.course_id=$1 LIMIT 1',[cid]))fail(409,'Không thể xóa khóa học đã có bài làm hoặc bản nháp bài tập; hãy lưu trữ để giữ lịch sử điểm');await tx.query('DELETE FROM courses WHERE id=$1',[cid]);return {ok:true};});}
 @Post('courses/:id/enroll') enroll(@Req() req:any,@Param('id') cid:string){return db.transaction(tx=>joinPublic(tx,req.user,cid));}
 @Delete('courses/:id/enroll') async unenroll(@Req() req:any,@Param('id') cid:string){requireRole(req.user,'student');await db.query('DELETE FROM enrollments WHERE course_id=$1 AND student_id=$2',[id(cid),req.user.id]);return {enrolled:false};}
 @Get('courses/:id/lessons') async lessons(@Req() req:any,@Param('id') cid:string){await accessCourse(req.user,cid);return db.query('SELECT l.*,EXISTS(SELECT 1 FROM lesson_progress p WHERE p.lesson_id=l.id AND p.student_id=$2) AS completed FROM lessons l WHERE course_id=$1 ORDER BY order_no,id',[cid,req.user.id]);}
 @Post('courses/:id/lessons') async createLesson(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){await accessCourse(req.user,cid,true);const v=parse(lessonSchema,body);return db.transaction(async tx=>{const lesson=await one(tx,'INSERT INTO lessons(course_id,title,topic,content,order_no) VALUES($1,$2,$3,$4,$5) RETURNING *',[cid,v.title,v.topic,v.content,v.order_no]);await notifyCourse(tx,cid,req.user.id,`lesson:${lesson.id}:created`,'Có bài giảng mới',coursePath(cid,'lessons',`&lesson=${lesson.id}`));return lesson;});}
 @Patch('lessons/:id') async updateLesson(@Req() req:any,@Param('id') lid:string,@Body() body:unknown){const lesson=await one(db,'SELECT * FROM lessons WHERE id=$1',[id(lid)]);if(!lesson)fail(404,'Không tìm thấy bài giảng');await accessCourse(req.user,lesson.course_id,true);const v=parse(lessonSchema,{...lesson,...body as object});return one(db,'UPDATE lessons SET title=$1,topic=$2,content=$3,order_no=$4 WHERE id=$5 RETURNING *',[v.title,v.topic,v.content,v.order_no,lid]);}
 @Delete('lessons/:id') async deleteLesson(@Req() req:any,@Param('id') lid:string){const l=await one(db,'SELECT * FROM lessons WHERE id=$1',[id(lid)]);if(!l)fail(404,'Không tìm thấy bài giảng');await accessCourse(req.user,l.course_id,true);await db.query('DELETE FROM lessons WHERE id=$1',[lid]);return {ok:true};}
 @Post('lessons/:id/complete') async complete(@Req() req:any,@Param('id') lid:string){requireRole(req.user,'student');const l=await one(db,'SELECT * FROM lessons WHERE id=$1',[id(lid)]);if(!l)fail(404,'Không tìm thấy bài giảng');await accessCourse(req.user,l.course_id);await db.query('INSERT INTO lesson_progress(lesson_id,student_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[lid,req.user.id]);return {completed:true};}
 @Get('courses/:id/questions') async questions(@Req() req:any,@Param('id') cid:string){await accessCourse(req.user,cid,true);return db.query('SELECT * FROM questions WHERE course_id=$1 ORDER BY created_at DESC',[cid]);}
 @Post('courses/:id/questions') async createQuestion(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){await accessCourse(req.user,cid,true);const q=parse(questionSchema,body);if(q.document_id&&!await one(db,'SELECT 1 FROM documents WHERE id=$1 AND course_id=$2',[q.document_id,cid]))fail(400,'Tài liệu không thuộc khóa học');return insertQuestion(cid,q);}
 @Patch('questions/:id') async updateQuestion(@Req() req:any,@Param('id') qid:string,@Body() body:unknown){const q=await one(db,'SELECT * FROM questions WHERE id=$1',[id(qid)]);if(!q)fail(404,'Không tìm thấy câu hỏi');await accessCourse(req.user,q.course_id,true);const v=parse(questionSchema,{...q,...body as object});if(v.document_id&&!await one(db,'SELECT 1 FROM documents WHERE id=$1 AND course_id=$2',[v.document_id,q.course_id]))fail(400,'Tài liệu không thuộc khóa học');return one(db,'UPDATE questions SET type=$1,topic=$2,content=$3,options=$4,correct_answer=$5,rubric=$6,explanation=$7,status=$8,document_id=$9 WHERE id=$10 RETURNING *',[v.type,v.topic,v.content,JSON.stringify(v.options),v.correct_answer,v.rubric,v.explanation,v.status,v.document_id || null,qid]);}
 @Delete('questions/:id') async deleteQuestion(@Req() req:any,@Param('id') qid:string){const q=await one(db,'SELECT * FROM questions WHERE id=$1',[id(qid)]);if(!q)fail(404,'Không tìm thấy câu hỏi');await accessCourse(req.user,q.course_id,true);await db.query('DELETE FROM questions WHERE id=$1',[qid]);return {ok:true};}
 @Get('courses/:id/stats') async stats(@Req() req:any,@Param('id') cid:string){await accessCourse(req.user,cid,true);return courseStats(cid);}
 @Get('courses/:id/learning-path') async learningPath(@Req() req:any,@Param('id') cid:string){requireRole(req.user,'student');await accessCourse(req.user,cid);const lessons=await db.query('SELECT * FROM lessons WHERE course_id=$1 ORDER BY order_no',[cid]);const topics=await topicScores(cid,req.user.id);const grouped=[...new Set(lessons.map((l:any)=>l.topic))].map((topic:any)=>{const s=topics.find((t:any)=>t.topic===topic);return {topic,score:s?Number(s.score):null,priority:priority(s?Number(s.score):null),lessons:lessons.filter((l:any)=>l.topic===topic).map((l:any)=>({id:l.id,title:l.title}))};}).sort((a,b)=>(a.score??-1)-(b.score??-1));return {course_id:cid,topics:grouped,recommendation:'Ưu tiên chủ đề chưa học hoặc điểm dưới 60%, ôn bài giảng tương ứng rồi tự kiểm tra lại. Điểm dùng các câu đã được chấm.',provider:'rule-based'};}
 @Get('dashboard') async dashboard(@Req() req:any){
  const u:User=req.user;const courses=await listCourses(u,undefined,db,true);const relevant=courses.filter((c:any)=>!c.archived_at&&(u.role==='admin'||(u.role==='teacher'?c.teacher_id===u.id:c.enrolled)));
  const scope="($1='admin' OR ($1='teacher' AND c.teacher_id=$2) OR ($1='student' AND s.student_id=$2 AND "+reviewSql()+"))";
  const totals=await one(db,`SELECT count(*) FILTER(WHERE s.status!='in_progress')::int AS submissions,count(*) FILTER(WHERE s.status='submitted')::int AS pending_grading,avg(100*s.total_score/NULLIF(s.max_score,0)) FILTER(WHERE s.status='graded')::float AS average_score FROM submissions s JOIN exams e ON e.id=s.exam_id JOIN courses c ON c.id=e.course_id WHERE ${scope}`,[u.role,u.id]);
  const recent=await db.query(`SELECT s.id,s.exam_id,e.title AS exam_title,c.title AS course_title,c.id AS course_id,s.status,s.total_score,s.max_score,s.submitted_at,u.full_name AS student_name FROM submissions s JOIN exams e ON e.id=s.exam_id JOIN courses c ON c.id=e.course_id JOIN users u ON u.id=s.student_id WHERE ${scope} AND s.status!='in_progress' ORDER BY s.submitted_at DESC LIMIT 20`,[u.role,u.id]);
  const students=await one(db,`SELECT count(DISTINCT en.student_id)::int AS total FROM enrollments en JOIN courses c ON c.id=en.course_id WHERE $1='admin' OR ($1='teacher' AND c.teacher_id=$2) OR ($1='student' AND en.student_id=$2)`,[u.role,u.id]);
  const assignmentTotals=await one(db,`SELECT count(*) FILTER(WHERE s.attempt_no>0)::int AS total,count(*) FILTER(WHERE s.status='submitted')::int AS pending FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id JOIN courses c ON c.id=a.course_id WHERE ($1='admin' OR $1='teacher' AND c.teacher_id=$2 OR $1='student' AND s.student_id=$2)`,[u.role,u.id]);
  return {assignment_submissions:assignmentTotals.total,pending_assignment_grading:assignmentTotals.pending,role:u.role,courses:relevant,enrolled_courses:relevant,total_courses:relevant.length,total_students:students.total,total_submissions:totals.submissions,pending_grading:totals.pending_grading,average_score:totals.average_score,recent_submissions:recent,topics:[]};
 }
}
export async function listCourses(u?:User,cid?:string,sql:Sql=db,dashboard=false){return sql.query(`SELECT c.id,c.teacher_id,c.title,c.description,c.created_at,c.visibility,c.enrollment_open,c.archived_at,c.lifecycle_version,u.full_name AS teacher_name,
 EXISTS(SELECT 1 FROM enrollments n WHERE n.course_id=c.id AND n.student_id=$1) AS enrolled,
 (SELECT count(*)::int FROM lessons l WHERE l.course_id=c.id) AS lesson_count,
 (SELECT count(*)::int FROM documents d WHERE d.course_id=c.id) AS document_count,
 (SELECT count(*)::int FROM exams e WHERE e.course_id=c.id AND (e.publication_state='published' OR $2='admin' OR c.teacher_id=$1)) AS exam_count,
 (SELECT count(*)::int FROM enrollments n WHERE n.course_id=c.id) AS student_count,
 (SELECT count(*)::int FROM lesson_progress p JOIN lessons l ON l.id=p.lesson_id WHERE l.course_id=c.id AND p.student_id=$1) AS completed_lessons,
 CASE WHEN EXISTS(SELECT 1 FROM enrollments en WHERE en.course_id=c.id AND en.student_id=$1) THEN
 (SELECT count(*)::int FROM course_announcements a LEFT JOIN announcement_reads ar ON ar.announcement_id=a.id AND ar.user_id=$1
 WHERE a.course_id=c.id AND a.archived_at IS NULL AND COALESCE(ar.revision,0)<a.revision) ELSE 0 END AS unread_announcements
 FROM courses c JOIN users u ON u.id=c.teacher_id
 WHERE ($3::uuid IS NULL OR c.id=$3) AND (NOT $4::boolean OR c.archived_at IS NULL AND ($2='admin' OR $2='teacher' AND c.teacher_id=$1 OR $2='student' AND EXISTS(SELECT 1 FROM enrollments en WHERE en.course_id=c.id AND en.student_id=$1))) AND (c.archived_at IS NULL OR c.teacher_id=$1 OR $2='admin' OR EXISTS(SELECT 1 FROM enrollments en WHERE en.course_id=c.id AND en.student_id=$1)) AND (c.visibility='public' OR c.teacher_id=$1 OR $2='admin' OR EXISTS(SELECT 1 FROM enrollments en WHERE en.course_id=c.id AND en.student_id=$1))
 ORDER BY c.created_at DESC,c.id`,[u?.id||null,u?.role||'',cid||null,dashboard]);}
export async function insertQuestion(cid:string,q:any,sql:any=db){return one(sql,'INSERT INTO questions(course_id,document_id,type,topic,content,options,correct_answer,rubric,explanation,status,ai_generated) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *',[cid,q.document_id || null,q.type,q.topic,q.content,JSON.stringify(q.options),q.correct_answer,q.rubric || '',q.explanation || '',q.status || 'draft',q.ai_generated || false]);}
export async function topicScores(cid:string,studentId?:string){return db.query(`SELECT q->>'topic' AS topic,round((100*sum(a.score)/sum((q->>'points')::numeric))::numeric,1)::float AS score,count(*)::int AS answer_count FROM submissions s JOIN exams e ON e.id=s.exam_id CROSS JOIN LATERAL jsonb_array_elements(s.snapshot) q JOIN answers a ON a.submission_id=s.id AND a.question_id=(q->>'id')::uuid WHERE e.course_id=$1 AND a.score IS NOT NULL ${studentId?'AND s.student_id=$2 AND '+reviewSql():''} GROUP BY q->>'topic'`,studentId?[cid,studentId]:[cid]);}
export async function courseStats(cid:string){const summary=await one(db,`SELECT (SELECT count(*)::int FROM enrollments WHERE course_id=$1) AS student_count,count(*)::int AS submission_count,COALESCE(avg(100*s.total_score/s.max_score) FILTER(WHERE s.status='graded'),0)::float AS average_score FROM submissions s JOIN exams e ON e.id=s.exam_id WHERE e.course_id=$1`,[cid]);return {...summary,topics:await topicScores(cid),submissions:await db.query('SELECT s.id,s.exam_id,e.title AS exam_title,u.full_name AS student_name,u.email,s.status,s.total_score,s.max_score,s.submitted_at FROM submissions s JOIN exams e ON e.id=s.exam_id JOIN users u ON u.id=s.student_id WHERE e.course_id=$1 ORDER BY s.started_at DESC',[cid])};}
