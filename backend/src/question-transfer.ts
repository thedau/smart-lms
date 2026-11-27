import {rubricCriteriaSchema} from './essay-rubric';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {one,Sql} from './db';
import {questionSchema} from './domain';
import {fail,User} from './security';
import {lockCourse} from './course-access';
export const BANK_MAX_BYTES=200*1024;
const envelope=z.object({format:z.literal('smart-lms-questions'),version:z.literal(1),questions:z.array(z.unknown()).min(1).max(100)}).strict();
const portable=z.object({rubric_criteria:rubricCriteriaSchema.optional(),type:z.enum(['mcq','essay']),topic:z.string(),content:z.string(),options:z.record(z.string(),z.string()).optional(),correct_answer:z.string().optional(),rubric:z.string().optional(),explanation:z.string().optional()}).strict();
export function portableQuestion(q:any){return {type:q.type,topic:q.topic,content:q.content,options:q.type==='mcq'?Object.fromEntries(Object.entries(q.options||{}).sort(([a],[b])=>a.localeCompare(b))):{},correct_answer:q.type==='mcq'?q.correct_answer:'',rubric:q.type==='essay'?q.rubric:'',explanation:q.explanation||'',...(q.rubric_criteria?.length?{rubric_criteria:q.rubric_criteria}:{})};}
export type PortableQuestion=ReturnType<typeof portableQuestion>;
export function validateQuestionBank(input:unknown){
 if(Buffer.byteLength(JSON.stringify(input)??'','utf8')>BANK_MAX_BYTES)fail(413,'Tệp tối đa 200 KiB. Hãy chia thành nhiều tệp nhỏ hơn.','FILE_TOO_LARGE');
 const parsed=envelope.safeParse(input);
 if(!parsed.success)return {valid:false as const,errors:parsed.error.issues.map(issue=>`Tệp · ${issue.path.join('.')||'định dạng'}: ${issue.message}`)};
 const errors:string[]=[],warnings:string[]=[],questions:PortableQuestion[]=[],seen=new Set<string>();
 for(const [index,raw] of parsed.data.questions.entries()){
  const shape=portable.safeParse(raw);const checked=shape.success?questionSchema.safeParse(shape.data):shape;
  if(!checked.success){for(const issue of checked.error.issues.slice(0,5))errors.push(`Câu ${index+1} · ${issue.path.join('.')||'nội dung'}: ${issue.message}`);continue;}
  const values=[checked.data.topic,checked.data.content,checked.data.correct_answer,checked.data.rubric,checked.data.explanation,...Object.values(checked.data.options),...checked.data.rubric_criteria.map(c=>c.label)];
  if(values.some(value=>value.includes('\u0000')||Buffer.from(value,'utf8').toString('utf8')!==value)){errors.push(`Câu ${index+1} · có ký tự văn bản không hỗ trợ. Hãy kiểm tra lại nội dung tệp.`);continue;}
  const q=portableQuestion(checked.data),key=JSON.stringify(q);if(seen.has(key))warnings.push(`Câu ${index+1} trùng hoàn toàn với câu trước trong tệp; vẫn được nhập thành câu riêng.`);seen.add(key);questions.push(q);
 }
 if(errors.length)return {valid:false as const,errors:errors.slice(0,30)};
 const bank={format:'smart-lms-questions' as const,version:1 as const,questions};
 const serialized=JSON.stringify(bank);if(Buffer.byteLength(serialized,'utf8')>BANK_MAX_BYTES)fail(413,'Nội dung sau chuẩn hóa vượt 200 KiB. Hãy chia nhỏ tệp.','FILE_TOO_LARGE');
 return {valid:true as const,bank,digest:createHash('sha256').update(serialized).digest('hex'),count:questions.length,mcq:questions.filter(q=>q.type==='mcq').length,essay:questions.filter(q=>q.type==='essay').length,warnings};
}
export async function importQuestionBank(sql:Sql,user:User,courseId:string,requestId:string,input:unknown){
 await lockCourse(sql,user,courseId);const preview=validateQuestionBank(input);if(!preview.valid)return fail(400,preview.errors.join('\n'));
 const created=await one(sql,'INSERT INTO question_imports(user_id,course_id,request_id,digest) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,request_id) DO NOTHING RETURNING id',[user.id,courseId,requestId,preview.digest]);
 const batch=await one(sql,'SELECT * FROM question_imports WHERE user_id=$1 AND request_id=$2',[user.id,requestId]);
 if(!created){if(batch.course_id!==courseId||batch.digest!==preview.digest)fail(409,'Mã lần nhập đã dùng cho nội dung khác. Kiểm tra lần nhập trước.');return {import_id:batch.id,count:batch.question_ids.length,question_ids:batch.question_ids,replayed:true};}
 const inserted=await sql.query(`INSERT INTO questions(course_id,type,topic,content,options,correct_answer,rubric,explanation,status,ai_generated,rubric_criteria)
  SELECT $1,q->>'type',q->>'topic',q->>'content',q->'options',q->>'correct_answer',q->>'rubric',q->>'explanation','draft',false,COALESCE(q->'rubric_criteria','[]'::jsonb)
  FROM jsonb_array_elements($2::jsonb) q RETURNING id`,[courseId,JSON.stringify(preview.bank.questions)]);
 const ids=inserted.map((q:any)=>q.id);await sql.query('UPDATE question_imports SET question_ids=$1::jsonb WHERE id=$2',[JSON.stringify(ids),batch.id]);
 return {import_id:batch.id,count:ids.length,question_ids:ids,replayed:false};
}
export const exportQuestionQuery=z.object({status:z.enum(['all','draft','approved']).default('all'),type:z.enum(['all','mcq','essay']).default('all'),topic:z.string().trim().max(120).default('')});
export async function exportQuestionBank(sql:Sql,courseId:string,query:z.infer<typeof exportQuestionQuery>){
 const rows=await sql.query("SELECT type,topic,content,options,correct_answer,rubric,rubric_criteria,explanation FROM questions WHERE course_id=$1 AND ($2='all' OR status=$2) AND ($3='all' OR type=$3) AND ($4='' OR topic=$4) ORDER BY created_at,id LIMIT 101",[courseId,query.status,query.type,query.topic]);
 if(!rows.length)fail(409,'Không có câu hỏi phù hợp để xuất');if(rows.length>100)fail(409,'Có hơn 100 câu hỏi. Hãy lọc theo chủ đề, loại hoặc trạng thái trước khi xuất.');
 const bank={format:'smart-lms-questions',version:1,questions:rows.map(portableQuestion)};
 if(Buffer.byteLength(JSON.stringify(bank),'utf8')>BANK_MAX_BYTES)fail(409,'Tệp vượt 200 KiB. Hãy lọc hẹp hơn trước khi xuất.');
 const checked=validateQuestionBank(bank);
 if(!checked.valid)fail(409,'Có câu hỏi chưa hợp lệ. Kiểm tra nội dung trước khi xuất.');
 const file=JSON.stringify(bank,null,2)+'\n';if(Buffer.byteLength(file,'utf8')>BANK_MAX_BYTES)fail(409,'Tệp vượt 200 KiB. Hãy lọc hẹp hơn trước khi xuất.');return file;
}
