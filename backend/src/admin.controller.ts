import {Body,Controller,Get,Param,Patch,Query,Req} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {db,one} from './db';
import {fail,id,parse,requireRole} from './security';

const paging=z.object({q:z.string().trim().max(200).default(''),page:z.coerce.number().int().min(1).default(1),limit:z.coerce.number().int().min(1).max(100).default(20)});
// Escape SQL wildcard characters so a name search is literal and predictable.
const search=(q:string)=>`%${q.replace(/[\\%_]/g,'\\$&')}%`;
@ApiTags('Administration') @ApiBearerAuth() @Controller('admin')
export class AdminController {
 @Get('dashboard') async dashboard(@Req() req:any){
  requireRole(req.user,'admin');
  const users=await one(db,`SELECT count(*)::int AS total,count(*) FILTER(WHERE role='admin')::int AS admins,count(*) FILTER(WHERE role='teacher')::int AS teachers,count(*) FILTER(WHERE role='student')::int AS students FROM users`);
  const content=await one(db,`SELECT (SELECT count(*)::int FROM courses) AS courses,(SELECT count(*)::int FROM lessons) AS lessons,(SELECT count(*)::int FROM enrollments) AS enrollments,(SELECT count(*)::int FROM questions WHERE status='draft') AS draft_questions,(SELECT count(*)::int FROM submissions WHERE status='submitted') AS pending_grading,(SELECT count(*)::int FROM assignment_submissions WHERE status='submitted') AS pending_assignments`);
  const documents=await one(db,`SELECT count(*)::int AS total,count(*) FILTER(WHERE status='ready')::int AS ready,count(*) FILTER(WHERE status='failed')::int AS failed,count(*) FILTER(WHERE status IN ('uploaded','processing'))::int AS processing FROM documents`);
  const jobs=await one(db,`SELECT count(*)::int AS total,count(*) FILTER(WHERE status='done')::int AS done,count(*) FILTER(WHERE status='failed')::int AS failed,count(*) FILTER(WHERE status IN ('pending','running'))::int AS processing FROM document_jobs WHERE created_at>now()-interval '24 hours'`);
  const recent_users=await db.query('SELECT id,full_name,email,role,created_at FROM users ORDER BY created_at DESC,id LIMIT 5');
  const recent_courses=await db.query(`SELECT c.id,c.title,u.full_name AS teacher_name,(SELECT count(*)::int FROM enrollments en WHERE en.course_id=c.id) AS student_count FROM courses c JOIN users u ON u.id=c.teacher_id ORDER BY c.created_at DESC,c.id LIMIT 5`);
  const recent_failures=await db.query(`SELECT j.id,j.document_id,j.error,j.created_at,c.title AS course_title FROM document_jobs j LEFT JOIN courses c ON c.id=j.course_id WHERE j.status='failed' AND j.created_at>now()-interval '24 hours' ORDER BY j.created_at DESC,j.id LIMIT 5`);
  return {users,content,documents,jobs,recent_users,recent_courses,recent_failures,generated_at:new Date().toISOString()};
 }
 @Get('users') async users(@Req() req:any,@Query() query:unknown){
  requireRole(req.user,'admin');const v=parse(paging.extend({role:z.enum(['all','admin','teacher','student']).default('all')}),query);
  const where=`WHERE ($1='all' OR role=$1) AND (full_name ILIKE $2 OR email ILIKE $2)`;
  const total=await one(db,`SELECT count(*)::int AS total FROM users ${where}`,[v.role,search(v.q)]);
  const items=await db.query(`SELECT id,email,full_name,role,created_at,(SELECT count(*)::int FROM courses c WHERE c.teacher_id=users.id) AS course_count FROM users ${where} ORDER BY created_at DESC,id LIMIT $3 OFFSET $4`,[v.role,search(v.q),v.limit,(v.page-1)*v.limit]);
  return {...total,items,page:v.page,limit:v.limit};
 }
 @Get('courses') async courses(@Req() req:any,@Query() query:unknown){
  requireRole(req.user,'admin');const v=parse(paging,query);
  const where=`FROM courses c JOIN users u ON u.id=c.teacher_id WHERE c.title ILIKE $1 OR u.full_name ILIKE $1`;
  const total=await one(db,`SELECT count(*)::int AS total ${where}`,[search(v.q)]);
  const items=await db.query(`SELECT c.id,c.title,c.description,c.teacher_id,c.created_at,u.full_name AS teacher_name,u.role AS owner_role,(SELECT count(*)::int FROM enrollments en WHERE en.course_id=c.id) AS student_count,(SELECT count(*)::int FROM lessons l WHERE l.course_id=c.id) AS lesson_count,(SELECT count(*)::int FROM documents d WHERE d.course_id=c.id) AS document_count ${where} ORDER BY c.created_at DESC,c.id LIMIT $2 OFFSET $3`,[search(v.q),v.limit,(v.page-1)*v.limit]);
  return {...total,items,page:v.page,limit:v.limit};
 }
 @Patch('courses/:id/teacher') async assignTeacher(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){
  requireRole(req.user,'admin');const {teacher_id}=parse(z.object({teacher_id:z.uuid()}),body);
  return db.transaction(async tx=>{
   // Share the target-user lock with role updates: a student cannot become an owner through a race.
   const teacher=await one(tx,'SELECT id,role FROM users WHERE id=$1 FOR UPDATE',[teacher_id]);
   if(!teacher||teacher.role!=='teacher')fail(400,'Chỉ phân công cho tài khoản có vai trò Giảng viên');
   const course=await one(tx,'SELECT id,teacher_id FROM courses WHERE id=$1 FOR UPDATE',[id(cid)]);if(!course)fail(404,'Không tìm thấy khóa học');
   if(course.teacher_id!==teacher_id)await tx.query('UPDATE courses SET teacher_id=$1,invite_hash=NULL,invite_version=invite_version+1,access_version=access_version+1 WHERE id=$2',[teacher_id,cid]);
   return one(tx,'SELECT id,teacher_id,title,description,created_at,visibility,enrollment_open FROM courses WHERE id=$1',[cid]);
  });
 }
}
