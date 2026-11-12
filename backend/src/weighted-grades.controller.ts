import {Body,Controller,Get,Param,Post,Query,Req,Res} from '@nestjs/common';
import {z} from 'zod';
import {db,one,Sql} from './db';
import {accessCourse,fail,parse,User} from './security';
import {lockCourse} from './course-access';
import {coursePath,isManager,notifyCourse,reviewSql} from './teaching-common';
import {csvCell} from './gradebook';
const filter=z.object({page:z.coerce.number().int().min(1).max(10000).default(1),q:z.string().trim().max(120).default('')});
const roster=`WITH roster AS(SELECT student_id AS id FROM enrollments WHERE course_id=$1 UNION SELECT s.student_id FROM submissions s JOIN exams e ON e.id=s.exam_id WHERE e.course_id=$1 UNION SELECT s.student_id FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.course_id=$1)
 SELECT u.id,u.full_name,u.email FROM roster r JOIN users u ON u.id=r.id WHERE (u.full_name ILIKE $2 ESCAPE '\\' OR u.email ILIKE $2 ESCAPE '\\')`;
export async function weightedScheme(sql:Sql,cid:string){
 const scheme=await one(sql,'SELECT revision,pass_score,updated_at FROM course_grade_schemes WHERE course_id=$1',[cid]);
 const items=await sql.query(`SELECT i.id,i.exam_id,i.assignment_id,i.weight/100.0 AS weight,COALESCE(e.title,a.title) AS title,CASE WHEN e.id IS NULL THEN 'assignment' ELSE 'exam' END AS kind FROM course_grade_items i LEFT JOIN exams e ON e.id=i.exam_id LEFT JOIN assignments a ON a.id=i.assignment_id WHERE i.course_id=$1 ORDER BY i.id`,[cid]);
 return {updated_at:scheme?.updated_at??null,revision:scheme?.revision??0,pass_score:scheme?.pass_score??50,configured:Boolean(scheme),items};
}
export async function weightedRows(sql:Sql,cid:string,students:any[],manage:boolean){
 const scheme=await weightedScheme(sql,cid),ids=students.map(s=>s.id);if(!ids.length)return {scheme,items:[]};
 const exams=await sql.query(`SELECT s.student_id,s.exam_id,s.status,s.total_score AS score,s.max_score,${reviewSql()} AS released FROM submissions s JOIN exams e ON e.id=s.exam_id WHERE e.course_id=$1 AND s.student_id=ANY($2::uuid[])`,[cid,ids]);
 const assignments=await sql.query('SELECT s.student_id,s.assignment_id,s.status,s.score,a.max_score FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.course_id=$1 AND s.student_id=ANY($2::uuid[])',[cid,ids]);
 return {scheme,items:students.map(student=>{
  let accumulated=0,completedWeight=0;const components=scheme.items.map((item:any)=>{const result=(item.exam_id?exams:assignments).find((r:any)=>r.student_id===student.id&&(item.exam_id?r.exam_id===item.exam_id:r.assignment_id===item.assignment_id));
   const released=manage||!item.exam_id||result?.released,complete=result?.status==='graded'&&released;
   const percent=complete?100*Number(result.score)/Number(result.max_score):null;if(complete){accumulated+=percent!*Number(item.weight)/100;completedWeight+=Number(item.weight);}
   return {...item,status:!result?'not_started':!released?'pending_release':result.status,score:complete?Number(result.score):null,max_score:result?.max_score??null,percent};
  });const final=scheme.configured&&components.length>0&&components.every((c:any)=>c.percent!==null)?Number(accumulated.toFixed(4)):null;
  return {...student,components,accumulated_score:Number(accumulated.toFixed(4)),completed_weight:Number(completedWeight.toFixed(2)),final_score:final,result:final===null?'pending':final>=scheme.pass_score?'pass':'fail'};
 })};
}
@Controller()
export class WeightedGradesController {
 @Get('courses/:id/grade-scheme') async scheme(@Req() req:any,@Param('id') cid:string){const c=await accessCourse(req.user,cid),manage=isManager(req.user,c);const scheme=await weightedScheme(db,cid);return {...scheme,manage,choices:manage?await db.query("SELECT id,title,'exam' AS kind FROM exams WHERE course_id=$1 AND publication_state!='draft' UNION ALL SELECT id,title,'assignment' AS kind FROM assignments WHERE course_id=$1 AND publication_state!='draft' ORDER BY title,id",[cid]):[]};}
 @Post('courses/:id/grade-scheme') async save(@Req() req:any,@Param('id') cid:string,@Body() raw:unknown){
  const v=parse(z.object({expected_revision:z.number().int().min(0),pass_score:z.number().min(0).max(100),items:z.array(z.object({kind:z.enum(['exam','assignment']),id:z.uuid(),weight:z.number().positive().max(100).refine(n=>Math.abs(n*100-Math.round(n*100))<0.000001,'Tối đa hai chữ số thập phân')})).min(1).max(50)}).refine(v=>v.items.reduce((sum,i)=>sum+Math.round(i.weight*100),0)===10000,'Tổng trọng số phải bằng 100%').refine(v=>new Set(v.items.map(i=>i.kind+i.id)).size===v.items.length,'Không chọn trùng bài'),raw);
  return db.transaction(async tx=>{const course=await lockCourse(tx,req.user,cid);if(course.archived_at)fail(409,'Khóa học đã lưu trữ');const scheme=await one(tx,'SELECT * FROM course_grade_schemes WHERE course_id=$1 FOR UPDATE',[cid]);if((scheme?.revision??0)!==v.expected_revision)fail(409,'Cách tính điểm đã thay đổi. Hãy tải lại.');
   for(const item of v.items){const row=await one(tx,`SELECT id FROM ${item.kind==='exam'?'exams':'assignments'} WHERE id=$1 AND course_id=$2 AND publication_state!='draft' FOR SHARE`,[item.id,cid]);if(!row)fail(400,'Chỉ chọn bài đã công bố thuộc lớp này');}
   if(scheme)await tx.query('UPDATE course_grade_schemes SET pass_score=$1,revision=revision+1,updated_at=clock_timestamp() WHERE course_id=$2',[v.pass_score,cid]);else await tx.query('INSERT INTO course_grade_schemes(course_id,pass_score,revision) VALUES($1,$2,1)',[cid,v.pass_score]);
   await tx.query('DELETE FROM course_grade_items WHERE course_id=$1',[cid]);for(const item of v.items)await tx.query('INSERT INTO course_grade_items(course_id,exam_id,assignment_id,weight) VALUES($1,$2,$3,$4)',[cid,item.kind==='exam'?item.id:null,item.kind==='assignment'?item.id:null,Math.round(item.weight*100)]);
   const result=await weightedScheme(tx,cid);await notifyCourse(tx,cid,req.user.id,`grade-scheme:${cid}:${result.revision}`,'Cách tính điểm tổng kết đã được cập nhật',coursePath(cid,'final-grades'));return result;
  });
 }
 @Get('courses/:id/final-grades') async grades(@Req() req:any,@Param('id') cid:string,@Query() raw:unknown){const c=await accessCourse(req.user,cid),manage=isManager(req.user,c),v=parse(filter,raw),q='%'+v.q.replace(/[\\%_]/g,'\\$&')+'%';return db.transaction('REPEATABLE READ',async tx=>{
  const students=manage?await tx.query(`${roster} ORDER BY lower(u.full_name),u.id LIMIT 25 OFFSET $3`,[cid,q,(v.page-1)*25]):[{id:req.user.id,full_name:req.user.full_name,email:req.user.email}];
  return {...await weightedRows(tx,cid,students,manage),manage,page:v.page,total:manage?(await one(tx,`SELECT count(*)::int AS total FROM (${roster}) r`,[cid,q])).total:1};});
 }
 @Get('courses/:id/final-grades.csv') async csv(@Req() req:any,@Param('id') cid:string,@Query() raw:unknown,@Res() res:any){await accessCourse(req.user,cid,true);const v=parse(filter,raw),q='%'+v.q.replace(/[\\%_]/g,'\\$&')+'%';const data=await db.transaction('REPEATABLE READ',async tx=>{
  const students=await tx.query(`${roster} ORDER BY lower(u.full_name),u.id LIMIT 2001`,[cid,q]);if(students.length>2000)fail(400,'Tối đa 2000 sinh viên mỗi lần xuất. Hãy lọc theo tên/email.');return weightedRows(tx,cid,students,true);});
  const rows=[['Họ tên','Email',...data.scheme.items.map((i:any)=>`${i.title} (${i.weight}%)`),'Điểm tích lũy /100','Trọng số đã chấm (%)','Điểm tổng kết /100','Kết quả'],...data.items.map((s:any)=>[s.full_name,s.email,...s.components.map((c:any)=>c.percent??''),s.accumulated_score,s.completed_weight,s.final_score??'',s.result==='pending'?'Chờ đủ điểm':s.result==='pass'?'Đạt':'Chưa đạt'])];
  res.setHeader('Cache-Control','private, no-store');res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition',`attachment; filename="tong-ket-${cid}.csv"`);res.send('\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n');
 }
}
