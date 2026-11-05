import {z} from 'zod';
import {title,text} from './security';
export const lessonSchema=z.object({title,topic:z.string().trim().min(1).max(120),content:z.string().max(100000).default(''),order_no:z.number().int().min(0).max(10000).default(0)});
export const courseSchema=z.object({title,description:z.string().max(10000).default(''),visibility:z.enum(['public','private']).default('public'),enrollment_open:z.boolean().default(true)});
export const questionSchema=z.object({type:z.enum(['mcq','essay']),topic:z.string().trim().min(1).max(120),content:text,options:z.record(z.string(),z.string().max(3000)).default({}),correct_answer:z.string().max(10000).default(''),rubric:z.string().max(10000).default(''),explanation:z.string().max(10000).default(''),status:z.enum(['draft','approved']).default('draft'),document_id:z.uuid().nullable().optional()}).superRefine((q,c)=>{
 if(q.type==='mcq'&&(Object.keys(q.options).sort().join('')!=='ABCD'||!['A','B','C','D'].includes(q.correct_answer)||Object.values(q.options).some(v=>!v.trim())))c.addIssue({code:'custom',message:'Câu trắc nghiệm cần đủ A, B, C, D và một đáp án đúng A-D'});
 if(q.type==='essay'&&!q.rubric.trim())c.addIssue({code:'custom',message:'Câu tự luận cần rubric chấm điểm'});
});
export const examSchema=z.object({title,duration_min:z.number().int().min(1).max(240),open_at:z.iso.datetime({offset:true}),close_at:z.iso.datetime({offset:true}),questions:z.array(z.object({question_id:z.uuid(),points:z.number().positive().max(100)})).min(1).max(100)}).refine(v=>new Date(v.close_at)>new Date(v.open_at),'Thời gian đóng phải sau thời gian mở').refine(v=>new Set(v.questions.map(q=>q.question_id)).size===v.questions.length,'Không được trùng câu hỏi');
export const submissionSchema=z.object({answers:z.array(z.object({question_id:z.uuid(),answer_text:z.string().max(20000)})).max(100),expected_version:z.number().int().min(0).max(2147483646).optional()}).refine(v=>new Set(v.answers.map(a=>a.question_id)).size===v.answers.length,'Không được trùng câu trả lời');
export function visibleQuestions(snapshot:any[],showAnswers=false){return snapshot.map(q=>({id:q.id,question_id:q.id,type:q.type,topic:q.topic,content:q.content,options:q.options,points:q.points,...(showAnswers?{correct_answer:q.correct_answer,explanation:q.explanation,rubric:q.rubric}:{})}));}
export function scoreMcq(correct:string,answer:string,points:number){return correct.trim().toUpperCase()===answer.trim().toUpperCase()?points:0;}
export function calculateDeadline(now:Date,durationMin:number,closeAt:Date){return new Date(Math.min(now.getTime()+durationMin*60000,closeAt.getTime()));}
export function chunkText(text:string,size=2400,overlap=300){const clean=text.replace(/\u0000/g,'').trim();const chunks:string[]=[];for(let i=0;i<clean.length;i+=size-overlap){chunks.push(clean.slice(i,i+size));if(i+size>=clean.length)break;}return chunks;}
export function documentText(chunks:string[],overlap=300){return chunks.reduce((text,chunk)=>text+(text&&chunk.startsWith(text.slice(-overlap))?chunk.slice(overlap):chunk),'');}
export const practiceSchema=z.object({course_id:z.uuid(),document_id:z.uuid(),count:z.number().int().min(1).max(10).default(5),topic:z.string().trim().max(120).default('Tổng quan')});
export function priority(score:number|null){return score===null?'new':score<60?'high':score<=80?'medium':'low';}
