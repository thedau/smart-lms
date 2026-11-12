import {one,Sql} from './db';
import {User} from './security';
import {scheduleScope,ScheduleQuery} from './schedule';
export function unifiedParts(user:User,q:ScheduleQuery,now:Date){
 const params=[user.role,user.id,q.from,q.to,q.course_id||null,now,q.state];
 const cte=`WITH events AS (
 SELECT 'exam' AS kind,e.id,e.course_id,c.title AS course_title,e.title,e.open_at,COALESCE(d.close_at,e.close_at) AS close_at,COALESCE(d.close_at,e.close_at) AS due_at,COALESCE(d.duration_min,e.duration_min) AS duration_min,s.id AS submission_id,s.status AS submission_status,s.deadline_at,
 CASE WHEN s.status='graded' THEN 'graded' WHEN s.status='submitted' THEN 'submitted' WHEN s.status='in_progress' AND s.deadline_at<=$6 THEN 'expired' WHEN s.status='in_progress' THEN 'in_progress' WHEN COALESCE(d.close_at,e.close_at)<=$6 THEN 'closed' WHEN e.open_at>$6 THEN 'upcoming' ELSE 'open' END AS state
 FROM exams e JOIN courses c ON c.id=e.course_id LEFT JOIN exam_deadlines d ON d.exam_id=e.id AND d.student_id=$2 AND $1='student' LEFT JOIN submissions s ON s.exam_id=e.id AND s.student_id=$2 AND $1='student'
 WHERE ${scheduleScope} AND c.archived_at IS NULL AND e.publication_state='published'
 UNION ALL
 SELECT 'assignment',a.id,a.course_id,c.title,a.title,a.created_at,COALESCE(d.close_at,a.close_at),COALESCE(d.due_at,a.due_at),NULL::int,s.id,s.status,COALESCE(d.due_at,a.due_at),
 CASE WHEN s.status='graded' THEN 'graded' WHEN s.status='submitted' THEN 'submitted' WHEN COALESCE(d.close_at,a.close_at)<=$6 THEN 'closed' WHEN s.id IS NOT NULL THEN 'in_progress' ELSE 'open' END
 FROM assignments a JOIN courses c ON c.id=a.course_id LEFT JOIN assignment_deadlines d ON d.assignment_id=a.id AND d.student_id=$2 AND $1='student' LEFT JOIN assignment_submissions s ON s.assignment_id=a.id AND s.student_id=$2 AND $1='student'
 WHERE ${scheduleScope} AND c.archived_at IS NULL AND a.publication_state='published'),
 filtered AS(SELECT * FROM events WHERE open_at<$4 AND close_at>$3 AND ($5::uuid IS NULL OR course_id=$5) AND ($7='all' OR state=$7))`;
 return {params,cte};
}
export async function unifiedItems(sql:Sql,u:User,q:ScheduleQuery,now:Date,all=false){const {params,cte}=unifiedParts(u,q,now);return sql.query(`${cte} SELECT * FROM filtered ORDER BY COALESCE(deadline_at,close_at),kind,id LIMIT $8 OFFSET $9`,[...params,all?2001:q.limit,all?0:(q.page-1)*q.limit]);}
export async function unifiedList(sql:Sql,u:User,q:ScheduleQuery,now:Date){const {params,cte}=unifiedParts(u,q,now);return {items:await unifiedItems(sql,u,q,now),...(await one(sql,`${cte} SELECT count(*)::int AS total FROM filtered`,params)),courses:await sql.query(`SELECT c.id,c.title FROM courses c WHERE ${scheduleScope} AND c.archived_at IS NULL ORDER BY lower(c.title),c.id`,[u.role,u.id]),server_now:now.toISOString(),page:q.page,limit:q.limit};}
