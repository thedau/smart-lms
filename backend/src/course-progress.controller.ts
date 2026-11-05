import {Controller,Get,Param,Query,Req,Res} from '@nestjs/common';
import {ApiBearerAuth,ApiTags} from '@nestjs/swagger';
import {db,one} from './db';
import {accessCourse,fail,id,parse} from './security';
import {courseProgressCsv,lessonProgressFilters,progressFilters,readCourseProgress,readStudentLessons} from './course-progress';
@ApiTags('Course progress') @ApiBearerAuth() @Controller()
export class CourseProgressController {
 @Get('courses/:id/progress') async list(@Req() req:any,@Param('id') cid:string,@Query() query:unknown){
  const filter=parse(progressFilters,query);return db.transaction('REPEATABLE READ',async tx=>{await accessCourse(req.user,cid,true,tx);const clock=await one(tx,'SELECT clock_timestamp() AS now');return readCourseProgress(tx,cid,filter,new Date(clock.now));});
 }
 @Get('courses/:id/progress.csv') async csv(@Req() req:any,@Param('id') cid:string,@Query() query:unknown,@Res() res:any){
  const filter=parse(progressFilters,query),csv=await db.transaction('REPEATABLE READ',async tx=>{await accessCourse(req.user,cid,true,tx);const clock=await one(tx,'SELECT clock_timestamp() AS now'),result=await readCourseProgress(tx,cid,{...filter,page:1,limit:5000},new Date(clock.now));if(result.total>5000)fail(409,'Danh sách vượt 5.000 sinh viên. Hãy tìm tên/email hoặc lọc trạng thái trước khi xuất.');return courseProgressCsv(result.items);});
  res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="progress-${cid}.csv"`,'Cache-Control':'private, no-store'}).send(csv);
 }
 @Get('courses/:id/progress/:student') async lessons(@Req() req:any,@Param('id') cid:string,@Param('student') student:string,@Query() query:unknown){
  const filter=parse(lessonProgressFilters,query);id(student);return db.transaction('REPEATABLE READ',async tx=>{await accessCourse(req.user,cid,true,tx);const result=await readStudentLessons(tx,cid,student,filter);if(!result)fail(404,'Sinh viên không còn trong danh sách đăng ký của lớp');return result;});
 }
}
