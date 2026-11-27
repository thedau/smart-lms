export type ExamSelection={question_id:string;points:number};
export type ExamValues={title:string;duration_min:string;open_at:string;close_at:string;questions:string;request_id:string;revision:string;shuffle_questions?:string;shuffle_options?:string;feedback_policy?:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function readExamSelection(value:string):ExamSelection[]{try{const items=JSON.parse(value);if(!Array.isArray(items)||items.length>100||items.some(q=>!q||!uuid.test(q.question_id)||typeof q.points!=='number'||!Number.isFinite(q.points))||new Set(items.map(q=>q.question_id)).size!==items.length)return [];return items.map(q=>({question_id:q.question_id,points:q.points}));}catch{return [];}}
export function moveExamQuestion(items:ExamSelection[],index:number,delta:number){const next=[...items],target=index+delta;if(index<0||index>=items.length||target<0||target>=items.length)return next;[next[index],next[target]]=[next[target],next[index]];return next;}
export function localExamTime(value?:string){if(!value)return '';const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';const pad=(n:number,size=2)=>String(n).padStart(size,'0');return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(),3)}`;}
export function examPayload(values:ExamValues){
 const questions=readExamSelection(values.questions),duration=Number(values.duration_min),open=new Date(values.open_at),close=new Date(values.close_at),title=values.title.trim();
 if(title.length<2||title.length>200)throw Error('Tên bài kiểm tra cần từ 2 đến 200 ký tự.');
 if(!Number.isInteger(duration)||duration<1||duration>240)throw Error('Thời lượng cần từ 1 đến 240 phút.');
 if(!Number.isFinite(open.getTime())||!Number.isFinite(close.getTime())||close<=open)throw Error('Chọn thời gian hợp lệ; giờ đóng phải sau giờ mở.');
 if(!questions.length)throw Error('Chọn từ 1 đến 100 câu hỏi.');
 if(questions.some(q=>q.points<=0||q.points>100))throw Error('Mỗi câu cần điểm lớn hơn 0 và tối đa 100.');
 return {...(values.shuffle_questions==='true'?{shuffle_questions:true}:{}),...(values.shuffle_options==='true'?{shuffle_options:true}:{}),feedback_policy:values.feedback_policy||'after_close',title,duration_min:duration,open_at:open.toISOString(),close_at:close.toISOString(),questions};
}
