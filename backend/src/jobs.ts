import {acquireWork,maintainWork,HeavyBusy,WorkLease} from './heavy-work';
import {notifyCourse,coursePath} from './teaching-common';
import {Injectable,OnModuleDestroy,OnModuleInit} from '@nestjs/common';
import {db,one,Sql} from './db';
import {config} from './config';
import {User,fail,accessCourse,requireRole} from './security';
import {chunkText} from './domain';
import {embed,gradeEssay,makeQuiz} from './ai.provider';
import {extractText} from './storage';
import {insertQuestion} from './core.controller';
export const vector=(v:number[])=>`[${v.join(',')}]`;
export async function createJob(user:User,type:string,cid:string,payload:unknown,status='pending',sql?:Sql){
 const enqueue=async(tx:Sql)=>{
  await tx.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[user.id]);
  const count=await one(tx,`SELECT count(*)::int AS n FROM ai_jobs WHERE user_id=$1 AND created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`,[user.id]);
  if(count.n>=config.aiDailyLimit)fail(429,'Bạn đã đạt giới hạn tác vụ AI hôm nay');
  const job=await one(tx,'INSERT INTO ai_jobs(user_id,course_id,type,payload,status) VALUES($1,$2,$3,$4,$5) RETURNING *',[user.id,cid,type,JSON.stringify(payload),status]);return job;
 };
 return sql?enqueue(sql):db.transaction(enqueue);
}
@Injectable()
export class JobWorker implements OnModuleInit,OnModuleDestroy {
 private timer?:NodeJS.Timeout;private busy=false;private closing=false;
 onModuleInit(){this.timer=setInterval(()=>void this.tick(),1500);this.timer.unref();void this.tick();}
 onModuleDestroy(){this.closing=true;if(this.timer)clearInterval(this.timer);}
 async tick(){
  if(this.busy||this.closing)return;this.busy=true;
  try{
   // A lease bounds recovery after a process crash without stealing live work from another replica.
   await db.query(`UPDATE ai_jobs SET status='failed',error='Worker stopped or exceeded ten-minute processing lease. Submit a new job to retry.',finished_at=now() WHERE status='running' AND started_at<now()-interval '10 minutes'`);
   await db.query(`UPDATE documents SET status='failed',error='Document worker interrupted; upload again to retry.' WHERE status='processing' AND EXISTS(SELECT 1 FROM ai_jobs j WHERE j.type='document' AND j.payload->>'document_id'=documents.id::text AND j.status='failed')`);
   const job=await db.transaction(async tx=>{const job=await one(tx,`SELECT * FROM ai_jobs WHERE status='pending' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1`);if(!job)return null;const lease=job.type==='document'?await acquireWork(tx,'document'):null;if(job.type==='document'&&!lease)return null;job.workLease=lease;await tx.query(`UPDATE ai_jobs SET status='running',started_at=now() WHERE id=$1`,[job.id]);return job;});
   if(job)await (job.workLease?maintainWork(job.workLease,signal=>this.run(job,signal)):this.run(job));
  }catch(error:any){console.error(JSON.stringify({event:'worker_tick_failed',message:error.message}));}finally{this.busy=false;}
 }
 async run(job:any,signal?:AbortSignal){try{
  if(job.type==='document'){
   const document=await one(db,'SELECT * FROM documents WHERE id=$1',[job.payload.document_id]);if(!document)throw new Error('Document no longer exists');
   await db.query(`UPDATE documents SET status='processing',error=NULL WHERE id=$1`,[document.id]);
   const chunks=chunkText(await extractText(document.storage_key,signal));const embeddings:number[][]=[];
   for(const chunk of chunks){signal?.throwIfAborted();embeddings.push(await embed(chunk));}signal?.throwIfAborted();
   await db.transaction(async tx=>{if(job.workLease&&!await one(tx,'SELECT lease_id FROM heavy_slots WHERE kind=$1 AND slot=$2 AND lease_id=$3 AND expires_at>clock_timestamp() FOR UPDATE',[job.workLease.kind,job.workLease.slot,job.workLease.lease_id]))throw Error('Quyền xử lý tài liệu đã hết hạn');signal?.throwIfAborted();await tx.query('DELETE FROM document_chunks WHERE document_id=$1',[document.id]);for(const [index,chunk] of chunks.entries())await tx.query('INSERT INTO document_chunks(document_id,chunk_index,content,embedding) VALUES($1,$2,$3,$4::vector)',[document.id,index,chunk,vector(embeddings[index])]);await tx.query(`UPDATE documents SET status='ready',chunk_count=$1 WHERE id=$2`,[chunks.length,document.id]);await done(tx,job.id,{document_id:document.id,chunk_count:chunks.length,provider:config.embedding});await notifyCourse(tx,document.course_id,job.user_id,`document:${document.id}:ready`,'Có tài liệu mới sẵn sàng',coursePath(document.course_id,'documents',`&document=${document.id}`));});
  }else if(job.type==='quiz'){
   if(job.payload.purpose==='practice'){
    const user=await one(db,'SELECT id,role FROM users WHERE id=$1',[job.user_id]);if(!user)throw new Error('Tài khoản không còn tồn tại');
    requireRole(user,'student');await accessCourse(user,job.course_id);
   }
   const chunks=await db.query(`SELECT c.content FROM document_chunks c JOIN documents d ON d.id=c.document_id WHERE d.id=$1 AND d.course_id=$2 AND d.status='ready' ORDER BY c.chunk_index LIMIT 8`,[job.payload.document_id,job.course_id]);if(!chunks.length)throw new Error('Document has no ready chunks');
   const questions=await makeQuiz(chunks.map((c:any)=>c.content).join('\n').slice(0,18000),job.payload.count,job.payload.topic || 'Tổng quan');
   if(job.payload.purpose==='practice'){
    // A student's personal practice never writes to the teacher's question bank or submissions.
    const document=await one(db,'SELECT id,filename FROM documents WHERE id=$1',[job.payload.document_id]);
    await done(db,job.id,{questions:questions.map((q:any,i:number)=>({...q,id:`${job.id}-${i}`})),document,provider:config.llm,is_practice:true});
    return;
   }
   const saved=await db.transaction(async tx=>{const saved=[];for(const q of questions){if(await one(tx,'SELECT 1 FROM questions WHERE course_id=$1 AND content=$2',[job.course_id,q.content]))continue;saved.push(await insertQuestion(job.course_id,{...q,document_id:job.payload.document_id},tx));}if(!saved.length)throw new Error('Không tạo được câu hỏi mới; nội dung trùng hoặc quá ngắn.');await done(tx,job.id,{questions:saved,provider:config.llm,requires_review:true});return saved;});
  }else if(job.type==='grade'){
   const submission=await one(db,'SELECT * FROM submissions WHERE id=$1',[job.payload.submission_id]);if(!submission||submission.status==='in_progress')throw new Error('Bài làm chưa nộp');
   const answers=await db.query('SELECT * FROM answers WHERE submission_id=$1',[submission.id]);const suggestions:any[]=[];
   for(const q of submission.snapshot.filter((q:any)=>q.type==='essay')){const a=answers.find((a:any)=>a.question_id===q.id);if(a&&a.graded_by!=='teacher')suggestions.push({answer_id:a.id,...await gradeEssay(q,a.answer_text)});}
   await db.transaction(async tx=>{await tx.query('SELECT id FROM submissions WHERE id=$1 FOR UPDATE',[submission.id]);for(const s of suggestions)await tx.query(`UPDATE answers SET ai_suggestion=$1 WHERE id=$2 AND graded_by IS DISTINCT FROM 'teacher'`,[JSON.stringify(s),s.answer_id]);await done(tx,job.id,{submission_id:submission.id,suggestions,provider:config.llm,requires_review:true});});
  }else throw new Error('Unsupported background job');
 }catch(error:any){if(error instanceof HeavyBusy&&job.type==='document'){await db.query("UPDATE ai_jobs SET status='pending',started_at=NULL WHERE id=$1",[job.id]);await db.query("UPDATE documents SET status='uploaded',error=NULL WHERE id=$1",[job.payload.document_id]);return;}console.error(JSON.stringify({event:'job_failed',job_id:job.id,message:error.message}));const message=String(error.message || 'AI processing failed').slice(0,500);await db.query(`UPDATE ai_jobs SET status='failed',error=$1,finished_at=now() WHERE id=$2`,[message,job.id]);if(job.type==='document')await db.query(`UPDATE documents SET status='failed',error=$1 WHERE id=$2`,[message,job.payload.document_id]);}}
}
async function done(tx:Sql,jid:string,result:unknown){await tx.query(`UPDATE ai_jobs SET status='done',result=$1,finished_at=now() WHERE id=$2`,[JSON.stringify(result),jid]);}
