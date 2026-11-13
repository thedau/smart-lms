import {activeSession,deviceLabel} from './sessions';
import {beginLogin,finishLogin} from './login-limits';
import {ArgumentsHost,CanActivate,Catch,ExceptionFilter,ExecutionContext,HttpException,Injectable,SetMetadata} from '@nestjs/common';
import {Reflector} from '@nestjs/core';
import {createHash,randomBytes} from 'node:crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import {z,ZodError} from 'zod';
import {db,one,Sql} from './db';
import {config} from './config';
export type User={id:string;email:string;full_name:string;role:'admin'|'teacher'|'student';created_at?:string;session_version?:number};
export const Public=()=>SetMetadata('public',true);
export const fail=(status:number,message:string,code?:string):never=>{throw new HttpException({error:{code:code || ({400:'BAD_REQUEST',401:'UNAUTHORIZED',403:'FORBIDDEN',404:'NOT_FOUND',409:'CONFLICT',429:'RATE_LIMITED'} as Record<number,string>)[status] || 'ERROR',message}},status);};
export const id=(value:string)=>{if(!z.uuid().safeParse(value).success) fail(400,'ID không hợp lệ');return value;};
export const requireRole=(u:User,...roles:string[])=>{if(!roles.includes(u.role))fail(403,'Bạn không có quyền thực hiện thao tác này');};
export const publicUser=(u:any):User=>({id:u.id,email:u.email,full_name:u.full_name,role:u.role,created_at:u.created_at});
export const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
export const parse=<T>(schema:z.ZodType<T>,data:unknown):T=>schema.parse(data);
export const text=z.string().trim().min(1).max(10000);
export const title=z.string().trim().min(2).max(200);
export const password=z.string().min(10).max(72).refine(v=>Buffer.byteLength(v,'utf8')<=72,'Mật khẩu tối đa 72 byte');
export const credentials=z.object({email:z.email().max(254).transform(v=>v.toLowerCase().trim()),password});
@Injectable()
export class AuthGuard implements CanActivate {
 constructor(private reflector:Reflector){}
 async canActivate(ctx:ExecutionContext):Promise<boolean>{
  const req=ctx.switchToHttp().getRequest();
  const isPublic=this.reflector.getAllAndOverride('public',[ctx.getHandler(),ctx.getClass()]);
  if(isPublic&&/^\/api\/v1\/auth\/(login|register|refresh|forgot-password|reset-password|recovery-status)\/?$/i.test(req.path||''))return true;
  const bearer=req.headers.authorization;
  if(!bearer){if(isPublic)return true;fail(401,'Vui lòng đăng nhập');}
  try {
   const token=jwt.verify(bearer.replace(/^Bearer /,''),config.jwtSecret,{algorithms:['HS256'],issuer:'smart-lms',audience:'smart-lms-web'}) as jwt.JwtPayload;
   if(token.type!=='access'||!z.uuid().safeParse(token.sid).success||!z.uuid().safeParse(token.sub).success)fail(401,'Token không hợp lệ');
   const user=await one(db,'SELECT u.id,u.email,u.full_name,u.role,u.created_at,u.session_version FROM users u JOIN auth_sessions s ON s.user_id=u.id AND s.id=$2 WHERE u.id=$1 AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()',[token.sub,token.sid]);
   if(!user||(token.sv??0)!==user.session_version)fail(401,'Phiên đã bị thu hồi');req.authVersion=user.session_version;req.authSession=token.sid;req.user=publicUser(user);return true;
  } catch{return fail(401,'Phiên đăng nhập không hợp lệ hoặc đã hết hạn');}
 }
}
@Catch()
export class ErrorFilter implements ExceptionFilter {
 catch(error:any,host:ArgumentsHost){
  const res=host.switchToHttp().getResponse();
  const parserErrors:Record<string,[number,string]>={'entity.parse.failed':[400,'Nội dung JSON không hợp lệ'],'entity.too.large':[413,'Dữ liệu gửi lên vượt quá giới hạn'],'encoding.unsupported':[415,'Mã hóa nội dung không được hỗ trợ'],'request.aborted':[400,'Yêu cầu chưa được gửi đầy đủ']};
  const parser=parserErrors[error?.type];if(parser)return res.status(parser[0]).json({error:{code:parser[0]===413?'PAYLOAD_TOO_LARGE':'INVALID_REQUEST',message:parser[1]}});
  if(error instanceof ZodError)return res.status(400).json({error:{code:'VALIDATION_ERROR',message:error.issues.map(e=>`${e.path.join('.')}: ${e.message}`).join('; ')}});
  if(error instanceof HttpException){const body=error.getResponse() as any;if(error.getStatus()===429&&Number.isInteger(body?.error?.retry_after_seconds))res.setHeader('Retry-After',String(body.error.retry_after_seconds));return res.status(error.getStatus()).json(body?.error?body:{error:{code:'REQUEST_ERROR',message:typeof body==='string'?body:body.message}});}
  if(error?.code==='23505')return res.status(409).json({error:{code:'CONFLICT',message:'Dữ liệu đã tồn tại'}});
  if(error?.code==='23503')return res.status(409).json({error:{code:'IN_USE',message:'Dữ liệu đang được sử dụng hoặc tham chiếu không tồn tại'}});
  console.error(JSON.stringify({level:'error',event:'request_failed',message:error?.message}));
  return res.status(500).json({error:{code:'INTERNAL_ERROR',message:'Có lỗi hệ thống. Vui lòng thử lại sau.'}});
 }
}
export async function accessCourse(u:User,courseId:string,write=false,sql:Sql=db){
 if(write)requireRole(u,'teacher','admin');
 const course=await one(sql,'SELECT * FROM courses WHERE id=$1',[id(courseId)]);
 if(!course)fail(404,'Không tìm thấy khóa học');
 if(u.role==='admin'||(u.role==='teacher'&&course.teacher_id===u.id))return course;
 if(write)fail(403,'Chỉ giảng viên sở hữu khóa học được thay đổi');
 if(!await one(sql,'SELECT 1 FROM enrollments WHERE course_id=$1 AND student_id=$2',[courseId,u.id]))fail(course.visibility==='private'?404:403,course.visibility==='private'?'Không tìm thấy khóa học':'Bạn cần đăng ký khóa học trước');
 return course;
}
export async function tokens(u:User,sql:Sql=db,sessionId?:string,label='Trình duyệt · Thiết bị'){
 const expires=new Date(Date.now()+config.refreshDays*86400000);
 const session=sessionId?await one(sql,'WITH renewed AS(UPDATE auth_sessions SET last_seen_at=now(),expires_at=$2 WHERE id=$1 AND user_id=$3 AND revoked_at IS NULL AND expires_at>clock_timestamp() RETURNING id) SELECT id FROM renewed',[sessionId,expires,u.id]):await one(sql,'INSERT INTO auth_sessions(user_id,device_label,expires_at) VALUES($1,$2,$3) RETURNING id',[u.id,label,expires]);
 if(!session)fail(401,'Phiên đã bị thu hồi');const refresh=randomBytes(48).toString('base64url');
 await sql.query('INSERT INTO refresh_tokens(user_id,token_hash,expires_at,session_id) VALUES($1,$2,$3,$4)',[u.id,hash(refresh),expires,session.id]);
 return {user:publicUser(u),access_token:jwt.sign({type:'access',sv:u.session_version??0,sid:session.id},config.jwtSecret,{subject:u.id,expiresIn:config.accessTtl,issuer:'smart-lms',audience:'smart-lms-web'}),refresh_token:refresh};
}
export async function register(body:unknown,userAgent?:unknown){
 const data=parse(credentials.extend({full_name:title}),body);
 const passwordHash=await bcrypt.hash(data.password,12);
 return db.transaction(async tx=>{const u=await one(tx,`INSERT INTO users(email,password_hash,full_name,role) VALUES($1,$2,$3,'student') RETURNING *`,[data.email,passwordHash,data.full_name]);
 return tokens(u,tx,undefined,deviceLabel(userAgent));});
}
export async function login(body:unknown,userAgent?:unknown){
 const data=parse(credentials,body),ticket=await beginLogin(db,data.email);const u=await one(db,'SELECT * FROM users WHERE email=$1',[data.email]);
 // A fixed dummy hash keeps the expensive bcrypt operation on unknown-email paths.
 const valid=await bcrypt.compare(data.password,u?.password_hash || '$2b$12$gLhyGKuS66o3EPfVO7ovVukhBFFkXCk9J6VdckRDed01h0LkWSQ6O');
 if(!u||!valid)fail(401,'Email hoặc mật khẩu không đúng');return db.transaction(async tx=>{const current=await one(tx,'SELECT * FROM users WHERE id=$1 FOR UPDATE',[u.id]);if(current.password_hash!==u.password_hash)fail(401,'Mật khẩu đã đổi. Hãy đăng nhập lại.');await finishLogin(tx,ticket);return tokens(current,tx,undefined,deviceLabel(userAgent));});
}
export async function refresh(body:unknown){
 const {refresh_token}=parse(z.object({refresh_token:z.string().min(30).max(300)}),body);
 return db.transaction(async tx=>{
  const target=await one(tx,'SELECT user_id FROM refresh_tokens WHERE token_hash=$1',[hash(refresh_token)]);if(!target)fail(401,'Phiên đã hết hạn');const u=await one(tx,'SELECT * FROM users WHERE id=$1 FOR UPDATE',[target.user_id]);const t=await one(tx,'SELECT * FROM refresh_tokens WHERE token_hash=$1 FOR UPDATE',[hash(refresh_token)]);
  if(!t||!t.session_id||t.revoked_at||new Date(t.expires_at).getTime()<=Date.now()||!await activeSession(tx,u.id,t.session_id))fail(401,'Refresh token đã hết hạn hoặc bị thu hồi');
  await tx.query('UPDATE refresh_tokens SET revoked_at=now() WHERE id=$1',[t.id]);
  return tokens(u,tx,t.session_id);
 });
}
