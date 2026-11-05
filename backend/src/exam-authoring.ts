import {createHash} from 'node:crypto';
import {z} from 'zod';
import {one,Sql} from './db';
import {examSchema} from './domain';
import {accessCourse,fail,id,User} from './security';
import {lockCourse} from './course-access';
export type ExamInput=z.infer<typeof examSchema>;
export const examFields='e.id,e.course_id,e.title,e.duration_min,e.open_at,e.close_at,e.created_at,e.revision';
export function examDigest(input:ExamInput){return createHash('sha256').update(JSON.stringify({title:input.title,duration_min:input.duration_min,open_at:new Date(input.open_at).toISOString(),close_at:new Date(input.close_at).toISOString(),questions:input.questions.map(q=>({question_id:q.question_id,points:q.points}))})).digest('hex');}
export async function publicExam(sql:Sql,examId:string){return one(sql,`SELECT ${examFields},(SELECT count(*)::int FROM exam_questions q WHERE q.exam_id=e.id) AS question_count,(SELECT sum(points)::float FROM exam_questions q WHERE q.exam_id=e.id) AS total_points,EXISTS(SELECT 1 FROM submissions s WHERE s.exam_id=e.id) AS has_submissions FROM exams e WHERE e.id=$1`,[examId]);}
async function validateQuestions(sql:Sql,courseId:string,input:ExamInput,status=400){
 const rows=await sql.query("SELECT id FROM questions WHERE id=ANY($1::uuid[]) AND course_id=$2 AND status='approved' FOR SHARE",[input.questions.map(q=>q.question_id),courseId]);
 if(rows.length!==input.questions.length)fail(status,'Có câu hỏi không còn được duyệt hoặc không thuộc lớp. Hãy chọn lại trước khi lưu.');
}
async function saveQuestions(sql:Sql,examId:string,input:ExamInput){for(const [index,q] of input.questions.entries())await sql.query('INSERT INTO exam_questions(exam_id,question_id,points,order_no) VALUES($1,$2,$3,$4)',[examId,q.question_id,q.points,index]);}
export async function createAuthoredExam(sql:Sql,user:User,courseId:string,input:ExamInput,requestId?:string){
 await lockCourse(sql,user,courseId);const digest=examDigest(input);
 const replay=async(row:any)=>{if(row.course_id!==courseId||row.create_digest!==digest)fail(409,'Mã lần tạo đã dùng cho đề khác. Kiểm tra danh sách bài kiểm tra trước khi tạo lại.');return publicExam(sql,row.id);};
 if(requestId){const previous=await one(sql,'SELECT id,course_id,create_digest FROM exams WHERE created_by=$1 AND create_request_id=$2',[user.id,requestId]);if(previous)return replay(previous);}
 await validateQuestions(sql,courseId,input);
 const exam=await one(sql,`INSERT INTO exams(course_id,title,duration_min,open_at,close_at,created_by,create_request_id,create_digest) VALUES($1,$2,$3,$4,$5,$6,$7,$8)
  ON CONFLICT(created_by,create_request_id) WHERE create_request_id IS NOT NULL DO NOTHING RETURNING id`,[courseId,input.title,input.duration_min,input.open_at,input.close_at,user.id,requestId||null,requestId?digest:null]);
 if(!exam)return replay(await one(sql,'SELECT id,course_id,create_digest FROM exams WHERE created_by=$1 AND create_request_id=$2',[user.id,requestId]));
 await saveQuestions(sql,exam.id,input);return publicExam(sql,exam.id);
}
export async function managedExam(sql:Sql,user:User,examId:string){
 const exam=await publicExam(sql,id(examId));if(!exam)fail(404,'Không tìm thấy bài kiểm tra');await accessCourse(user,exam.course_id,true,sql);
 const questions=await sql.query('SELECT q.id,q.type,q.topic,q.content,q.options,q.correct_answer,q.rubric,q.explanation,q.status,eq.points FROM exam_questions eq JOIN questions q ON q.id=eq.question_id WHERE eq.exam_id=$1 ORDER BY eq.order_no,q.id',[examId]);return {exam,questions};
}
export async function updateAuthoredExam(sql:Sql,user:User,examId:string,input:ExamInput,expectedRevision:number){
 const target=await one(sql,'SELECT course_id FROM exams WHERE id=$1',[id(examId)]);if(!target)fail(404,'Không tìm thấy bài kiểm tra');await lockCourse(sql,user,target.course_id);
 // Share the exam row lock with start(); inspect submissions only after acquiring it.
 const exam=await one(sql,'SELECT id,course_id,revision FROM exams WHERE id=$1 FOR UPDATE',[examId]);if(!exam)fail(404,'Không tìm thấy bài kiểm tra');
 if(exam.revision!==expectedRevision)fail(409,'Đề đã được cập nhật ở nơi khác. Hãy đóng form và tải lại trước khi sửa.');
 if(await one(sql,'SELECT 1 FROM submissions WHERE exam_id=$1 LIMIT 1',[examId]))fail(409,'Đã có sinh viên bắt đầu làm bài. Hãy tạo bản sao để giữ nguyên cấu hình đề và thời hạn đang dùng.');
 await validateQuestions(sql,exam.course_id,input,409);
 await sql.query('UPDATE exams SET title=$1,duration_min=$2,open_at=$3,close_at=$4,revision=revision+1 WHERE id=$5',[input.title,input.duration_min,input.open_at,input.close_at,examId]);
 await sql.query('DELETE FROM exam_questions WHERE exam_id=$1',[examId]);await saveQuestions(sql,examId,input);return publicExam(sql,examId);
}
