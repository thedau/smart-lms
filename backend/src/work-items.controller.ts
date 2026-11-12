import {Controller,Get,Query,Req,Injectable,OnModuleInit,OnModuleDestroy} from '@nestjs/common';
import {z} from 'zod';
import {db,one,Sql} from './db';
import {parse,User} from './security';
import {scheduleScope} from './schedule';
export async function workItems(sql:Sql,u:User,page=1,courseId?:string){
 const scope=`${scheduleScope} AND c.archived_at IS NULL AND ($3::uuid IS NULL OR c.id=$3)`,params=[u.role,u.id,courseId||null];
 const cte=`WITH work AS(
 SELECT 'exam' AS kind,e.id,e.course_id,c.title AS course_title,e.title,COALESCE(s.deadline_at,d.close_at,e.close_at) AS due_at,CASE WHEN s.id IS NULL THEN 'Chưa làm' ELSE 'Đang làm' END AS state,('/exams/'||e.id) AS path,1 AS amount
 FROM exams e JOIN courses c ON c.id=e.course_id LEFT JOIN exam_deadlines d ON d.exam_id=e.id AND d.student_id=$2 LEFT JOIN submissions s ON s.exam_id=e.id AND s.student_id=$2 WHERE $1='student' AND ${scope} AND e.publication_state='published' AND COALESCE(d.close_at,e.close_at)>clock_timestamp() AND e.open_at<clock_timestamp()+interval '14 days' AND (s.id IS NULL OR s.status='in_progress')
 UNION ALL SELECT 'assignment',a.id,a.course_id,c.title,a.title,d.due_at,CASE WHEN s.draft_changed THEN 'Có thay đổi chưa nộp lại' WHEN s.id IS NULL THEN 'Chưa nộp' ELSE 'Đang soạn' END,('/courses/'||c.id||'?tab=assignments&assignment='||a.id),1
 FROM assignments a JOIN courses c ON c.id=a.course_id JOIN assignment_deadlines d ON d.assignment_id=a.id AND d.student_id=$2 LEFT JOIN assignment_submissions s ON s.assignment_id=a.id AND s.student_id=$2 WHERE $1='student' AND ${scope} AND a.publication_state='published' AND d.close_at>clock_timestamp() AND (s.id IS NULL OR s.status='draft' OR s.status='submitted' AND s.draft_changed)
 UNION ALL SELECT 'grade_exam',e.id,c.id,c.title,e.title,NULL::timestamptz,'Bài thi chờ chấm',('/courses/'||c.id||'?tab=submissions'),count(*)::int FROM submissions s JOIN exams e ON e.id=s.exam_id JOIN courses c ON c.id=e.course_id WHERE $1!='student' AND ${scope} AND s.status='submitted' GROUP BY e.id,c.id
 UNION ALL SELECT 'grade_assignment',a.id,c.id,c.title,a.title,NULL::timestamptz,'Bài tập chờ chấm',('/courses/'||c.id||'?tab=assignments&assignment='||a.id),count(*)::int FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id JOIN courses c ON c.id=a.course_id WHERE $1!='student' AND ${scope} AND s.status='submitted' GROUP BY a.id,c.id
 UNION ALL SELECT 'appeal',g.id,c.id,c.title,'Yêu cầu xem lại điểm',NULL::timestamptz,'Chờ phản hồi',('/courses/'||c.id||'?tab=appeals&appeal='||g.id),1 FROM grade_appeals g JOIN courses c ON c.id=g.course_id WHERE $1!='student' AND ${scope} AND g.status='open'
 UNION ALL SELECT 'discussion',t.id,c.id,c.title,t.title,NULL::timestamptz,'Câu hỏi chưa giải đáp',('/courses/'||c.id||'?tab=discussions&thread='||t.id),1 FROM discussion_threads t JOIN courses c ON c.id=t.course_id WHERE $1!='student' AND ${scope} AND NOT t.resolved AND t.archived_at IS NULL)
 `;
 return {items:await sql.query(`${cte} SELECT *,due_at<clock_timestamp() AS overdue,due_at<=clock_timestamp()+interval '24 hours' AS soon FROM work ORDER BY due_at ASC NULLS LAST,kind,id LIMIT 25 OFFSET $4`,[...params,(page-1)*25]),...(await one(sql,`${cte} SELECT count(*)::int AS total,COALESCE(sum(amount),0)::int AS actions FROM work`,params)),page};
}
@Controller() export class WorkItemsController {@Get('work-items') list(@Req() req:any,@Query() raw:unknown){const v=parse(z.object({course_id:z.uuid().optional(),page:z.coerce.number().int().min(1).max(10000).default(1)}),raw);return db.transaction('REPEATABLE READ',tx=>workItems(tx,req.user,v.page,v.course_id));}}
export async function createDeadlineReminders(sql:Sql){return sql.query(`WITH pending AS(
 SELECT d.student_id AS user_id,a.course_id,'due:assignment:'||a.id||':'||extract(epoch FROM d.due_at)::text AS event_key,'Bài tập sắp đến hạn' AS title,a.title||' · Hạn đúng giờ: '||to_char(d.due_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI')||' UTC' AS body,'/courses/'||a.course_id||'?tab=assignments&assignment='||a.id AS path
 FROM assignment_deadlines d JOIN assignments a ON a.id=d.assignment_id JOIN courses c ON c.id=a.course_id JOIN users u ON u.id=d.student_id LEFT JOIN assignment_submissions s ON s.assignment_id=a.id AND s.student_id=d.student_id
 WHERE u.role='student' AND c.archived_at IS NULL AND a.publication_state='published' AND d.due_at>clock_timestamp() AND d.due_at<=clock_timestamp()+interval '24 hours' AND (s.id IS NULL OR s.status='draft')
 UNION ALL SELECT en.student_id,e.course_id,'due:exam:'||e.id||':'||extract(epoch FROM COALESCE(s.deadline_at,d.close_at,e.close_at))::text,'Bài kiểm tra sắp đến hạn',e.title||' · Hạn: '||to_char(COALESCE(s.deadline_at,d.close_at,e.close_at) AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI')||' UTC','/exams/'||e.id
 FROM exams e JOIN courses c ON c.id=e.course_id JOIN enrollments en ON en.course_id=c.id JOIN users u ON u.id=en.student_id JOIN exam_deadlines d ON d.exam_id=e.id AND d.student_id=en.student_id LEFT JOIN submissions s ON s.exam_id=e.id AND s.student_id=en.student_id
 WHERE u.role='student' AND c.archived_at IS NULL AND e.publication_state='published' AND (s.id IS NULL OR s.status='in_progress') AND COALESCE(s.deadline_at,d.close_at,e.close_at)>clock_timestamp() AND COALESCE(s.deadline_at,d.close_at,e.close_at)<=clock_timestamp()+interval '24 hours')
 INSERT INTO notifications(user_id,course_id,event_key,title,body,path) SELECT p.* FROM pending p WHERE NOT EXISTS(SELECT 1 FROM notifications n WHERE n.user_id=p.user_id AND n.event_key=p.event_key) ORDER BY p.event_key,p.user_id LIMIT 500 ON CONFLICT(user_id,event_key) DO NOTHING RETURNING id`);}
@Injectable() export class DeadlineReminderWorker implements OnModuleInit,OnModuleDestroy {
 private timer?:ReturnType<typeof setInterval>;private running=false;
 onModuleInit(){this.timer=setInterval(()=>void this.tick(),60000);void this.tick();}
 onModuleDestroy(){if(this.timer)clearInterval(this.timer);}
 async tick(){if(this.running)return;this.running=true;try{await createDeadlineReminders(db);}catch(e){console.error(JSON.stringify({event:'deadline_reminder_failed',message:e instanceof Error?e.message:'Unknown'}));}finally{this.running=false;}}
}
