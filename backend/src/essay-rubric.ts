import {z} from 'zod';
import {fail} from './security';
export const rubricCriteriaSchema=z.array(z.object({id:z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),label:z.string().trim().min(1).max(200).refine(s=>!s.includes('\u0000')&&Buffer.from(s,'utf8').toString('utf8')===s,'Tên tiêu chí có ký tự không hỗ trợ'),max_score:z.number().positive().max(100).refine(n=>Math.abs(n*100-Math.round(n*100))<1e-7,'Tối đa hai chữ số thập phân')}).strict()).max(10).refine(rows=>new Set(rows.map(r=>r.id)).size===rows.length,'Mã tiêu chí không được trùng');
export const criteriaScoresSchema=z.array(z.object({id:z.string().max(64),score:z.number().min(0).max(100)}).strict()).max(10);
export function essayGrade(question:any,input:{score?:number;criteria_scores?:{id:string;score:number}[]}){
 const rubric=question.rubric_criteria||[],scores=input.criteria_scores||[];
 if(!rubric.length){if(scores.length)fail(400,'Câu hỏi không có rubric thành phần');if(input.score===undefined||!Number.isFinite(input.score)||input.score<0||input.score>question.points)fail(400,'Nhập điểm hợp lệ trong điểm tối đa');return {score:input.score,criteria_scores:[]};}
 if(scores.length!==rubric.length||new Set(scores.map(s=>s.id)).size!==scores.length)fail(400,'Cần chấm đủ mỗi tiêu chí đúng một lần');
 const normalized=rubric.map((r:any)=>{const value=scores.find(s=>s.id===r.id);if(!value||!Number.isFinite(value.score)||value.score<0||value.score>r.max_score)fail(400,`Điểm tiêu chí ${r.label} không hợp lệ`);return {id:r.id,score:value!.score};});
 const score=Math.min(question.points,Math.round(question.points*normalized.reduce((n:number,s:any)=>n+s.score,0)/rubric.reduce((n:number,r:any)=>n+r.max_score,0)*100)/100);
 if(input.score!==undefined&&Math.abs(input.score-score)>0.00001)fail(400,'Điểm tổng phải khớp điểm thành phần');
 return {score,criteria_scores:normalized};
}
