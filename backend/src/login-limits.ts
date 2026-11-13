import {createHash,randomUUID} from 'node:crypto';
import {HttpException,Injectable,OnModuleInit,OnModuleDestroy} from '@nestjs/common';
import {db,Sql} from './db';
export type LoginTicket={key:string;revision:string};
// Reserve before bcrypt: concurrent guesses cannot all pass an unchecked counter.
// Successful authentication only clears its own revision, preserving newer attempts.
export async function beginLogin(sql:Sql,email:string):Promise<LoginTicket>{
 const key=createHash('sha256').update(email.trim().toLowerCase()).digest('hex'),revision=randomUUID();
 const rows=await sql.query(`INSERT INTO login_limits(key_hash,window_at,attempts,revision,last_at) VALUES($1,clock_timestamp(),1,$2,clock_timestamp())
 ON CONFLICT(key_hash) DO UPDATE SET
 attempts=CASE WHEN login_limits.window_at<=clock_timestamp()-interval '5 minutes' THEN 1 ELSE login_limits.attempts+1 END,
 window_at=CASE WHEN login_limits.window_at<=clock_timestamp()-interval '5 minutes' THEN clock_timestamp() ELSE login_limits.window_at END,
 revision=EXCLUDED.revision,last_at=clock_timestamp()
 WHERE login_limits.window_at<=clock_timestamp()-interval '5 minutes' OR login_limits.attempts<10 RETURNING key_hash`,[key,revision]);
 if(!rows.length)throw new HttpException({error:{code:'RATE_LIMITED',message:'Quá nhiều lần thử đăng nhập. Vui lòng thử lại sau 5 phút.'}},429);
 return {key,revision};
}
export async function finishLogin(sql:Sql,ticket:LoginTicket){await sql.query('DELETE FROM login_limits WHERE key_hash=$1 AND revision=$2',[ticket.key,ticket.revision]);}
export async function pruneAuthentication(sql:Sql){
 await sql.query("DELETE FROM auth_sessions WHERE id IN(SELECT id FROM auth_sessions WHERE expires_at<now()-interval '1 day' ORDER BY expires_at LIMIT 1000)");
 await sql.query("DELETE FROM login_limits WHERE key_hash IN(SELECT key_hash FROM login_limits WHERE last_at<now()-interval '1 day' ORDER BY last_at LIMIT 1000)");
 await sql.query("DELETE FROM refresh_tokens WHERE id IN(SELECT id FROM refresh_tokens WHERE expires_at<now()-interval '1 day' ORDER BY expires_at LIMIT 1000)");
}
@Injectable() export class AuthenticationMaintenance implements OnModuleInit,OnModuleDestroy {
 private timer?:ReturnType<typeof setInterval>;private busy=false;
 onModuleInit(){this.timer=setInterval(()=>void this.tick(),600000);this.timer.unref();}
 onModuleDestroy(){if(this.timer)clearInterval(this.timer);}
 async tick(){if(this.busy||!db.isInitialized)return;this.busy=true;try{await pruneAuthentication(db);}catch{console.error(JSON.stringify({event:'authentication_cleanup_failed'}));}finally{this.busy=false;}}
}
