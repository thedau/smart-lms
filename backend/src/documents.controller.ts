import {UploadCapacity} from './upload-capacity';
import {documentDownloadToken,verifyDocumentDownload} from './document-download';
import {Controller,Get,HttpCode,Param,Post,Query,Req,Res,StreamableFile,UploadedFile,UseInterceptors} from '@nestjs/common';
import {FileInterceptor} from '@nestjs/platform-express';
import {ApiBearerAuth,ApiBody,ApiConsumes,ApiTags} from '@nestjs/swagger';
import {memoryStorage} from 'multer';
import {db,one} from './db';
import {accessCourse,fail,id,Public} from './security';
import {config} from './config';
import {fileBuffer,signedObjectDownload,storeUpload} from './storage';
import {createDocumentJob} from './document-jobs';
import {documentText} from './domain';
@ApiTags('Documents') @ApiBearerAuth() @Controller()
export class DocumentsController {
 @Get('courses/:id/documents') async documents(@Req() req:any,@Param('id') cid:string){await accessCourse(req.user,cid);return db.query('SELECT id,course_id,filename,mime_type,status,chunk_count,error,created_at FROM documents WHERE course_id=$1 ORDER BY created_at DESC',[cid]);}
 @Get('documents/:id/study') async study(@Req() req:any,@Param('id') did:string){
  const doc=await one(db,'SELECT id,course_id,filename,status FROM documents WHERE id=$1',[id(did)]);if(!doc)fail(404,'Không tìm thấy tài liệu');
  await accessCourse(req.user,doc.course_id);if(doc.status!=='ready')fail(409,'Tài liệu chưa xử lý xong');
  const chunks=await db.query('SELECT content FROM document_chunks WHERE document_id=$1 ORDER BY chunk_index',[doc.id]);
  return {document_id:doc.id,filename:doc.filename,text:documentText(chunks.map((c:any)=>c.content))};
 }
 @Get('documents/:id/preview') async preview(@Req() req:any,@Param('id') did:string,@Res({passthrough:true}) res:any){
  const doc=await one(db,'SELECT course_id,filename,storage_key FROM documents WHERE id=$1',[id(did)]);if(!doc)fail(404,'Không tìm thấy tài liệu');
  await accessCourse(req.user,doc.course_id);if(!doc.storage_key.toLowerCase().endsWith('.pdf'))fail(415,'Chỉ xem trước PDF bằng trình đọc này');
  res.set({'Content-Type':'application/pdf','Content-Disposition':`inline; filename*=UTF-8''${encodeURIComponent(doc.filename)}`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
  return new StreamableFile(await fileBuffer(doc.storage_key));
 }
 @Post('courses/:id/documents') @HttpCode(202) @UseInterceptors(UploadCapacity,FileInterceptor('file',{storage:memoryStorage(),limits:{fileSize:10*1024*1024,files:1}}))
 @ApiConsumes('multipart/form-data') @ApiBody({schema:{type:'object',properties:{file:{type:'string',format:'binary'}}}})
 async upload(@Req() req:any,@Param('id') cid:string,@UploadedFile() file:Express.Multer.File){
  await accessCourse(req.user,cid,true);if(!file||file.size<4)fail(400,'Chọn tài liệu cần tải lên');
  const {filename,key}=await storeUpload(cid,file);
  return db.transaction(async tx=>{
   await accessCourse(req.user,cid,true,tx);
   const doc=await one(tx,'INSERT INTO documents(course_id,filename,storage_key,mime_type) VALUES($1,$2,$3,$4) RETURNING id,course_id,filename,status,created_at',[cid,filename,key,file.mimetype]);
   const job=await createDocumentJob(req.user,cid,doc.id,tx);return {...doc,job_id:job.id};
  });
 }
 @Post('documents/:id/retry') @HttpCode(202) async retryDocument(@Req() req:any,@Param('id') did:string){
  return db.transaction(async tx=>{
   const doc=await one(tx,'SELECT * FROM documents WHERE id=$1 FOR UPDATE',[id(did)]);if(!doc)fail(404,'Không tìm thấy tài liệu');
   await accessCourse(req.user,doc.course_id,true,tx);if(doc.status!=='failed')fail(409,'Chỉ xử lý lại tài liệu đang báo thất bại');
   const job=await createDocumentJob(req.user,doc.course_id,doc.id,tx);
   await tx.query("UPDATE documents SET status='uploaded',error=NULL WHERE id=$1",[doc.id]);
   return {document_id:doc.id,job_id:job.id,status:'pending'};
  });
 }
 @Get('documents/:id/download') async download(@Req() req:any,@Param('id') did:string){const doc=await one(db,'SELECT * FROM documents WHERE id=$1',[id(did)]);if(!doc)fail(404,'Không tìm thấy tài liệu');await accessCourse(req.user,doc.course_id);if(config.storage!=='local')return {url:await signedObjectDownload(doc.storage_key,doc.filename),expires_in:300};const token=documentDownloadToken(did,req.user.id,req.authVersion,req.authSession);return {url:`/api/v1/documents/${did}/content?token=${token}`,expires_in:300};}
 @Public() @Get('documents/:id/content') async content(@Param('id') did:string,@Query('token') token:string,@Res({passthrough:true}) res:any){const data=verifyDocumentDownload(token,id(did));const doc=await one(db,'SELECT * FROM documents WHERE id=$1',[did]);if(!doc)fail(404,'Không tìm thấy tài liệu');const user=await one(db,'SELECT u.id,u.email,u.full_name,u.role,u.session_version FROM users u JOIN auth_sessions s ON s.user_id=u.id AND s.id=$2 WHERE u.id=$1 AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()',[data.user_id,data.sid]);if(!user||user.session_version!==data.sv)fail(401,'Tài khoản không tồn tại');await accessCourse(user,doc.course_id);res.set({'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(doc.filename)}`,'Cache-Control':'private, no-store'});return new StreamableFile(await fileBuffer(doc.storage_key));}
 @Get('document-jobs/:id') async job(@Req() req:any,@Param('id') jid:string){
  const job=await one(db,'SELECT * FROM document_jobs WHERE id=$1',[id(jid)]);
  if(!job)fail(404,'Không tìm thấy tác vụ');
  if(job.user_id!==req.user.id&&req.user.role!=='admin')fail(403,'Bạn không có quyền xem tác vụ này');
  await accessCourse(req.user,job.course_id);
  return job;
 }
}
