import {one,Sql} from './db';
import {fail,id} from './security';

export function checkDraftVersion(current:number,expected:number|undefined){
 if(expected===undefined)fail(409,'Hãy tải lại trang để cập nhật chế độ lưu bài thi an toàn.','DRAFT_VERSION_REQUIRED');
 if(current!==expected)fail(409,'Bản đáp án trên máy chủ đã thay đổi. Kiểm tra và chọn bản cần dùng trước khi lưu hoặc nộp.','DRAFT_CONFLICT');
}
export async function lockExamDraft(tx:Sql,submissionId:string,userId:string){
 const submission=await one(tx,'SELECT * FROM submissions WHERE id=$1 FOR UPDATE',[id(submissionId)]);
 if(!submission)fail(404,'Không tìm thấy bài làm');
 if(submission.student_id!==userId)fail(403,'Không phải bài làm của bạn');
 // Read time after obtaining the lock: a queued request may cross the deadline.
 const clock=await one(tx,'SELECT clock_timestamp() AS server_now');
 return {...submission,server_now:clock.server_now};
}
export async function saveExamDraft(tx:Sql,submissionId:string,userId:string,data:{answers:{question_id:string;answer_text:string}[];expected_version?:number}){
 const s=await lockExamDraft(tx,submissionId,userId);
 if(s.status!=='in_progress'||new Date(s.server_now)>=new Date(s.deadline_at))fail(409,'Bài đã nộp hoặc hết thời gian');
 if(data.answers.some(a=>!s.snapshot.some((q:any)=>q.id===a.question_id)))fail(400,'Có câu trả lời không thuộc bài kiểm tra');
 checkDraftVersion(s.draft_version,data.expected_version);
 await tx.query('UPDATE submissions SET draft_answers=$1,draft_version=draft_version+1,draft_saved_at=clock_timestamp() WHERE id=$2',[JSON.stringify(data.answers),submissionId]);
 const updated=await one(tx,'SELECT draft_version,draft_saved_at FROM submissions WHERE id=$1',[submissionId]);
 return {saved:true,...updated,server_now:s.server_now,deadline_at:s.deadline_at};
}
