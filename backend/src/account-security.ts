import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import {Injectable,OnModuleInit,OnModuleDestroy} from '@nestjs/common';
import {z} from 'zod';
import {config} from './config';
import {db,one,Sql} from './db';
import {fail,hash,parse,password} from './security';

export function mailSettings(){
 const host=process.env.SMTP_HOST,from=process.env.SMTP_FROM,origin=process.env.PUBLIC_APP_URL;
 if(!host||!from||!origin)return null;
 const url=new URL(origin),local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
 if(url.username||url.password||url.search||url.hash||url.protocol!=='https:'&&!(local&&process.env.NODE_ENV!=='production'))throw Error('PUBLIC_APP_URL requires a trusted HTTPS URL');
 const insecure=process.env.SMTP_LOCAL_TEST==='true';
 if(insecure&&(process.env.NODE_ENV==='production'||!['localhost','127.0.0.1','::1'].includes(host)))throw Error('Insecure SMTP is only allowed for local tests');
 const port=Number(process.env.SMTP_PORT||587);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid SMTP_PORT');
 if(Boolean(process.env.SMTP_USER)!==Boolean(process.env.SMTP_PASSWORD))throw Error('SMTP user and password must be configured together');
 return {host,from,origin:origin.replace(/\/$/,''),port,insecure};
}
const mailKey=()=>createHash('sha256').update('smart-lms-mail-outbox\0'+config.jwtSecret).digest();
export function sealMail(value:unknown){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',mailKey(),iv),bytes=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),bytes]).toString('base64');}
export function openMail(value:string){const bytes=Buffer.from(value,'base64'),cipher=createDecipheriv('aes-256-gcm',mailKey(),bytes.subarray(0,12));cipher.setAuthTag(bytes.subarray(12,28));return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString('utf8'));}
async function queue(sql:Sql,to:string,subject:string,text:string){await sql.query('INSERT INTO mail_outbox(payload) VALUES($1)',[sealMail({to,subject,text})]);}
export async function revokeSessions(sql:Sql,userId:string){
 await sql.query('UPDATE auth_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL',[userId]);
 await sql.query('UPDATE users SET session_version=session_version+1 WHERE id=$1',[userId]);
 await sql.query('UPDATE refresh_tokens SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL',[userId]);
 await sql.query('UPDATE password_resets SET used_at=now() WHERE user_id=$1 AND used_at IS NULL',[userId]);
}
export async function logoutEverywhere(userId:string){return db.transaction(async tx=>{await one(tx,'SELECT id FROM users WHERE id=$1 FOR UPDATE',[userId]);await revokeSessions(tx,userId);return {ok:true};});}
const newPassword=z.object({new_password:password,confirm_password:password}).refine(v=>v.new_password===v.confirm_password,'Hai mật khẩu phải giống nhau');
export async function changePassword(userId:string,body:unknown){
 const v=parse(newPassword.and(z.object({current_password:z.string().min(1).max(200)})),body);
 return db.transaction(async tx=>{const u=await one(tx,'SELECT * FROM users WHERE id=$1 FOR UPDATE',[userId]);
  if(!await bcrypt.compare(v.current_password,u.password_hash))fail(400,'Mật khẩu hiện tại không đúng');
  if(await bcrypt.compare(v.new_password,u.password_hash))fail(400,'Hãy chọn mật khẩu mới khác mật khẩu cũ');
  await tx.query('UPDATE users SET password_hash=$1 WHERE id=$2',[await bcrypt.hash(v.new_password,12),userId]);await revokeSessions(tx,userId);
  if(mailSettings())await queue(tx,u.email,'Smart LMS: mật khẩu đã thay đổi','Mật khẩu của bạn đã đổi. Các phiên cũ đã được đăng xuất. Nếu không phải bạn, hãy liên hệ người quản trị.');return {ok:true};});
}
export async function forgotPassword(body:unknown){
 const started=Date.now(),v=parse(z.object({email:z.email().max(254).transform(s=>s.toLowerCase().trim())}),body),settings=mailSettings();
 if(!settings)fail(503,'Chưa bật khôi phục qua email. Hãy liên hệ quản trị viên.');
 await db.transaction(async tx=>{
  const key=hash(v.email);await tx.query('INSERT INTO recovery_limits(key_hash,window_at,last_at,requests) VALUES($1,now(),now()-interval \'2 minutes\',0) ON CONFLICT DO NOTHING',[key]);
  const limit=await one(tx,'SELECT *,clock_timestamp() AS server_now FROM recovery_limits WHERE key_hash=$1 FOR UPDATE',[key]);
  const now=new Date(limit.server_now).getTime(),fresh=now-new Date(limit.window_at).getTime()>=3600000;
  if(!fresh&&(limit.requests>=3||now-new Date(limit.last_at).getTime()<60000))return;
  await tx.query('UPDATE recovery_limits SET window_at=CASE WHEN $2 THEN now() ELSE window_at END,last_at=now(),requests=CASE WHEN $2 THEN 1 ELSE requests+1 END WHERE key_hash=$1',[key,fresh]);
  const u=await one(tx,'SELECT id,email,session_version FROM users WHERE email=$1 FOR UPDATE',[v.email]);if(!u)return;
  const token=randomBytes(32).toString('base64url');
  await tx.query('INSERT INTO password_resets(token_hash,user_id,session_version,expires_at) VALUES($1,$2,$3,now()+interval \'15 minutes\')',[hash(token),u.id,u.session_version]);
  await queue(tx,u.email,'Smart LMS: khôi phục mật khẩu',`Đặt mật khẩu mới trong 15 phút: ${settings!.origin}/#/reset-password?token=${token}\nNếu không yêu cầu, bạn có thể bỏ qua thư này.`);
 });
 const delay=Math.max(0,350-(Date.now()-started));if(delay)await new Promise(r=>setTimeout(r,delay));
 return {message:'Nếu email có trong hệ thống và đủ điều kiện, liên kết khôi phục sẽ được gửi. Hãy kiểm tra cả thư rác.'};
}
export async function resetPassword(body:unknown){
 const v=parse(newPassword.and(z.object({token:z.string().regex(/^[A-Za-z0-9_-]{43}$/)})),body),digest=hash(v.token);
 const nextHash=await bcrypt.hash(v.new_password,12);
 return db.transaction(async tx=>{
  const target=await one(tx,'SELECT user_id FROM password_resets WHERE token_hash=$1',[digest]);if(!target)fail(400,'Liên kết không hợp lệ hoặc đã hết hạn');
  const u=await one(tx,'SELECT * FROM users WHERE id=$1 FOR UPDATE',[target.user_id]);
  const t=await one(tx,'SELECT *,clock_timestamp() AS server_now FROM password_resets WHERE token_hash=$1 FOR UPDATE',[digest]);
  if(t.used_at||new Date(t.expires_at)<=new Date(t.server_now)||t.session_version!==u.session_version)fail(400,'Liên kết không hợp lệ hoặc đã hết hạn');
  if(await bcrypt.compare(v.new_password,u.password_hash))fail(400,'Hãy chọn mật khẩu mới khác mật khẩu cũ');
  await tx.query('UPDATE users SET password_hash=$1 WHERE id=$2',[nextHash,u.id]);await revokeSessions(tx,u.id);
  if(mailSettings())await queue(tx,u.email,'Smart LMS: đã khôi phục mật khẩu','Mật khẩu đã được khôi phục. Các phiên cũ và liên kết khôi phục đã bị thu hồi. Hãy đăng nhập bằng mật khẩu mới.');return {ok:true};
 });
}
export async function deliverMail(send:(message:any)=>Promise<unknown>){
 const item=await db.transaction(async tx=>{const row=await one(tx,"SELECT * FROM mail_outbox WHERE sent_at IS NULL AND attempts<3 AND available_at<=now() ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1");if(row)await tx.query("UPDATE mail_outbox SET attempts=attempts+1,available_at=now()+interval '5 minutes' WHERE id=$1",[row.id]);return row;});
 if(!item)return false;
 try{await send({...openMail(item.payload),messageId:`<${item.id}@smart-lms>`});await db.query("UPDATE mail_outbox SET sent_at=now(),payload='' WHERE id=$1",[item.id]);}
 catch{console.error(JSON.stringify({event:'mail_delivery_failed',id:item.id}));}return true;
}
export function createMailTransport(){const s=mailSettings();if(!s)return null;return nodemailer.createTransport({host:s.host,port:s.port,secure:s.port===465,requireTLS:!s.insecure,ignoreTLS:s.insecure,auth:process.env.SMTP_USER?{user:process.env.SMTP_USER,pass:process.env.SMTP_PASSWORD}:undefined,connectionTimeout:10000,socketTimeout:20000,disableFileAccess:true,disableUrlAccess:true});}
@Injectable()
export class MailWorker implements OnModuleInit,OnModuleDestroy {
 private timer?:NodeJS.Timeout;private busy=false;
 onModuleInit(){const s=mailSettings();if(!s)return;const transport=createMailTransport()!;
  this.timer=setInterval(async()=>{if(this.busy||!db.isInitialized)return;this.busy=true;try{await deliverMail(m=>transport.sendMail({...m,from:s.from}));await db.query("DELETE FROM password_resets WHERE expires_at<now()-interval '1 day'; DELETE FROM recovery_limits WHERE last_at<now()-interval '1 day'; DELETE FROM mail_outbox WHERE created_at<now()-interval '2 days'");}catch{console.error(JSON.stringify({event:'mail_worker_failed'}));}finally{this.busy=false;}},2000);this.timer.unref();
 }
 onModuleDestroy(){if(this.timer)clearInterval(this.timer);}
}
