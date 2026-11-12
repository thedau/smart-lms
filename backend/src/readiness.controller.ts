import {Body,Controller,Get,Param,Post,Query,Req} from '@nestjs/common';
import {z} from 'zod';
import {db,one} from './db';
import {changePassword,forgotPassword,logoutEverywhere,mailSettings,resetPassword} from './account-security';
import {Public,fail,parse} from './security';
import {lockCourse} from './course-access';
@Controller()
export class ReadinessController {
 @Public() @Get('auth/recovery-status') recoveryStatus(){return {available:Boolean(mailSettings())};}
 @Public() @Post('auth/forgot-password') forgot(@Body() body:unknown){return forgotPassword(body);}
 @Public() @Post('auth/reset-password') reset(@Body() body:unknown){return resetPassword(body);}
 @Post('auth/change-password') change(@Req() req:any,@Body() body:unknown){return changePassword(req.user.id,body);}
 @Post('auth/logout-all') logoutAll(@Req() req:any){return logoutEverywhere(req.user.id);}
 @Post('courses/:id/archive') archive(@Req() req:any,@Param('id') cid:string,@Body() body:unknown){
  const v=parse(z.object({archived:z.boolean(),expected_version:z.number().int().min(0)}),body);
  return db.transaction(async tx=>{const c=await lockCourse(tx,req.user,cid);if(c.lifecycle_version!==v.expected_version)fail(409,'Khóa học đã đổi. Hãy tải lại.');
   if(Boolean(c.archived_at)!==v.archived)await tx.query(`UPDATE courses SET archived_at=CASE WHEN $1 THEN clock_timestamp() ELSE NULL END,lifecycle_version=lifecycle_version+1,
    enrollment_open=false,invite_hash=NULL,access_version=access_version+1,invite_version=invite_version+1 WHERE id=$2`,[v.archived,cid]);
   return one(tx,'SELECT id,archived_at,lifecycle_version FROM courses WHERE id=$1',[cid]);});
 }
 @Get('search') async search(@Req() req:any,@Query() raw:unknown){
  const v=parse(z.object({q:z.string().trim().min(2).max(120),page:z.coerce.number().int().min(1).max(10000).default(1),include_archived:z.enum(['true','false']).default('false')}),raw);
  // Escape wildcards so %, _ and backslashes are literal user text.
  const term='%'+v.q.replace(/[\\%_]/g,'\\$&')+'%',params=[req.user.role,req.user.id,term,v.include_archived==='true'];
  const cte=`WITH scoped AS(SELECT c.id,c.title FROM courses c WHERE ($4::boolean OR c.archived_at IS NULL)
   AND ($1='admin' OR ($1='teacher' AND c.teacher_id=$2) OR EXISTS(SELECT 1 FROM enrollments en WHERE en.course_id=c.id AND en.student_id=$2))),
   matches AS(SELECT l.id,'lesson' AS kind,l.course_id,c.title AS course_title,l.title,left(l.content,300) AS snippet
    FROM lessons l JOIN scoped c ON c.id=l.course_id WHERE l.title ILIKE $3 ESCAPE E'\\\\' OR l.topic ILIKE $3 ESCAPE E'\\\\' OR l.content ILIKE $3 ESCAPE E'\\\\'
    UNION ALL SELECT d.id,'document',d.course_id,c.title,d.filename,left(COALESCE(hit.content,''),300)
    FROM documents d JOIN scoped c ON c.id=d.course_id LEFT JOIN LATERAL(SELECT ch.content FROM document_chunks ch WHERE ch.document_id=d.id AND ch.content ILIKE $3 ESCAPE E'\\\\' ORDER BY ch.chunk_index LIMIT 1) hit ON true
    WHERE d.filename ILIKE $3 ESCAPE E'\\\\' OR (d.status='ready' AND hit.content IS NOT NULL))`;
  return db.transaction('REPEATABLE READ',async tx=>({items:await tx.query(`${cte} SELECT * FROM matches ORDER BY lower(title),kind,id LIMIT 20 OFFSET $5`,[...params,(v.page-1)*20]),
   total:(await one(tx,`${cte} SELECT count(*)::int AS total FROM matches`,params)).total,page:v.page,limit:20}));
 }
}
