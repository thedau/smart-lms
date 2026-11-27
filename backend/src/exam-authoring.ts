import {createHash} from 'node:crypto';
import {z} from 'zod';
import {one,Sql} from './db';
import {examSchema} from './domain';
import {accessCourse,fail,id,User} from './security';
import {lockCourse} from './course-access';
export type ExamInput=z.infer<typeof examSchema>;
export const examFields='e.id,e.course_id,e.title,e.duration_min,e.open_at,e.close_at,e.created_at,e.revision,e.publication_state,e.published_at,e.feedback_policy,e.feedback_released_at,e.shuffle_questions,e.shuffle_options';
export function examDigest(input:ExamInput){return createHash('sha256').update(JSON.stringify({...(input.shuffle_questions?{shuffle_questions:true}:{}),...(input.shuffle_options?{shuffle_options:true}:{}),...((input.feedback_policy||'after_close')!=='immediate'?{feedback_policy:input.feedback_policy||'after_close'}:{}),...((input.publication_state||'published')==='draft'?{publication_state:'draft'}:{}),title:input.title,duration_min:input.duration_min,open_at:new Date(input.open_at).toISOString(),close_at:new Date(input.close_at).toISOString(),questions:input.questions.map(q=>({question_id:q.question_id,points:q.points}))})).digest('hex');}
export async function publicExam(sql:Sql,examId:string){return one(sql,`SELECT ${examFields},(SELECT count(*)::int FROM exam_questions q WHERE q.exam_id=e.id) AS question_count,(SELECT sum(points)::float FROM exam_questions q WHERE q.exam_id=e.id) AS total_points,EXISTS(SELECT 1 FROM submissions s WHERE s.exam_id=e.id) AS has_submissions FROM exams e WHERE e.id=$1`,[examId]);}
async function validateQuestions(sql:Sql,courseId:string,input:ExamInput,status=400){
 const rows=await sql.query("SELECT id FROM questions WHERE id=ANY($1::uuid[]) AND course_id=$2 AND status='approved' FOR SHARE",[input.questions.map(q=>q.question_id),courseId]);
 if(rows.length!==input.questions.length)fail(status,'Có câu hỏi không còn được duyệt hoặc không thuộc lớp. Hãy chọn lại trước khi lưu.');
}
async function saveQuestions(sql:Sql,examId:string,input:ExamInput){for(const [index,q] of input.questions.entries())await sql.query('INSERT INTO exam_questions(exam_id,question_id,points,order_no) VALUES($1,$2,$3,$4)',[examId,q.question_id,q.points,index]);}
export async function createAuthoredExam(sql:Sql,user:User,courseId:string,input:ExamInput,requestId?:string){
 const course=await lockCourse(sql,user,courseId);if(course.archived_at)fail(409,'Khóa học đã lưu trữ');const digest=examDigest(input);
 const replay=async(row:any)=>{if(row.course_id!==courseId||row.create_digest!==digest)fail(409,'Mã lần tạo đã dùng cho đề khác. Kiểm tra danh sách bài kiểm tra trước khi tạo lại.');return publicExam(sql,row.id);};
 if(requestId){const previous=await one(sql,'SELECT id,course_id,create_digest FROM exams WHERE created_by=$1 AND create_request_id=$2',[user.id,requestId]);if(previous)return replay(previous);}
 await validateQuestions(sql,courseId,input);
 const exam=await one(sql,`INSERT INTO exams(course_id,title,duration_min,open_at,close_at,created_by,create_request_id,create_digest) VALUES($1,$2,$3,$4,$5,$6,$7,$8)
  ON CONFLICT(created_by,create_request_id) WHERE create_request_id IS NOT NULL DO NOTHING RETURNING id`,[courseId,input.title,input.duration_min,input.open_at,input.close_at,user.id,requestId||null,requestId?digest:null]);
 if(!exam)return replay(await one(sql,'SELECT id,course_id,create_digest FROM exams WHERE created_by=$1 AND create_request_id=$2',[user.id,requestId]));
 await saveQuestions(sql,exam.id,input);await sql.query('UPDATE exams SET publication_state=$1,feedback_policy=$3,shuffle_questions=$4,shuffle_options=$5 WHERE id=$2',[input.publication_state||'published',exam.id,input.feedback_policy||'after_close',input.shuffle_questions||false,input.shuffle_options||false]);if(input.publication_state!=='draft')await freezeExam(sql,exam.id);return publicExam(sql,exam.id);
}
export async function managedExam(sql:Sql,user:User,examId:string){
 const exam=await publicExam(sql,id(examId));if(!exam)fail(404,'Không tìm thấy bài kiểm tra');await accessCourse(user,exam.course_id,true,sql);
 const live=await sql.query('SELECT q.id,q.type,q.topic,q.content,q.options,q.correct_answer,q.rubric,q.rubric_criteria,q.explanation,q.status,eq.points FROM exam_questions eq JOIN questions q ON q.id=eq.question_id WHERE eq.exam_id=$1 ORDER BY eq.order_no,q.id',[examId]);const frozen=await one(sql,'SELECT content_snapshot FROM exams WHERE id=$1',[examId]);return {exam,questions:exam.publication_state==='draft'?live:frozen.content_snapshot};
}
export async function updateAuthoredExam(sql:Sql,user:User,examId:string,input:ExamInput,expectedRevision:number){
 const target=await one(sql,'SELECT course_id FROM exams WHERE id=$1',[id(examId)]);if(!target)fail(404,'Không tìm thấy bài kiểm tra');await lockCourse(sql,user,target.course_id);
 // Share the exam row lock with start(); inspect submissions only after acquiring it.
 const exam=await one(sql,'SELECT id,course_id,revision,publication_state FROM exams WHERE id=$1 FOR UPDATE',[examId]);if(!exam)fail(404,'Không tìm thấy bài kiểm tra');
 if(exam.revision!==expectedRevision)fail(409,'Đề đã được cập nhật ở nơi khác. Hãy đóng form và tải lại trước khi sửa.');
 if(await one(sql,'SELECT 1 FROM submissions WHERE exam_id=$1 LIMIT 1',[examId]))fail(409,'Đã có sinh viên bắt đầu làm bài. Hãy tạo bản sao để giữ nguyên cấu hình đề và thời hạn đang dùng.');
 if(exam.publication_state==='archived')fail(409,'Hãy khôi phục đề trước khi sửa');await validateQuestions(sql,exam.course_id,input,409);
 await sql.query('UPDATE exams SET title=$1,duration_min=$2,open_at=$3,close_at=$4,feedback_policy=$5,feedback_released_at=NULL,revision=revision+1,shuffle_questions=$7,shuffle_options=$8 WHERE id=$6',[input.title,input.duration_min,input.open_at,input.close_at,input.feedback_policy||'after_close',examId,input.shuffle_questions||false,input.shuffle_options||false]);
 await sql.query('DELETE FROM exam_questions WHERE exam_id=$1',[examId]);await saveQuestions(sql,examId,input);if(exam.publication_state==='published')await freezeExam(sql,examId);return publicExam(sql,examId);
}

export async function freezeExam(sql:Sql,examId:string){
 const snapshot=await sql.query('SELECT q.id,q.type,q.topic,q.content,q.options,q.correct_answer,q.rubric,q.rubric_criteria,q.explanation,eq.points FROM exam_questions eq JOIN questions q ON q.id=eq.question_id WHERE eq.exam_id=$1 ORDER BY eq.order_no,q.id',[examId]);
 if(!snapshot.length)fail(409,'Đề chưa có câu hỏi');
 await sql.query('UPDATE exams SET content_snapshot=$1,published_at=clock_timestamp() WHERE id=$2',[JSON.stringify(snapshot),examId]);
}
export async function changeExamState(sql:Sql,user:User,examId:string,state:string,revision:number){
 const target=await one(sql,'SELECT course_id FROM exams WHERE id=$1',[id(examId)]);if(!target)fail(404,'Không tìm thấy đề');
 const course=await lockCourse(sql,user,target.course_id);const exam=await one(sql,'SELECT * FROM exams WHERE id=$1 FOR UPDATE',[examId]);
 if(exam.revision!==revision)fail(409,'Đề đã đổi ở nơi khác. Hãy tải lại.');
 if(state===exam.publication_state)return publicExam(sql,examId);
 if(state==='published'&&course.archived_at)fail(409,'Hãy khôi phục khóa học trước');
 const attempted=await one(sql,'SELECT 1 FROM submissions WHERE exam_id=$1 LIMIT 1',[examId]);
 if(state==='draft'&&attempted)fail(409,'Đã có bài làm. Có thể lưu trữ đề để ngừng lượt làm mới.');
 if(state==='published'&&(exam.publication_state==='draft'||!exam.content_snapshot.length)){
  const questions=await sql.query('SELECT q.id,q.status FROM exam_questions eq JOIN questions q ON q.id=eq.question_id WHERE eq.exam_id=$1 FOR SHARE OF q',[examId]);
  if(questions.some((q:any)=>q.status!=='approved'))fail(409,'Có câu hỏi chưa được duyệt');await freezeExam(sql,examId);
 }
 await sql.query('UPDATE exams SET publication_state=$1,revision=revision+1 WHERE id=$2',[state,examId]);return publicExam(sql,examId);
}
