import {acquireWork,maintainWork,HeavyBusy} from './heavy-work';
import {notifyCourse,coursePath} from './teaching-common';
import {Injectable,OnModuleDestroy,OnModuleInit} from '@nestjs/common';
import {db,one,Sql} from './db';
import {User} from './security';
import {chunkText} from './domain';
import {extractText} from './storage';
export async function createDocumentJob(user:User,courseId:string,documentId:string,sql:Sql=db){
 return one(sql,'INSERT INTO document_jobs(user_id,course_id,document_id) VALUES($1,$2,$3) RETURNING *',[user.id,courseId,documentId]);
}
@Injectable()
export class DocumentWorker implements OnModuleInit,OnModuleDestroy {
 private timer?:NodeJS.Timeout;private busy=false;private closing=false;
 onModuleInit(){this.timer=setInterval(()=>void this.tick(),1500);this.timer.unref();void this.tick();}
 onModuleDestroy(){this.closing=true;if(this.timer)clearInterval(this.timer);}
 async tick(){
  if(this.busy||this.closing)return;this.busy=true;
  try{
   await db.query(`UPDATE document_jobs SET status='failed',error='Document worker interrupted; retry processing.',finished_at=now() WHERE status='running' AND started_at<now()-interval '10 minutes'`);
   await db.query(`UPDATE documents SET status='failed',error='Document worker interrupted; retry processing.' WHERE status='processing' AND EXISTS(SELECT 1 FROM document_jobs j WHERE j.document_id=documents.id AND j.status='failed') AND NOT EXISTS(SELECT 1 FROM document_jobs j WHERE j.document_id=documents.id AND j.status IN ('pending','running'))`);
   const job=await db.transaction(async tx=>{
    const job=await one(tx,`SELECT * FROM document_jobs WHERE status='pending' ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT 1`);
    if(!job)return null;const lease=await acquireWork(tx,'document');if(!lease)return null;
    job.workLease=lease;await tx.query(`UPDATE document_jobs SET status='running',started_at=now() WHERE id=$1`,[job.id]);return job;
   });
   if(job)await maintainWork(job.workLease,signal=>this.run(job,signal));
  }catch(error:any){console.error(JSON.stringify({event:'document_worker_tick_failed',message:error.message}));}finally{this.busy=false;}
 }
 async run(job:any,signal?:AbortSignal){try{
  const document=await one(db,'SELECT * FROM documents WHERE id=$1',[job.document_id]);if(!document)throw new Error('Document no longer exists');
  await db.query(`UPDATE documents SET status='processing',error=NULL WHERE id=$1`,[document.id]);
  const chunks=chunkText(await extractText(document.storage_key,signal));signal?.throwIfAborted();
  await db.transaction(async tx=>{
   if(!await one(tx,'SELECT lease_id FROM heavy_slots WHERE kind=$1 AND slot=$2 AND lease_id=$3 AND expires_at>clock_timestamp() FOR UPDATE',[job.workLease.kind,job.workLease.slot,job.workLease.lease_id]))throw Error('Quyền xử lý tài liệu đã hết hạn');
   signal?.throwIfAborted();await tx.query('DELETE FROM document_chunks WHERE document_id=$1',[document.id]);
   for(const [index,chunk] of chunks.entries())await tx.query('INSERT INTO document_chunks(document_id,chunk_index,content) VALUES($1,$2,$3)',[document.id,index,chunk]);
   await tx.query(`UPDATE documents SET status='ready',chunk_count=$1,error=NULL WHERE id=$2`,[chunks.length,document.id]);
   await tx.query(`UPDATE document_jobs SET status='done',result=$1,finished_at=now() WHERE id=$2`,[JSON.stringify({document_id:document.id,chunk_count:chunks.length}),job.id]);
   await notifyCourse(tx,document.course_id,job.user_id,`document:${document.id}:ready`,'Có tài liệu mới sẵn sàng',coursePath(document.course_id,'documents',`&document=${document.id}`));
  });
 }catch(error:any){
  if(error instanceof HeavyBusy){await db.query("UPDATE document_jobs SET status='pending',started_at=NULL WHERE id=$1",[job.id]);await db.query("UPDATE documents SET status='uploaded',error=NULL WHERE id=$1",[job.document_id]);return;}
  console.error(JSON.stringify({event:'document_job_failed',job_id:job.id,message:error.message}));
  const message=String(error.message||'Document processing failed').slice(0,500);
  await db.query(`UPDATE document_jobs SET status='failed',error=$1,finished_at=now() WHERE id=$2`,[message,job.id]);
  await db.query(`UPDATE documents SET status='failed',error=$1 WHERE id=$2`,[message,job.document_id]);
 }}
}
