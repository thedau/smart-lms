import {z} from 'zod';
import {one,Sql} from './db';
import {accessCourse,fail,id,User} from './security';
import {csvCell} from './gradebook';
export const analysisFilter=z.object({page:z.coerce.number().int().min(1).max(1000).default(1),limit:z.coerce.number().int().min(1).max(25).default(10),type:z.enum(['all','mcq','essay']).default('all'),topic:z.string().trim().max(120).default(''),q:z.string().trim().max(120).default(''),sort:z.enum(['order','correct_asc','correct_desc','blank_desc']).default('order')});
type Filter=z.infer<typeof analysisFilter>;
const ordering={order:"COALESCE(frozen_position,first_position),question->>'id',version_key",correct_asc:"correct_rate ASC NULLS LAST,question->>'id',version_key",correct_desc:"correct_rate DESC NULLS LAST,question->>'id',version_key",blank_desc:"blank_rate DESC NULLS LAST,question->>'id',version_key"};
// Aggregate immutable attempt content, rather than the editable question bank.
// A canonical JSON question is also the grouping key, so legacy content versions
// stay separate. The digest only labels a version; it is never an auth token.
// Match the whitespace accepted by scoreMcq/String.trim, including pasted tabs and NBSP.
const trimCharacters=[9,10,11,12,13,32,160,5760,8192,8193,8194,8195,8196,8197,8198,8199,8200,8201,8202,8232,8233,8239,8287,12288,65279].map(n=>String.fromCharCode(n)).join('');
const answerText=`btrim(COALESCE(a.answer_text,''),'${trimCharacters}')`;
const analysisSql=`WITH entries AS (
 SELECT q.item,q.position::int,s.id AS submission_id,a.score,
  upper(${answerText}) AS answer_key,${answerText}<>'' AS answered
 FROM submissions s CROSS JOIN LATERAL jsonb_array_elements(s.snapshot) WITH ORDINALITY q(item,position)
 LEFT JOIN answers a ON a.submission_id=s.id AND a.question_id=(q.item->>'id')::uuid
 WHERE s.exam_id=$1 AND s.status IN ('submitted','graded')
 UNION ALL
 SELECT q.item,q.position::int,NULL::uuid,NULL::double precision,NULL::text,false
 FROM exams e CROSS JOIN LATERAL jsonb_array_elements(e.content_snapshot) WITH ORDINALITY q(item,position) WHERE e.id=$1
), normalized AS (
 SELECT jsonb_build_object('id',item->>'id','type',item->>'type','topic',COALESCE(item->>'topic',''),
  'content',item->>'content','points',(item->>'points')::float8,
  'options',COALESCE((SELECT jsonb_object_agg(COALESCE(item->'option_map'->>o.key,o.key),o.value)
    FROM jsonb_each(CASE WHEN jsonb_typeof(item->'options')='object' THEN item->'options' ELSE '{}'::jsonb END) o),'{}'::jsonb),
  'correct_answer',COALESCE(item->'option_map'->>(item->>'correct_answer'),item->>'correct_answer',''),
  'rubric',COALESCE(item->>'rubric',''),'rubric_criteria',COALESCE(item->'rubric_criteria','[]'::jsonb),
  'explanation',COALESCE(item->>'explanation','')) AS question,
  COALESCE(item->'option_map'->>answer_key,answer_key) AS canonical_answer,submission_id,score,answered,position
 FROM entries
), aggregates AS (
 SELECT question,min(position) FILTER(WHERE submission_id IS NULL) AS frozen_position,min(position) AS first_position,
  count(submission_id)::int AS presented,count(submission_id) FILTER(WHERE answered)::int AS answered,
  count(submission_id) FILTER(WHERE NOT answered)::int AS blank,
  count(submission_id) FILTER(WHERE score IS NOT NULL)::int AS graded,
  count(submission_id) FILTER(WHERE canonical_answer=question->>'correct_answer')::int AS correct,
  count(submission_id) FILTER(WHERE canonical_answer='A')::int AS a_count,
  count(submission_id) FILTER(WHERE canonical_answer='B')::int AS b_count,
  count(submission_id) FILTER(WHERE canonical_answer='C')::int AS c_count,
  count(submission_id) FILTER(WHERE canonical_answer='D')::int AS d_count,
  count(submission_id) FILTER(WHERE answered AND canonical_answer NOT IN ('A','B','C','D'))::int AS invalid,
  avg(100*score/NULLIF((question->>'points')::float8,0)) FILTER(WHERE score IS NOT NULL)::float8 AS average_percent
 FROM normalized GROUP BY question
), metrics AS (
 SELECT *,md5(question::text) AS version_key,
  CASE WHEN question->>'type'='mcq' THEN 100.0*correct/NULLIF(presented,0) END::float8 AS correct_rate,
  (100.0*blank/NULLIF(presented,0))::float8 AS blank_rate FROM aggregates
), filtered AS (
 SELECT * FROM metrics WHERE ($2='all' OR question->>'type'=$2) AND ($3='' OR question->>'topic'=$3)
 AND ($4='%%' OR question->>'content' ILIKE $4 ESCAPE E'\\\\' OR question->>'topic' ILIKE $4 ESCAPE E'\\\\')
)`;
export async function examAnalysis(sql:Sql,user:User,examId:string,filter:Filter,exporting=false){
 const exam=await one(sql,'SELECT id,course_id,title,publication_state FROM exams WHERE id=$1',[id(examId)]);if(!exam)fail(404,'Không tìm thấy bài kiểm tra');await accessCourse(user,exam.course_id,true,sql);
 const search='%'+filter.q.replace(/[\\%_]/g,'\\$&')+'%',params=[examId,filter.type,filter.topic,search];
 const summary=await one(sql,`SELECT count(*)::int AS started,count(*) FILTER(WHERE status='in_progress')::int AS in_progress,
 count(*) FILTER(WHERE status<>'in_progress')::int AS submitted,count(*) FILTER(WHERE status='graded')::int AS graded,
 count(*) FILTER(WHERE status='submitted')::int AS pending_grading FROM submissions WHERE exam_id=$1`,[examId]);
 const totals=await one(sql,analysisSql+` SELECT count(*)::int AS total FROM filtered`,params);
 if(exporting&&totals.total>1000)fail(409,'Báo cáo có hơn 1.000 phiên bản câu hỏi. Hãy lọc hẹp hơn trước khi xuất');
 const rows:any[]=await sql.query(analysisSql+` SELECT * FROM filtered ORDER BY ${ordering[filter.sort]} LIMIT $5 OFFSET $6`,[...params,exporting?1000:filter.limit,exporting?0:(filter.page-1)*filter.limit]);
 const items=rows.map((r:any)=>({version_key:r.version_key,question:r.question,position:r.frozen_position??r.first_position,presented:r.presented,answered:r.answered,blank:r.blank,graded:r.graded,pending:r.presented-r.graded,correct:r.question.type==='mcq'?r.correct:null,correct_rate:r.correct_rate,blank_rate:r.blank_rate,average_percent:r.average_percent,invalid:r.question.type==='mcq'?r.invalid:0,
  options:r.question.type==='mcq'?['A','B','C','D'].map(key=>({key,text:r.question.options[key]||'',count:r[key.toLowerCase()+'_count'],correct:key===r.question.correct_answer})):[],low_sample:r.presented<5}));
 return {exam,summary,items,total:totals.total,page:filter.page,limit:filter.limit,generated_at:new Date().toISOString()};
}
export function analysisCsv(report:Awaited<ReturnType<typeof examAnalysis>>){
 const headers=['Mã câu','Phiên bản','Loại','Chủ đề','Nội dung','Điểm tối đa','Số bài đã nộp','Đã trả lời','Bỏ trống','Chờ chấm','Đã chấm','Đúng theo đáp án','Tỷ lệ đúng (%)','Tỷ lệ bỏ trống (%)','Điểm trung bình (%)','Đáp án gốc',...['A','B','C','D'].flatMap(k=>['Phương án '+k,'Lượt chọn '+k]),'Lựa chọn không hợp lệ'];
 const rows=report.items.map(r=>[r.question.id,r.version_key,r.question.type,r.question.topic,r.question.content,r.question.points,r.presented,r.answered,r.blank,r.pending,r.graded,r.correct??'',r.correct_rate??'',r.blank_rate??'',r.average_percent??'',r.question.type==='mcq'?r.question.correct_answer:'',...['A','B','C','D'].flatMap(k=>{const o=r.options.find((o:any)=>o.key===k);return [o?.text||'',o?.count??''];}),r.invalid]);
 const file='\uFEFF'+[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
 if(Buffer.byteLength(file,'utf8')>2*1024*1024)fail(409,'Báo cáo vượt 2 MiB. Hãy lọc hẹp hơn trước khi xuất');return file;
}
