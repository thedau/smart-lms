import {one,Sql} from './db';
import {accessCourse,fail,id,User} from './security';
export const isManager=(u:User,c:any)=>u.role==='admin'||u.role==='teacher'&&c.teacher_id===u.id;
export const reviewSql=(alias='e')=>`(${alias}.feedback_policy='immediate' OR (${alias}.feedback_policy='after_close' AND GREATEST(${alias}.close_at,COALESCE((SELECT max(x.close_at) FROM exam_extensions x WHERE x.exam_id=${alias}.id AND x.active),${alias}.close_at))<=clock_timestamp()) OR (${alias}.feedback_policy='manual' AND ${alias}.feedback_released_at IS NOT NULL))`;
export function reviewAvailable(e:any,now:Date){return e.feedback_policy==='immediate'||e.feedback_policy==='after_close'&&new Date(e.close_at)<=now||e.feedback_policy==='manual'&&Boolean(e.feedback_released_at);}
export async function notify(sql:Sql,userId:string,courseId:string,event:string,title:string,path:string,body=''){
 await sql.query('INSERT INTO notifications(user_id,course_id,event_key,title,path,body) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(user_id,event_key) DO NOTHING',[userId,courseId,event,title,path,body]);
}
export async function notifyCourse(sql:Sql,cid:string,actor:string,event:string,title:string,path:string){
 await sql.query(`INSERT INTO notifications(user_id,course_id,event_key,title,path)
 SELECT members.id,$1,$3,$4,$5 FROM (SELECT student_id AS id FROM enrollments WHERE course_id=$1 UNION SELECT teacher_id AS id FROM courses WHERE id=$1) members WHERE members.id!=$2
 ON CONFLICT(user_id,event_key) DO NOTHING`,[cid,actor,event,title,path]);
}
export async function activeCourse(sql:Sql,user:User,cid:string){
 await sql.query('SELECT id FROM courses WHERE id=$1 FOR SHARE',[id(cid)]);const c=await accessCourse(user,cid,false,sql);if(c.archived_at)fail(409,'Khóa học đã lưu trữ');return c;
}
export const coursePath=(cid:string,tab:string,extra='')=>`/courses/${cid}?tab=${tab}${extra}`;
