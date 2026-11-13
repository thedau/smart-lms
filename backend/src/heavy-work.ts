import {HttpException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {db,Sql} from './db';
export class HeavyBusy extends HttpException{constructor(){super({error:{code:'RESOURCE_BUSY',message:'Máy chủ đang xử lý tác vụ lớn. Vui lòng thử lại sau vài giây.',retry_after_seconds:5}},429);}}
export type WorkLease={kind:string;slot:number;lease_id:string};
export async function acquireWork(sql:Sql,kind:'archive'|'document'):Promise<WorkLease|null>{const rows=await sql.query(`WITH acquired AS(UPDATE heavy_slots SET lease_id=$2,expires_at=clock_timestamp()+interval '2 minutes' WHERE (kind,slot)=(SELECT kind,slot FROM heavy_slots WHERE kind=$1 AND (lease_id IS NULL OR expires_at<=clock_timestamp()) ORDER BY slot FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING kind,slot,lease_id) SELECT * FROM acquired`,[kind,randomUUID()]);return rows[0]||null;}
export async function maintainWork<T>(lease:WorkLease,run:(signal:AbortSignal)=>Promise<T>){
 const controller=new AbortController();let updating=false;
 const timer=setInterval(()=>{if(updating)return;updating=true;void db.query("WITH renewed AS(UPDATE heavy_slots SET expires_at=clock_timestamp()+interval '2 minutes' WHERE kind=$1 AND slot=$2 AND lease_id=$3 AND expires_at>clock_timestamp() RETURNING lease_id) SELECT lease_id FROM renewed",[lease.kind,lease.slot,lease.lease_id]).then(rows=>{if(!rows.length)controller.abort();}).catch(()=>controller.abort()).finally(()=>updating=false);},20000);timer.unref();
 try{const result=await run(controller.signal);controller.signal.throwIfAborted();return result;}finally{clearInterval(timer);await db.query('UPDATE heavy_slots SET lease_id=NULL,expires_at=NULL WHERE kind=$1 AND slot=$2 AND lease_id=$3',[lease.kind,lease.slot,lease.lease_id]);}
}
export async function withHeavyWork<T>(kind:'archive'|'document',run:(signal:AbortSignal)=>Promise<T>){const lease=await acquireWork(db,kind);if(!lease)throw new HeavyBusy();return maintainWork(lease,run);}
