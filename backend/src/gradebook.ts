import {Sql,one} from './db';
export const gradeStates=['not_started','missing','in_progress','expired','submitted','graded'] as const;
export type GradeState=typeof gradeStates[number];
export const gradeLabels:Record<GradeState,string>={not_started:'Chưa làm',missing:'Chưa làm, đã đóng',in_progress:'Đang làm',expired:'Hết giờ, chờ xác nhận',submitted:'Chờ chấm',graded:'Đã chấm xong'};
export type GradeFilter={exam_id:string;q:string;status:'all'|GradeState;page:number;limit:number};
const literalSearch=(value:string)=>'%'+value.replace(/[\\%_]/g,'\\$&')+'%';
export async function readGradebook(sql:Sql,courseId:string,filter:GradeFilter,asOf:Date){
 const params=[courseId,filter.exam_id,asOf,literalSearch(filter.q),filter.status];
 const base=`WITH roster AS (
  SELECT student_id FROM enrollments WHERE course_id=$1
  UNION SELECT student_id FROM submissions WHERE exam_id=$2
 ), scoped AS (
  SELECT u.id AS student_id,u.full_name AS student_name,u.email,
   EXISTS(SELECT 1 FROM enrollments en WHERE en.course_id=$1 AND en.student_id=u.id) AS enrolled,
   e.id AS exam_id,e.title AS exam_title,s.id AS submission_id,s.submitted_at,s.deadline_at,
   CASE WHEN s.id IS NULL THEN CASE WHEN e.close_at<=$3 THEN 'missing' ELSE 'not_started' END
    WHEN s.status='in_progress' AND s.deadline_at<=$3 THEN 'expired' ELSE s.status END AS state,
   CASE WHEN s.status IN ('submitted','graded') THEN s.total_score ELSE NULL END AS score,
   COALESCE(s.max_score,(SELECT sum(points) FROM exam_questions WHERE exam_id=e.id))::float AS max_score
  FROM roster r JOIN users u ON u.id=r.student_id JOIN exams e ON e.id=$2 AND e.course_id=$1
  LEFT JOIN submissions s ON s.exam_id=e.id AND s.student_id=u.id
 ), filtered AS (
  SELECT * FROM scoped WHERE (student_name ILIKE $4 ESCAPE '\\' OR email ILIKE $4 ESCAPE '\\') AND ($5='all' OR state=$5)
 )`;
 const totals=await one(sql,`${base} SELECT (SELECT count(*)::int FROM filtered) AS total,
  count(*)::int AS students,count(*) FILTER(WHERE state='graded')::int AS graded,
  count(*) FILTER(WHERE state='submitted')::int AS pending,count(*) FILTER(WHERE state IN ('not_started','missing'))::int AS not_started,
  count(*) FILTER(WHERE state='in_progress')::int AS in_progress,count(*) FILTER(WHERE state='expired')::int AS expired,
  avg(100*score/NULLIF(max_score,0)) FILTER(WHERE state='graded')::float AS average_percent FROM scoped`,params);
 const items=await sql.query(`${base} SELECT * FROM filtered ORDER BY lower(student_name),student_id LIMIT $6 OFFSET $7`,[...params,filter.limit,(filter.page-1)*filter.limit]);
 return {items,total:totals.total,page:filter.page,limit:filter.limit,summary:totals,as_of:asOf};
}
export function csvCell(value:unknown){
 let text=value==null?'':String(value);
 // Spreadsheet apps may execute user-controlled cells as formulas.
 if(/^[\s\u0000-\u001f]*[=+\-@]/u.test(text)||/^[\t\r\n]/.test(text))text="'"+text;
 return '"'+text.replace(/"/g,'""')+'"';
}
export function gradebookCsv(items:any[]){
 const header=['STT','Họ tên','Email','Đăng ký','Bài kiểm tra','Trạng thái','Điểm hiện tại','Điểm tối đa','Phần trăm điểm chính thức','Nộp lúc'];
 const rows=items.map((row,index)=>[index+1,row.student_name,row.email,row.enrolled?'Đang trong lớp':'Đã rời lớp',row.exam_title,gradeLabels[row.state as GradeState],row.score==null?'':Number(row.score),row.max_score??'',row.state==='graded'&&Number(row.max_score)>0?Number((100*Number(row.score)/Number(row.max_score)).toFixed(2)):'',row.submitted_at?new Date(row.submitted_at).toISOString():'']);
 return '\ufeff'+[header,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
