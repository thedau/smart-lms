import {one,Sql} from './db';
import {accessCourse,fail,id,User} from './security';

export async function readAnnouncements(sql:Sql,user:User,courseId:string,page:number,limit:number,archived=false){
 await accessCourse(user,courseId,archived,sql);
 const params=[courseId,user.id,archived];
 const counts=await one(sql,`SELECT count(*) FILTER(WHERE (a.archived_at IS NOT NULL)=$3)::int AS total,
  count(*) FILTER(WHERE a.archived_at IS NULL AND COALESCE(r.revision,0)<a.revision)::int AS unread_count
  FROM course_announcements a LEFT JOIN announcement_reads r ON r.announcement_id=a.id AND r.user_id=$2 WHERE a.course_id=$1`,params);
 const items=await sql.query(`SELECT a.id,a.course_id,a.title,a.body,a.revision,a.created_at,a.updated_at,a.archived_at,u.full_name AS author_name,
  COALESCE(r.revision,0)>=a.revision AS is_read FROM course_announcements a JOIN users u ON u.id=a.author_id
  LEFT JOIN announcement_reads r ON r.announcement_id=a.id AND r.user_id=$2
  WHERE a.course_id=$1 AND (a.archived_at IS NOT NULL)=$3 ORDER BY a.updated_at DESC,a.id DESC LIMIT $4 OFFSET $5`,[...params,limit,(page-1)*limit]);
 return {items,...counts,page,limit};
}
export async function lockAnnouncement(sql:Sql,user:User,announcementId:string,write=true){
 const item=await one(sql,`SELECT * FROM course_announcements WHERE id=$1 ${write?'FOR UPDATE':'FOR SHARE'}`,[id(announcementId)]);
 if(!item)fail(404,'Không tìm thấy thông báo');
 await accessCourse(user,item.course_id,write,sql);
 return item;
}
export function announcementVersion(current:number,expected:number){if(current!==expected)fail(409,'Thông báo đã thay đổi. Hãy tải lại trước khi tiếp tục.','ANNOUNCEMENT_CONFLICT');}
