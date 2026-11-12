import {z} from 'zod';
import {fail} from './security';
export const rubricSchema=z.array(z.object({id:z.uuid(),label:z.string().trim().min(2).max(160),description:z.string().trim().max(1000).default(''),max_score:z.number().positive().max(100).refine(n=>Math.abs(n*100-Math.round(n*100))<1e-6,'Điểm tiêu chí tối đa hai số thập phân')})).max(20).refine(v=>new Set(v.map(c=>c.id)).size===v.length,'Không trùng mã tiêu chí');
export const criteriaSchema=z.array(z.object({id:z.uuid(),score:z.number().min(0).max(100).refine(n=>Math.abs(n*100-Math.round(n*100))<1e-6)})).max(20);
export function checkRubric(rubric:any[],max:number){if(rubric.length&&Math.abs(rubric.reduce((s,c)=>s+Math.round(c.max_score*100),0)-max*100)>1e-6)fail(400,'Tổng điểm tiêu chí phải bằng điểm tối đa bài tập');}
export function rubricGrade(rubric:any[],criteria:any[]|undefined,score:number|undefined){
 if(!rubric.length){if(criteria?.length)fail(400,'Bài tập không dùng tiêu chí');if(score===undefined)fail(400,'Nhập điểm');return {score:score!,criteria:[]};}
 if(!criteria||criteria.length!==rubric.length||new Set(criteria.map(c=>c.id)).size!==criteria.length)fail(400,'Chấm đủ các tiêu chí, mỗi tiêu chí một lần');
 const rows=rubric.map(c=>{const value=criteria!.find(v=>v.id===c.id);if(!value||value.score>c.max_score)fail(400,'Điểm tiêu chí không hợp lệ');return {...c,score:value.score};});
 const total=rows.reduce((sum,c)=>sum+Math.round(c.score*100),0)/100;if(score!==undefined&&Math.abs(score-total)>1e-6)fail(400,'Điểm tổng phải khớp tổng tiêu chí');return {score:total,criteria:rows};
}
