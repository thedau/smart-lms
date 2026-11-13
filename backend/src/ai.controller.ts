import {UploadCapacity} from './upload-capacity';
import {documentDownloadToken,verifyDocumentDownload} from './document-download';
import {createHash} from 'node:crypto';
import {boundedHistory,chatPrompt,retrievalQuestion} from './chat-context';
import {listChatSessions,readChatMessages,recentChatTurns,runningChat} from './chat-history';
import {Body,Controller,Get,HttpCode,HttpException,Param,Post,Query,Req,Res,StreamableFile,UploadedFile,UseInterceptors} from '@nestjs/common';
import {FileInterceptor} from '@nestjs/platform-express';
import {ApiBearerAuth,ApiBody,ApiConsumes,ApiTags} from '@nestjs/swagger';
import {memoryStorage} from 'multer';
import {z} from 'zod';
import {db,one} from './db';
import {accessCourse,fail,id,parse,Public,requireRole} from './security';
import {config} from './config';
import {fileBuffer,signedObjectDownload,storeUpload} from './storage';
import {createJob,vector} from './jobs';
import {complete,embed} from './ai.provider';
import {documentText,practiceSchema} from './domain';
import {listGeminiModels} from './gemini';
@ApiTags('Documents and AI') @ApiBearerAuth() @Controller()
export class AiController {
 @Get('ai/provider-status') async providerStatus(@Req() req:any){
  requireRole(req.user,'admin');
  const recent_failures=await db.query("SELECT type,error,created_at FROM ai_jobs WHERE user_id=$1 AND status='failed' ORDER BY created_at DESC LIMIT 5",[req.user.id]);
  const configured={llm_provider:config.llm,llm_model:process.env.LLM_MODEL||'',embedding_provider:config.embedding,embedding_model:process.env.EMBEDDING_MODEL_ID||'',dimensions:config.dimensions};
  if(config.llm!=='gemini'&&config.embedding!=='gemini')return {configured,recent_failures,embedding_models:[],generation_models:[],note:'Gemini chưa được bật trên backend'};
  try{
   const models=await listGeminiModels(process.env.GEMINI_API_KEY||'');
   return {configured,recent_failures,embedding_models:models.filter(m=>m.methods.includes('embedContent')).map(m=>m.name),generation_models:models.filter(m=>m.methods.includes('generateContent')).map(m=>m.name)};
  }catch(error:any){fail(502,`Không đọc được danh sách model. ${error.message}`);}
 }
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
 async upload(@Req() req:any,@Param('id') cid:string,@UploadedFile() file:Express.Multer.File){await accessCourse(req.user,cid,true);if(!file||file.size<4)fail(400,'Chọn tài liệu cần tải lên');const {filename,key}=await storeUpload(cid,file);const doc=await one(db,'INSERT INTO documents(course_id,filename,storage_key,mime_type) VALUES($1,$2,$3,$4) RETURNING id,course_id,filename,status,created_at',[cid,filename,key,file.mimetype]);try{const job=await createJob(req.user,'document',cid,{document_id:doc.id});return {...doc,job_id:job.id};}catch(error){await db.query(`UPDATE documents SET status='failed',error='Cannot queue document processing' WHERE id=$1`,[doc.id]);throw error;}}
 @Post('documents/:id/retry') @HttpCode(202) async retryDocument(@Req() req:any,@Param('id') did:string){
  return db.transaction(async tx=>{
   const doc=await one(tx,'SELECT * FROM documents WHERE id=$1 FOR UPDATE',[id(did)]);if(!doc)fail(404,'Không tìm thấy tài liệu');
   await accessCourse(req.user,doc.course_id,true,tx);if(doc.status!=='failed')fail(409,'Chỉ xử lý lại tài liệu đang báo thất bại');
   const job=await createJob(req.user,'document',doc.course_id,{document_id:doc.id},'pending',tx);
   await tx.query("UPDATE documents SET status='uploaded',error=NULL WHERE id=$1",[doc.id]);
   return {document_id:doc.id,job_id:job.id,status:'pending'};
  });
 }
 @Get('documents/:id/download') async download(@Req() req:any,@Param('id') did:string){const doc=await one(db,'SELECT * FROM documents WHERE id=$1',[id(did)]);if(!doc)fail(404,'Không tìm thấy tài liệu');await accessCourse(req.user,doc.course_id);if(config.storage!=='local')return {url:await signedObjectDownload(doc.storage_key,doc.filename),expires_in:300};const token=documentDownloadToken(did,req.user.id,req.authVersion,req.authSession);return {url:`/api/v1/documents/${did}/content?token=${token}`,expires_in:300};}
 @Public() @Get('documents/:id/content') async content(@Param('id') did:string,@Query('token') token:string,@Res({passthrough:true}) res:any){const data=verifyDocumentDownload(token,id(did));const doc=await one(db,'SELECT * FROM documents WHERE id=$1',[did]);if(!doc)fail(404,'Không tìm thấy tài liệu');const user=await one(db,'SELECT u.id,u.email,u.full_name,u.role,u.session_version FROM users u JOIN auth_sessions s ON s.user_id=u.id AND s.id=$2 WHERE u.id=$1 AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()',[data.user_id,data.sid]);if(!user||user.session_version!==data.sv)fail(401,'Tài khoản không tồn tại');await accessCourse(user,doc.course_id);res.set({'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(doc.filename)}`,'Cache-Control':'private, no-store'});return new StreamableFile(await fileBuffer(doc.storage_key));}
 @Post('ai/quiz-jobs') @HttpCode(202) async quiz(@Req() req:any,@Body() body:unknown){const data=parse(z.object({course_id:z.uuid(),document_id:z.uuid(),count:z.number().int().min(1).max(15).default(5),topic:z.string().max(120).default('Tổng quan')}),body);await accessCourse(req.user,data.course_id,true);const doc=await one(db,`SELECT 1 FROM documents WHERE id=$1 AND course_id=$2 AND status='ready'`,[data.document_id,data.course_id]);if(!doc)fail(409,'Tài liệu chưa sẵn sàng hoặc không thuộc khóa học');const job=await createJob(req.user,'quiz',data.course_id,data);return {job_id:job.id,status:job.status,provider:config.llm};}
 @Post('ai/practice-jobs') @HttpCode(202) async practice(@Req() req:any,@Body() body:unknown){
  requireRole(req.user,'student');const data=parse(practiceSchema,body);await accessCourse(req.user,data.course_id);
  const doc=await one(db,"SELECT 1 FROM documents WHERE id=$1 AND course_id=$2 AND status='ready'",[data.document_id,data.course_id]);
  if(!doc)fail(409,'Chọn tài liệu đã sẵn sàng trong khóa học này');
  const job=await createJob(req.user,'quiz',data.course_id,{...data,purpose:'practice'});
  return {job_id:job.id,status:job.status,provider:config.llm};
 }
 @Post('ai/grade-jobs') @HttpCode(202) async grade(@Req() req:any,@Body() body:unknown){const data=parse(z.object({submission_id:z.uuid()}),body);const s=await one(db,'SELECT s.*,e.course_id FROM submissions s JOIN exams e ON e.id=s.exam_id WHERE s.id=$1',[data.submission_id]);if(!s)fail(404,'Không tìm thấy bài làm');await accessCourse(req.user,s.course_id,true);if(s.status==='in_progress')fail(409,'Bài làm chưa nộp');const job=await createJob(req.user,'grade',s.course_id,data);return {job_id:job.id,status:job.status,provider:config.llm};}
 @Get('ai/jobs/:id') async job(@Req() req:any,@Param('id') jid:string){const job=await one(db,'SELECT * FROM ai_jobs WHERE id=$1',[id(jid)]);if(!job)fail(404,'Không tìm thấy tác vụ');if(job.user_id!==req.user.id&&req.user.role!=='admin')fail(403,'Bạn không có quyền xem tác vụ này');return job;}
 @Post('ai/chat') @HttpCode(200) async chat(@Req() req:any,@Body() body:unknown){
  const data=parse(z.object({course_id:z.uuid(),message:z.string().trim().min(2).max(2000),session_id:z.uuid().optional(),request_id:z.uuid().optional()}),body);
  await accessCourse(req.user,data.course_id);
  const fingerprint=createHash('sha256').update(data.message).digest('hex');
  type Reply={session_id:string;answer:string;sources:any[];provider:string};
  const prepared:{cached:Reply}|{session:{id:string};job:{id:string}}=await db.transaction(async tx=>{
   await tx.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[req.user.id]);
   const previous=data.request_id?await one(tx,`SELECT *,started_at>now()-interval '10 minutes' AS within_lease FROM ai_jobs WHERE user_id=$1 AND type='chat' AND payload->>'request_id'=$2 ORDER BY created_at DESC,id DESC LIMIT 1`,[req.user.id,data.request_id]):null;
   if(previous&&(previous.course_id!==data.course_id||previous.payload.message_hash!==fingerprint||(data.session_id&&data.session_id!==previous.payload.session_id)))fail(409,'Mã lần gửi không khớp nội dung hoặc cuộc trò chuyện');
   const requestedSession=data.session_id||previous?.payload.session_id;
   const session=requestedSession?await one(tx,'SELECT id FROM chat_sessions WHERE id=$1 AND user_id=$2 AND course_id=$3 FOR UPDATE',[requestedSession,req.user.id,data.course_id]):await one(tx,'INSERT INTO chat_sessions(user_id,course_id) VALUES($1,$2) RETURNING id',[req.user.id,data.course_id]);
   if(!session)fail(403,'Phiên chat không thuộc bạn hoặc khóa học');
   if(previous?.status==='done'){
    const message=await one(tx,"SELECT content,sources,provider FROM chat_messages WHERE id=$1 AND session_id=$2 AND role='assistant'",[previous.result.assistant_message_id,session.id]);
    if(!message)fail(409,'Không khôi phục được kết quả lần gửi trước. Hãy mở lại lịch sử.');
    return {cached:{session_id:session.id,answer:message.content,sources:message.sources,provider:message.provider||'unknown'}};
   }
   if(previous?.status==='running'&&previous.within_lease)fail(409,'Lần gửi này vẫn đang được xử lý. Hãy mở lại lịch sử hoặc chờ thêm.','CHAT_IN_PROGRESS');
   if(await one(tx,`SELECT id FROM ai_jobs WHERE user_id=$1 AND payload->>'session_id'=$2 AND ${runningChat} LIMIT 1`,[req.user.id,session.id]))fail(409,'Cuộc trò chuyện đang có câu hỏi chờ trả lời. Vui lòng chờ câu trả lời trước.','CHAT_IN_PROGRESS');
   const job=await createJob(req.user,'chat',data.course_id,{session_id:session.id,message_length:data.message.length,message_hash:fingerprint,...(data.request_id?{request_id:data.request_id}:{})},'running',tx);
   await tx.query('UPDATE ai_jobs SET started_at=now() WHERE id=$1',[job.id]);
   return {session,job};
  });
  if('cached' in prepared)return prepared.cached;
  const {session,job}=prepared;
  try{
   const history=boundedHistory(await recentChatTurns(db,session.id));
   const embedding=await embed(retrievalQuestion(data.message,history));
   const sources=await db.query(`SELECT c.content,c.chunk_index,d.id AS document_id,d.filename,1-(c.embedding<=>$1::vector) AS score FROM document_chunks c JOIN documents d ON d.id=c.document_id WHERE d.course_id=$2 AND d.status='ready' ORDER BY c.embedding<=>$1::vector LIMIT 5`,[vector(embedding),data.course_id]);
   const relevant=sources.filter((source:any)=>source.score>=Number(process.env.RAG_MIN_SCORE||(config.embedding==='demo'?'0.08':'0.3')));
   let answer='Tài liệu khóa học chưa đề cập đủ nội dung này. Hãy thử câu hỏi khác hoặc nhờ giảng viên bổ sung tài liệu.';
   if(relevant.length){
    if(config.llm==='demo')answer='Trích đoạn liên quan trong tài liệu:\n'+relevant.slice(0,3).map((source:any)=>`${source.content.slice(0,700)} [${source.filename}, đoạn ${source.chunk_index+1}]`).join('\n\n');
    else {const prompt=chatPrompt(data.message,history,relevant);answer=(await complete(prompt.system,prompt.user,1600)).slice(0,16000);}
   }
   const publicSources=relevant.map((source:any)=>({document_id:source.document_id,filename:source.filename,chunk_index:source.chunk_index,score:source.score,content:source.content.slice(0,500)}));
   await db.transaction(async tx=>{
    const current=await one(tx,'SELECT id,email,full_name,role FROM users WHERE id=$1',[req.user.id]);
    if(!current)fail(401,'Tài khoản không còn tồn tại');
    await accessCourse(current,data.course_id,false,tx);
    const currentJob=await one(tx,"SELECT status,started_at>now()-interval '10 minutes' AS within_lease FROM ai_jobs WHERE id=$1 FOR UPDATE",[job.id]);
    if(currentJob?.status!=='running'||!currentJob.within_lease)fail(409,'Tác vụ đã kết thúc hoặc hết thời gian xử lý. Hãy mở lại lịch sử.');
    const messages=await tx.query(`INSERT INTO chat_messages(session_id,role,content,sources,provider) VALUES($1,'user',$2,'[]',NULL),($1,'assistant',$3,$4,$5) RETURNING id,role`,[session.id,data.message,answer,JSON.stringify(publicSources),config.llm]);
    const assistant=messages.find((message:any)=>message.role==='assistant');
    await tx.query("UPDATE ai_jobs SET status='done',finished_at=now(),result=$1 WHERE id=$2",[JSON.stringify({session_id:session.id,provider:config.llm,assistant_message_id:assistant.id}),job.id]);
   });
   return {session_id:session.id,answer,sources:publicSources,provider:config.llm};
  }catch(error:any){
   await db.query("UPDATE ai_jobs SET status='failed',finished_at=now(),error='Không hoàn tất được câu trả lời. Kiểm tra quyền truy cập hoặc thử lại sau.' WHERE id=$1 AND status='running'",[job.id]);
   if(error instanceof HttpException)throw error;
   fail(502,'Dịch vụ AI chưa phản hồi. Vui lòng kiểm tra lịch sử trước khi thử lại.','AI_UNAVAILABLE');
  }
 }
 @Get('courses/:id/chat-sessions') async sessions(@Req() req:any,@Param('id') cid:string,@Query() query:unknown){
  const page=parse(z.object({limit:z.coerce.number().int().min(1).max(50).default(20),before:z.uuid().optional()}),query);
  await accessCourse(req.user,cid);
  return listChatSessions(db,req.user.id,cid,page.limit,page.before);
 }
 @Get('ai/chat-sessions/:id/messages') async history(@Req() req:any,@Param('id') sid:string,@Query() query:unknown){
  const page=parse(z.object({limit:z.coerce.number().int().min(1).max(100).default(40),before:z.uuid().optional(),course_id:z.uuid().optional()}),query);
  const session=await one(db,'SELECT id,course_id FROM chat_sessions WHERE id=$1 AND user_id=$2',[id(sid),req.user.id]);
  if(!session||page.course_id&&page.course_id!==session.course_id)fail(404,'Không tìm thấy phiên chat trong khóa học này');
  await accessCourse(req.user,session.course_id);
  const history=await readChatMessages(db,session.id,page.limit,page.before);
  const active=Boolean(await one(db,`SELECT id FROM ai_jobs WHERE user_id=$1 AND payload->>'session_id'=$2 AND ${runningChat} LIMIT 1`,[req.user.id,session.id]));
  return {session_id:session.id,course_id:session.course_id,...history,active};
 }
}
