import {z} from 'zod';
import {one,Sql} from './db';
import {User} from './security';

export const scheduleQuery=z.object({
 from:z.iso.datetime({offset:true}),to:z.iso.datetime({offset:true}),course_id:z.uuid().optional(),
 state:z.enum(['all','upcoming','open','closed','in_progress','expired','submitted','graded']).default('all'),
 page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(100).default(20),
}).refine(value=>Date.parse(value.to)>Date.parse(value.from)&&Date.parse(value.to)-Date.parse(value.from)<=93*86400000,{message:'Chọn khoảng thời gian trên 0 và tối đa 93 ngày'});
export type ScheduleQuery=z.infer<typeof scheduleQuery>;
export const scheduleScope=`($1='admin' OR ($1='teacher' AND c.teacher_id=$2) OR ($1='student' AND EXISTS(SELECT 1 FROM enrollments en WHERE en.course_id=c.id AND en.student_id=$2)))`;
function queryParts(user:User,query:ScheduleQuery,now:Date){
 const params=[user.role,user.id,query.from,query.to,query.course_id||null,now,query.state];
 const cte=`WITH scoped AS (SELECT e.id,e.course_id,c.title AS course_title,e.title,e.open_at,e.close_at,e.duration_min,
  s.id AS submission_id,s.status AS submission_status,s.deadline_at,
  CASE WHEN s.status='graded' THEN 'graded' WHEN s.status='submitted' THEN 'submitted'
   WHEN s.status='in_progress' AND s.deadline_at<=$6 THEN 'expired' WHEN s.status='in_progress' THEN 'in_progress'
   WHEN e.close_at<=$6 THEN 'closed' WHEN e.open_at>$6 THEN 'upcoming' ELSE 'open' END AS state
  FROM exams e JOIN courses c ON c.id=e.course_id
  LEFT JOIN submissions s ON s.exam_id=e.id AND s.student_id=$2 AND $1='student'
  WHERE ${scheduleScope} AND c.archived_at IS NULL AND e.publication_state='published' AND e.open_at<$4 AND e.close_at>$3 AND ($5::uuid IS NULL OR e.course_id=$5)),
  filtered AS (SELECT * FROM scoped WHERE $7='all' OR state=$7)`;
 return {params,cte};
}
export async function scheduleItems(sql:Sql,user:User,query:ScheduleQuery,now:Date,exportAll=false){
 const {params,cte}=queryParts(user,query,now);
 return sql.query(`${cte} SELECT * FROM filtered ORDER BY COALESCE(deadline_at,close_at),open_at,id LIMIT $8 OFFSET $9`,[...params,exportAll?2001:query.limit,exportAll?0:(query.page-1)*query.limit]);
}
export async function scheduleList(sql:Sql,user:User,query:ScheduleQuery,now:Date){
 const {params,cte}=queryParts(user,query,now);
 const count=await one(sql,`${cte} SELECT count(*)::int AS total FROM filtered`,params);
 const courses=await sql.query(`SELECT c.id,c.title FROM courses c WHERE ${scheduleScope} AND c.archived_at IS NULL ORDER BY lower(c.title),c.id`,[user.role,user.id]);
 return {items:await scheduleItems(sql,user,query,now),...count,courses,server_now:now.toISOString(),page:query.page,limit:query.limit};
}

const calendarDate=(value:string|Date)=>new Date(value).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
const calendarText=(value:string)=>value.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'');
// RFC 5545 folds at 75 UTF-8 octets; the continuation space counts towards the next line.
export function foldCalendarLine(value:string){
 const lines:string[]=[];let line='',length=0;
 for(const character of value){const bytes=Buffer.byteLength(character,'utf8');if(length+bytes>75){lines.push(line);line=' ';length=1;}line+=character;length+=bytes;}
 lines.push(line);return lines.join('\r\n');
}
export function scheduleCalendar(items:any[],now:Date){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Smart LMS//Exam Schedule//VI','CALSCALE:GREGORIAN'];
 for(const item of items){
  if(item.kind==='assignment'){lines.push('BEGIN:VEVENT',`UID:assignment-${item.id}@smart-lms`,`DTSTAMP:${calendarDate(now)}`,`DTSTART:${calendarDate(item.due_at)}`,`SUMMARY:${calendarText('Hạn bài tập: '+item.title)}`,`DESCRIPTION:${calendarText('Lớp: '+item.course_title+' · Hạn cuối nhận bài: '+new Date(item.close_at).toISOString()+'. Lịch nhập không tự đồng bộ.')}`,'CLASS:PRIVATE','END:VEVENT');continue;}
  const end=item.submission_status==='in_progress'?item.deadline_at:item.close_at;
  const description=`Lớp: ${item.course_title}\nThời lượng làm bài: ${item.duration_min} phút.\nĐây là khoảng mở bài; vào Smart LMS để xem trạng thái và thời hạn mới nhất. Tệp nhập không tự đồng bộ.`;
  lines.push('BEGIN:VEVENT',`UID:${item.id}@smart-lms`,`DTSTAMP:${calendarDate(now)}`,`DTSTART:${calendarDate(item.open_at)}`,`DTEND:${calendarDate(end)}`,
   `SUMMARY:${calendarText(item.title)}`,`DESCRIPTION:${calendarText(description)}`,'CLASS:PRIVATE','TRANSP:TRANSPARENT','END:VEVENT');
 }
 lines.push('END:VCALENDAR');return lines.map(foldCalendarLine).join('\r\n')+'\r\n';
}
