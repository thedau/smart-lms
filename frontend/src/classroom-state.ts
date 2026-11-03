export const gradeLabels={not_started:'Chưa làm',missing:'Chưa làm, đã đóng',in_progress:'Đang làm',expired:'Hết giờ, chờ xác nhận',submitted:'Chờ chấm',graded:'Đã chấm xong'};
export type GradeState=keyof typeof gradeLabels;
export function gradebookQuery(examId:string,q:string,status:string,page=1){return new URLSearchParams({exam_id:examId,q:q.trim(),status,page:String(page),limit:'25'}).toString();}
export function scoreText(value:unknown){return value==null||!Number.isFinite(Number(value))?'—':Number(value).toLocaleString('vi-VN',{maximumFractionDigits:2});}
