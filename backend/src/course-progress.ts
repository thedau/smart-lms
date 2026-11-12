import {z} from 'zod';
import {one,Sql} from './db';
import {csvCell} from './gradebook';
export const progressLabels={not_started:'Chưa đánh dấu bài nào',learning:'Đang hoàn thành bài giảng',complete:'Đã hoàn thành bài giảng',no_lessons:'Lớp chưa có bài giảng'};
export const progressFilters=z.object({q:z.string().trim().max(120).default(''),stage:z.enum(['all','not_started','learning','complete','no_lessons']).default('all'),sort:z.enum(['name','least','most']).default('least'),page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(100).default(25)});
export type ProgressFilters=z.infer<typeof progressFilters>;
export const lessonProgressFilters=z.object({status:z.enum(['all','completed','incomplete']).default('all'),page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(100).default(25)});
const base=`WITH lesson_totals AS (SELECT count(*)::int AS total_lessons FROM lessons WHERE course_id=$1),
 opened_exams AS (SELECT id FROM exams WHERE course_id=$1 AND publication_state!='draft' AND open_at<=$2),
 lesson_counts AS (SELECT p.student_id,count(*)::int AS completed_lessons,max(p.completed_at) AS last_completed_at FROM lesson_progress p JOIN lessons l ON l.id=p.lesson_id WHERE l.course_id=$1 GROUP BY p.student_id),
 exam_counts AS (SELECT s.student_id,count(*) FILTER(WHERE s.status IN ('submitted','graded'))::int AS submitted_exams,
  count(*) FILTER(WHERE s.status='submitted')::int AS pending_exams,
  count(*) FILTER(WHERE s.status='graded')::int AS graded_exams,
  count(*) FILTER(WHERE s.status='in_progress')::int AS in_progress_exams,
  avg(100*s.total_score/NULLIF(s.max_score,0)) FILTER(WHERE s.status='graded')::float AS average_percent
  FROM submissions s JOIN opened_exams e ON e.id=s.exam_id GROUP BY s.student_id),
 scoped AS (SELECT u.id AS student_id,u.full_name AS student_name,u.email,lt.total_lessons,
  COALESCE(lc.completed_lessons,0) AS completed_lessons,lc.last_completed_at,
  CASE WHEN lt.total_lessons=0 THEN NULL ELSE 100.0*COALESCE(lc.completed_lessons,0)/lt.total_lessons END::float AS lesson_percent,
  CASE WHEN lt.total_lessons=0 THEN 'no_lessons' WHEN COALESCE(lc.completed_lessons,0)=0 THEN 'not_started' WHEN lc.completed_lessons=lt.total_lessons THEN 'complete' ELSE 'learning' END AS stage,
  (SELECT count(*)::int FROM opened_exams) AS opened_exams,COALESCE(ec.submitted_exams,0) AS submitted_exams,
  COALESCE(ec.pending_exams,0) AS pending_exams,COALESCE(ec.graded_exams,0) AS graded_exams,COALESCE(ec.in_progress_exams,0) AS in_progress_exams,ec.average_percent
  FROM enrollments en JOIN users u ON u.id=en.student_id CROSS JOIN lesson_totals lt LEFT JOIN lesson_counts lc ON lc.student_id=u.id LEFT JOIN exam_counts ec ON ec.student_id=u.id WHERE en.course_id=$1)`;
export async function readCourseProgress(sql:Sql,courseId:string,filter:ProgressFilters,asOf:Date){
 const pattern='%'+filter.q.replace(/[\\%_]/g,'\\$&')+'%',params=[courseId,asOf,pattern,filter.stage];
 const cte=`${base}, filtered AS (SELECT * FROM scoped WHERE (student_name ILIKE $3 ESCAPE '\\' OR email ILIKE $3 ESCAPE '\\') AND ($4='all' OR stage=$4))`;
 const counts=await one(sql,`${cte} SELECT (SELECT count(*)::int FROM filtered) AS total,count(*)::int AS students,
  count(*) FILTER(WHERE stage='complete')::int AS completed_students,avg(lesson_percent)::float AS average_lesson_percent,
  (SELECT total_lessons FROM lesson_totals) AS total_lessons,(SELECT count(*)::int FROM opened_exams) AS opened_exams FROM scoped`,params);
 const order={name:'lower(student_name),student_id',least:'completed_lessons,lower(student_name),student_id',most:'completed_lessons DESC,lower(student_name),student_id'}[filter.sort];
 const items=await sql.query(`${cte} SELECT * FROM filtered ORDER BY ${order} LIMIT $5 OFFSET $6`,[...params,filter.limit,(filter.page-1)*filter.limit]);
 const {total,...summary}=counts;return {items,total,summary,page:filter.page,limit:filter.limit,as_of:asOf};
}
export async function readStudentLessons(sql:Sql,courseId:string,studentId:string,filter:z.infer<typeof lessonProgressFilters>){
 const student=await one(sql,'SELECT u.id,u.full_name,u.email FROM enrollments en JOIN users u ON u.id=en.student_id WHERE en.course_id=$1 AND en.student_id=$2',[courseId,studentId]);if(!student)return null;
 const where="FROM lessons l LEFT JOIN lesson_progress p ON p.lesson_id=l.id AND p.student_id=$2 WHERE l.course_id=$1 AND ($3='all' OR ($3='completed' AND p.lesson_id IS NOT NULL) OR ($3='incomplete' AND p.lesson_id IS NULL))",params=[courseId,studentId,filter.status];
 const count=await one(sql,`SELECT count(*)::int AS total ${where}`,params);
 const items=await sql.query(`SELECT l.id,l.title,l.topic,p.lesson_id IS NOT NULL AS completed,p.completed_at ${where} ORDER BY l.order_no,l.id LIMIT $4 OFFSET $5`,[...params,filter.limit,(filter.page-1)*filter.limit]);
 return {student,items,...count,page:filter.page,limit:filter.limit};
}
export function courseProgressCsv(items:any[]){
 const header=['STT','Họ tên','Email','Trạng thái bài giảng','Bài giảng hoàn thành','Tổng bài giảng','Tiến độ bài giảng (%)','Bài đã nộp','Bài kiểm tra đã mở','Bài chờ chấm','Bài đã chấm','Bài đang làm/chưa xác nhận hết giờ','Điểm trung bình bài đã chấm (%)','Lần đánh dấu bài gần nhất'];
 const number=(value:any)=>value==null?'':Number(Number(value).toFixed(2));
 const rows=items.map((row,index)=>[index+1,row.student_name,row.email,progressLabels[row.stage as keyof typeof progressLabels],row.completed_lessons,row.total_lessons,number(row.lesson_percent),row.submitted_exams,row.opened_exams,row.pending_exams,row.graded_exams,row.in_progress_exams,number(row.average_percent),row.last_completed_at?new Date(row.last_completed_at).toISOString():'']);
 return '\ufeff'+[header,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
