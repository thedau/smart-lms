import {reviewSql} from './teaching-common';
import {one,Sql} from './db';
const search=(q:string)=>'%'+q.replace(/[\\%_]/g,'\\$&')+'%';
export async function listNotes(sql:Sql,userId:string,courseId:string,options:{q:string;archived:boolean;page:number;limit:number}){
 const params=[userId,courseId,options.archived,search(options.q)];
 const where='user_id=$1 AND course_id=$2 AND (archived_at IS NOT NULL)=$3 AND (title ILIKE $4 ESCAPE \'\\\' OR body ILIKE $4 ESCAPE \'\\\')';
 const count=await one(sql,`SELECT count(*)::int AS total FROM study_notes WHERE ${where}`,params);
 const items=await sql.query(`SELECT id,title,body,revision,lesson_id,document_id,source_kind,source_label,updated_at,archived_at FROM study_notes WHERE ${where} ORDER BY updated_at DESC,id DESC LIMIT $5 OFFSET $6`,[...params,options.limit,(options.page-1)*options.limit]);
 return {items,total:count.total,page:options.page,limit:options.limit};
}
export const wrongBase=`FROM answers a JOIN submissions s ON s.id=a.submission_id JOIN exams e ON e.id=s.exam_id
 JOIN LATERAL jsonb_array_elements(s.snapshot) q ON q->>'id'=a.question_id::text
 LEFT JOIN wrong_answer_reviews r ON r.answer_id=a.id AND r.user_id=s.student_id
 WHERE s.student_id=$1 AND e.course_id=$2 AND s.status!='in_progress' AND ${reviewSql()} AND q->>'type'='mcq' AND a.score<(q->>'points')::float`;
export async function listWrongAnswers(sql:Sql,userId:string,courseId:string,options:{review:string;q:string;page:number;limit:number}){
 const params=[userId,courseId,options.review,search(options.q)];
 const filtered=`${wrongBase} AND ($3='all' OR ($3='reviewed' AND r.answer_id IS NOT NULL) OR ($3='unreviewed' AND r.answer_id IS NULL)) AND (q->>'content' ILIKE $4 ESCAPE '\\' OR q->>'topic' ILIKE $4 ESCAPE '\\')`;
 const counts=await one(sql,`SELECT count(*)::int AS total ${filtered}`,params);
 const summary=await one(sql,`SELECT count(*)::int AS total,count(r.answer_id)::int AS reviewed ${wrongBase}`,[userId,courseId]);
 const items=await sql.query(`SELECT a.id AS answer_id,s.id AS submission_id,e.title AS exam_title,s.submitted_at,a.answer_text,a.score,q-'option_map' AS question,r.answer_id IS NOT NULL AS reviewed ${filtered} ORDER BY s.submitted_at DESC,a.id DESC LIMIT $5 OFFSET $6`,[...params,options.limit,(options.page-1)*options.limit]);
 return {items,...counts,summary,page:options.page,limit:options.limit};
}
