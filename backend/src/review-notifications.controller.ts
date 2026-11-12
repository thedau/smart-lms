import {Body,Controller,Get,Param,Post,Query,Req} from '@nestjs/common';
import {z} from 'zod';
import {db,one} from './db';
import {accessCourse,fail,id,parse} from './security';
import {lockCourse} from './course-access';
import {coursePath,notifyCourse,reviewAvailable} from './teaching-common';
const visibility=`(c.teacher_id=$1 OR $2='admin' OR EXISTS(SELECT 1 FROM enrollments en WHERE en.course_id=c.id AND en.student_id=$1))`;
@Controller()
export class ReviewNotificationsController {
 @Post('exams/:id/feedback') async feedback(@Req() req:any,@Param('id') eid:string,@Body() body:unknown){
  const v=parse(z.object({policy:z.enum(['immediate','after_close','manual']),release:z.boolean().default(false),expected_revision:z.number().int().min(0)}),body);
  return db.transaction(async tx=>{const target=await one(tx,'SELECT course_id FROM exams WHERE id=$1',[id(eid)]);if(!target)fail(404,'Không tìm thấy đề');await lockCourse(tx,req.user,target.course_id);
   const exam=await one(tx,'SELECT * FROM exams WHERE id=$1 FOR UPDATE',[eid]);if(exam.revision!==v.expected_revision)fail(409,'Đề đã thay đổi. Hãy tải lại.');
   if(v.policy!=='manual'&&v.release)fail(400,'Chỉ công bố thủ công khi đã chọn chế độ thủ công');
   await tx.query('UPDATE exams SET feedback_policy=$1,feedback_released_at=CASE WHEN $2 THEN COALESCE(feedback_released_at,clock_timestamp()) ELSE NULL END,revision=revision+1 WHERE id=$3',[v.policy,v.release,eid]);
   const updated=await one(tx,'SELECT id,revision,feedback_policy,feedback_released_at FROM exams WHERE id=$1',[eid]);
   const now=new Date((await one(tx,'SELECT clock_timestamp() AS now')).now),extended=await one(tx,'SELECT max(close_at) AS close_at FROM exam_extensions WHERE exam_id=$1 AND active',[eid]);exam.close_at=new Date(Math.max(new Date(exam.close_at).getTime(),new Date(extended?.close_at||0).getTime()));
   if(!reviewAvailable(exam,now)&&reviewAvailable({...exam,...updated},now))await notifyCourse(tx,exam.course_id,req.user.id,`exam:${eid}:feedback:${updated.revision}`,'Đã công bố kết quả bài kiểm tra',coursePath(exam.course_id,'exams'));
   return updated;
  });
 }
 @Get('notifications/count') async count(@Req() req:any){return one(db,`SELECT count(*)::int AS unread_count FROM notifications n JOIN courses c ON c.id=n.course_id WHERE n.user_id=$1 AND n.read_at IS NULL AND ${visibility}`,[req.user.id,req.user.role]);}
 @Get('notifications') async list(@Req() req:any,@Query() raw:unknown){
  const v=parse(z.object({page:z.coerce.number().int().min(1).max(10000).default(1),unread:z.enum(['true','false']).default('false')}),raw),params=[req.user.id,req.user.role];
  const from=`FROM notifications n JOIN courses c ON c.id=n.course_id WHERE n.user_id=$1 AND ${visibility}`;
  return db.transaction('REPEATABLE READ',async tx=>({items:await tx.query(`SELECT n.id,n.course_id,n.title,n.body,n.path,n.read_at,n.created_at,c.title AS course_title ${from} AND ($3::boolean=false OR n.read_at IS NULL) ORDER BY n.created_at DESC,n.id DESC LIMIT 20 OFFSET $4`,[...params,v.unread==='true',(v.page-1)*20]),
   total:(await one(tx,`SELECT count(*)::int AS total ${from} AND ($3::boolean=false OR n.read_at IS NULL)`,[...params,v.unread==='true'])).total,
   unread_count:(await one(tx,`SELECT count(*)::int AS total ${from} AND n.read_at IS NULL`,params)).total,page:v.page,limit:20}));
 }
 @Post('notifications/:id/read') async read(@Req() req:any,@Param('id') nid:string){
  const row=await one(db,'SELECT course_id FROM notifications WHERE id=$1 AND user_id=$2',[id(nid),req.user.id]);if(!row)fail(404,'Không tìm thấy thông báo');await accessCourse(req.user,row.course_id);
  await db.query('UPDATE notifications SET read_at=COALESCE(read_at,clock_timestamp()) WHERE id=$1 AND user_id=$2',[nid,req.user.id]);return {ok:true};
 }
 @Post('notifications/read-all') async readAll(@Req() req:any){await db.query(`UPDATE notifications n SET read_at=clock_timestamp() FROM courses c WHERE c.id=n.course_id AND n.user_id=$1 AND n.read_at IS NULL AND ${visibility}`,[req.user.id,req.user.role]);return {ok:true};}
}
