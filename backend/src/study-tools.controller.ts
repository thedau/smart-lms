import {Body,Controller,Delete,Get,Param,Patch,Post,Put,Query,Req} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {db,one} from './db';
import {accessCourse,fail,id,parse,requireRole,title} from './security';
import {accessSettings,checkVersion,inviteHash,joinWithInvite,lockCourse,newInvite,noteSource,ownedNote} from './course-access';
import {listNotes,listWrongAnswers,wrongBase} from './study-tools';
const version=z.number().int().min(0).max(2147483646),content=z.object({title,body:z.string().trim().min(1).max(20000)});
const pageSchema=z.object({page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(50).default(10),q:z.string().trim().max(120).default('')});
@ApiTags('Access and personal study') @ApiBearerAuth() @Controller()
export class StudyToolsController {
 @Post('courses/join') join(@Req() req:any,@Body() body:unknown){const data=parse(z.object({code:z.string().trim().regex(/^[A-Za-z0-9_-]{22}$/)}),body);return db.transaction(tx=>joinWithInvite(tx,req.user,data.code));}
 @Get('courses/:id/access') async settings(@Req() req:any,@Param('id') cid:string){const course=await accessCourse(req.user,cid,true);return accessSettings(course);}
 @Patch('courses/:id/access') settingsUpdate(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){
  const data=parse(z.object({expected_version:version,visibility:z.enum(['public','private']),enrollment_open:z.boolean()}),body);
  return db.transaction(async tx=>{const course=await lockCourse(tx,req.user,cid);checkVersion(course.access_version,data.expected_version);if(course.archived_at&&data.enrollment_open)fail(409,'Hãy khôi phục khóa học trước khi mở đăng ký');
   if(course.visibility!==data.visibility||course.enrollment_open!==data.enrollment_open)await tx.query('UPDATE courses SET visibility=$1,enrollment_open=$2,access_version=access_version+1,invite_hash=NULL,invite_version=invite_version+1 WHERE id=$3',[data.visibility,data.enrollment_open,cid]);
   return accessSettings(await one(tx,'SELECT * FROM courses WHERE id=$1',[cid]));
  });
 }
 @Post('courses/:id/invite') invite(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){
  const data=parse(z.object({expected_version:version}),body);
  return db.transaction(async tx=>{const course=await lockCourse(tx,req.user,cid);checkVersion(course.invite_version,data.expected_version);if(course.archived_at||course.visibility!=='private'||!course.enrollment_open)fail(409,'Chọn lớp riêng và mở đăng ký trước khi tạo mã');
   const code=newInvite();await tx.query('UPDATE courses SET invite_hash=$1,invite_version=invite_version+1 WHERE id=$2',[inviteHash(code),cid]);return {course_id:cid,code,invite_version:course.invite_version+1};
  });
 }
 @Post('courses/:id/invite/revoke') revoke(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){const data=parse(z.object({expected_version:version}),body);return db.transaction(async tx=>{const course=await lockCourse(tx,req.user,cid);checkVersion(course.invite_version,data.expected_version);await tx.query('UPDATE courses SET invite_hash=NULL,invite_version=invite_version+1 WHERE id=$1',[cid]);return {revoked:true};});}
 @Get('courses/:id/members') async members(@Req() req:any,@Param('id') cid:string,@Query() query:unknown){
  await accessCourse(req.user,cid,true);const page=parse(pageSchema,query),pattern='%'+page.q.replace(/[\\%_]/g,'\\$&')+'%';
  const where="FROM enrollments en JOIN users u ON u.id=en.student_id WHERE en.course_id=$1 AND (u.full_name ILIKE $2 ESCAPE '\\' OR u.email ILIKE $2 ESCAPE '\\')";
  const counts=await one(db,`SELECT count(*)::int AS total ${where}`,[cid,pattern]);const items=await db.query(`SELECT u.id,u.full_name,u.email,en.created_at ${where} ORDER BY lower(u.full_name),u.id LIMIT $3 OFFSET $4`,[cid,pattern,page.limit,(page.page-1)*page.limit]);return {items,...counts,page:page.page,limit:page.limit};
 }
 @Delete('courses/:id/members/:student') removeMember(@Req() req:any,@Param('id') cid:string,@Param('student') student:string){return db.transaction(async tx=>{await lockCourse(tx,req.user,cid);await tx.query('DELETE FROM enrollments WHERE course_id=$1 AND student_id=$2',[cid,id(student)]);return {removed:true};});}
 @Get('courses/:id/notes') async notes(@Req() req:any,@Param('id') cid:string,@Query() query:unknown){requireRole(req.user,'student');await accessCourse(req.user,cid);const page=parse(pageSchema.extend({status:z.enum(['active','archived']).default('active')}),query);return listNotes(db,req.user.id,cid,{...page,archived:page.status==='archived'});}
 @Post('courses/:id/notes') createNote(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){
  requireRole(req.user,'student');const data=parse(content.extend({request_id:z.uuid(),lesson_id:z.uuid().optional(),document_id:z.uuid().optional()}),body);
  return db.transaction(async tx=>{await accessCourse(req.user,cid,false,tx);const source=await noteSource(tx,cid,data.lesson_id,data.document_id);
   const inserted=await one(tx,'INSERT INTO study_notes(user_id,course_id,title,body,request_id,lesson_id,document_id,source_kind,source_label) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(user_id,request_id) DO NOTHING RETURNING id',[req.user.id,cid,data.title,data.body,data.request_id,data.lesson_id||null,data.document_id||null,source.kind,source.label]);
   const item=await one(tx,'SELECT * FROM study_notes WHERE user_id=$1 AND request_id=$2',[req.user.id,data.request_id]);if(!inserted&&(item.course_id!==cid||item.title!==data.title||item.body!==data.body||item.lesson_id!==(data.lesson_id||null)||item.document_id!==(data.document_id||null)))fail(409,'Lần lưu trước đã tạo ghi chú khác. Kiểm tra danh sách trước khi tạo mới.');return item;
  });
 }
 @Patch('study-notes/:id') editNote(@Req() req:any,@Param('id') nid:string,@Body() body:unknown){const data=parse(content.extend({expected_revision:version}),body);return db.transaction(async tx=>{const note=await ownedNote(tx,req.user,nid);checkVersion(note.revision,data.expected_revision);if(note.archived_at)fail(409,'Khôi phục ghi chú trước khi sửa');await tx.query('UPDATE study_notes SET title=$1,body=$2,revision=revision+1,updated_at=clock_timestamp() WHERE id=$3',[data.title,data.body,nid]);return one(tx,'SELECT * FROM study_notes WHERE id=$1',[nid]);});}
 @Post('study-notes/:id/archive') archiveNote(@Req() req:any,@Param('id') nid:string,@Body() body:unknown){const data=parse(z.object({expected_revision:version,archived:z.boolean()}),body);return db.transaction(async tx=>{const note=await ownedNote(tx,req.user,nid);checkVersion(note.revision,data.expected_revision);if(Boolean(note.archived_at)!==data.archived)await tx.query('UPDATE study_notes SET archived_at=CASE WHEN $1::boolean THEN clock_timestamp() ELSE NULL END,revision=revision+1,updated_at=clock_timestamp() WHERE id=$2',[data.archived,nid]);return one(tx,'SELECT * FROM study_notes WHERE id=$1',[nid]);});}
 @Get('courses/:id/wrong-answers') async wrong(@Req() req:any,@Param('id') cid:string,@Query() query:unknown){requireRole(req.user,'student');await accessCourse(req.user,cid);const page=parse(pageSchema.extend({review:z.enum(['all','reviewed','unreviewed']).default('unreviewed')}),query);return listWrongAnswers(db,req.user.id,cid,page);}
 @Put('wrong-answers/:id/review') review(@Req() req:any,@Param('id') aid:string,@Body() body:unknown){requireRole(req.user,'student');const data=parse(z.object({reviewed:z.boolean()}),body);return db.transaction(async tx=>{
  const row=await one(tx,`SELECT e.course_id ${wrongBase.replace('e.course_id=$2','a.id=$2')}`,[req.user.id,id(aid)]);if(!row)fail(404,'Không tìm thấy câu sai trong bài đã nộp của bạn');await accessCourse(req.user,row.course_id,false,tx);
  if(data.reviewed)await tx.query('INSERT INTO wrong_answer_reviews(answer_id,user_id,reviewed_at) VALUES($1,$2,clock_timestamp()) ON CONFLICT(answer_id,user_id) DO UPDATE SET reviewed_at=EXCLUDED.reviewed_at',[aid,req.user.id]);else await tx.query('DELETE FROM wrong_answer_reviews WHERE answer_id=$1 AND user_id=$2',[aid,req.user.id]);return {reviewed:data.reviewed};
 });}
}
