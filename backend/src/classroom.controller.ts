import {Body,Controller,Get,Param,Patch,Post,Put,Query,Req,Res} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {db,one,Sql} from './db';
import {accessCourse,fail,parse,requireRole,title} from './security';
import {gradebookCsv,gradeStates,readGradebook} from './gradebook';
import {announcementVersion,lockAnnouncement,readAnnouncements} from './announcements';
import {coursePath,notifyCourse} from './teaching-common';
const filters=z.object({exam_id:z.uuid(),q:z.string().trim().max(120).default(''),status:z.enum(['all',...gradeStates]).default('all'),page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(100).default(25)});
const content=z.object({title,body:z.string().trim().min(1).max(10000)});
const revision=z.number().int().min(1).max(2147483646);
async function gradeAccess(sql:Sql,user:any,courseId:string,examId:string){
 await accessCourse(user,courseId,true,sql);
 if(!await one(sql,'SELECT 1 FROM exams WHERE id=$1 AND course_id=$2',[examId,courseId]))fail(404,'Bài kiểm tra không thuộc khóa học này');
}
@ApiTags('Classroom') @ApiBearerAuth() @Controller()
export class ClassroomController {
 @Get('courses/:id/gradebook') async gradebook(@Req() req:any,@Param('id') courseId:string,@Query() query:unknown){
  const filter=parse(filters,query);
  return db.transaction('REPEATABLE READ',async tx=>{
   await gradeAccess(tx,req.user,courseId,filter.exam_id);
   const now=(await one(tx,'SELECT clock_timestamp() AS now')).now;
   return readGradebook(tx,courseId,filter,now);
  });
 }
 @Get('courses/:id/gradebook.csv') async exportGrades(@Req() req:any,@Param('id') courseId:string,@Query() query:unknown,@Res() res:any){
  const filter=parse(filters,query);
  const csv=await db.transaction('REPEATABLE READ',async tx=>{
   await gradeAccess(tx,req.user,courseId,filter.exam_id);
   const now=(await one(tx,'SELECT clock_timestamp() AS now')).now;
   const page=await readGradebook(tx,courseId,{...filter,page:1,limit:5000},now);
   if(page.total>5000)fail(409,'Kết quả vượt 5.000 dòng. Hãy lọc hẹp hơn trước khi xuất CSV.');
   return gradebookCsv(page.items);
  });
  res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="gradebook-${filter.exam_id}.csv"`,'Cache-Control':'private, no-store'}).send(csv);
 }
 @Get('courses/:id/announcements') announcements(@Req() req:any,@Param('id') courseId:string,@Query() query:unknown){
  const page=parse(z.object({page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(50).default(10),status:z.enum(['active','archived']).default('active')}),query);
  return readAnnouncements(db,req.user,courseId,page.page,page.limit,page.status==='archived');
 }
 @Post('courses/:id/announcements') async create(@Req() req:any,@Param('id') courseId:string,@Body() body:unknown){
  const data=parse(content.extend({request_id:z.uuid()}),body);
  return db.transaction(async tx=>{
   await accessCourse(req.user,courseId,true,tx);
   const inserted=await one(tx,`INSERT INTO course_announcements(course_id,author_id,title,body,request_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT(author_id,request_id) DO NOTHING RETURNING id`,[courseId,req.user.id,data.title,data.body,data.request_id]);
   const item=await one(tx,'SELECT * FROM course_announcements WHERE author_id=$1 AND request_id=$2',[req.user.id,data.request_id]);
   if(!inserted&&(item.course_id!==courseId||item.title!==data.title||item.body!==data.body))fail(409,'Mã lần lưu đã dùng cho thông báo khác. Hãy đóng form và kiểm tra danh sách trước khi tạo mới.');
   if(inserted)await notifyCourse(tx,courseId,req.user.id,`announcement:${item.id}:1`,'Có thông báo mới trong lớp',coursePath(courseId,'announcements'));
   return item;
  });
 }
 @Patch('announcements/:id') async edit(@Req() req:any,@Param('id') announcementId:string,@Body() body:unknown){
  const data=parse(content.extend({expected_revision:revision}),body);
  return db.transaction(async tx=>{
   const item=await lockAnnouncement(tx,req.user,announcementId);announcementVersion(item.revision,data.expected_revision);
   if(item.archived_at)fail(409,'Khôi phục thông báo trước khi chỉnh sửa.');
   await tx.query('UPDATE course_announcements SET title=$1,body=$2,revision=revision+1,updated_at=clock_timestamp() WHERE id=$3',[data.title,data.body,item.id]);
   await notifyCourse(tx,item.course_id,req.user.id,`announcement:${item.id}:${item.revision+1}`,'Thông báo lớp đã được cập nhật',coursePath(item.course_id,'announcements'));
   return one(tx,'SELECT * FROM course_announcements WHERE id=$1',[item.id]);
  });
 }
 @Post('announcements/:id/archive') async archive(@Req() req:any,@Param('id') announcementId:string,@Body() body:unknown){
  const data=parse(z.object({expected_revision:revision,archived:z.boolean()}),body);
  return db.transaction(async tx=>{
   const item=await lockAnnouncement(tx,req.user,announcementId);announcementVersion(item.revision,data.expected_revision);
   if(Boolean(item.archived_at)!==data.archived)await tx.query('UPDATE course_announcements SET archived_at=CASE WHEN $1::boolean THEN clock_timestamp() ELSE NULL END,revision=revision+1,updated_at=clock_timestamp() WHERE id=$2',[data.archived,item.id]);
   return one(tx,'SELECT * FROM course_announcements WHERE id=$1',[item.id]);
  });
 }
 @Put('announcements/:id/read') async markRead(@Req() req:any,@Param('id') announcementId:string,@Body() body:unknown){
  requireRole(req.user,'student');const data=parse(z.object({revision}),body);
  return db.transaction(async tx=>{
   const item=await lockAnnouncement(tx,req.user,announcementId,false);
   if(item.archived_at)fail(404,'Thông báo đã được lưu trữ.');announcementVersion(item.revision,data.revision);
   await tx.query('INSERT INTO announcement_reads(announcement_id,user_id,revision,read_at) VALUES($1,$2,$3,clock_timestamp()) ON CONFLICT(announcement_id,user_id) DO UPDATE SET revision=EXCLUDED.revision,read_at=EXCLUDED.read_at',[item.id,req.user.id,item.revision]);
   return {read:true,revision:item.revision};
  });
 }
}
