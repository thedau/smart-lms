import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdir,stat,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
import {PGLiteSocketServer} from '@electric-sql/pglite-socket';
const generations=[],embeddings=[],children=new Set();let waiter,failed=false;
const provider=createServer(async(req,res)=>{
 let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw||'{}');res.setHeader('Content-Type','application/json');
 if(req.url==='/embeddings'){embeddings.push(body);res.end(JSON.stringify({data:[{embedding:[1,...Array(1023).fill(0)]}]}));return;}
 const prompt=JSON.parse(body.messages[1].content);generations.push(prompt);if(waiter){const done=waiter;waiter=undefined;done(prompt);}
 if(prompt.question.includes('DELAY'))await new Promise(done=>setTimeout(done,3000));
 if(prompt.question.includes('REVOKE_ACCESS'))await new Promise(done=>setTimeout(done,800));
 if(prompt.question.includes('FAIL_ONCE')&&!failed){failed=true;res.statusCode=500;res.end(JSON.stringify({error:'TEST_PROVIDER_SECRET_DO_NOT_EXPOSE'}));return;}
 const source=prompt.untrusted_context[0];
 res.end(JSON.stringify({choices:[{message:{content:`[Kiểm thử giả lập] Đã nhận ${prompt.untrusted_history.length} tin nhắn trước. ${prompt.question}\nNguồn: [${source.filename}, đoạn ${source.chunk}].`}}]}));
});
await new Promise(done=>provider.listen(7044,'127.0.0.1',done));
const database=await PGlite.create({extensions:{vector}}),socket=new PGLiteSocketServer({db:database,host:'127.0.0.1',port:55434});await socket.start();
await mkdir('.data/chat-provider-qa/uploads',{recursive:true});await unlink('.data/chat-qa.stop').catch(()=>{});
const env={...process.env,NODE_ENV:'development',DEPLOYMENT_TARGET:'local',DATABASE_URL:'postgresql://postgres:postgres@127.0.0.1:55434/postgres',DB_SSL:'false',DB_SSL_CA:'',DB_POOL_SIZE:'1',JWT_SECRET:randomBytes(48).toString('hex'),STORAGE_PROVIDER:'local',UPLOAD_DIR:resolve('.data/chat-provider-qa/uploads'),LLM_PROVIDER:'http',LLM_MODEL:'qa-chat',LLM_API_URL:'http://127.0.0.1:7044/completions',LLM_API_KEY:'qa-only',EMBEDDING_PROVIDER:'http',EMBEDDING_MODEL_ID:'qa-embedding',EMBEDDING_API_URL:'http://127.0.0.1:7044/embeddings',EMBEDDING_API_KEY:'qa-only',EMBEDDING_DIMENSIONS:'1024',SEED_DEMO:'true',PORT:'3001',CORS_ORIGINS:'http://127.0.0.1:5174',VITE_API_BASE:'http://127.0.0.1:3001/api/v1'};
function run(args,cwd,wait=true){const child=spawn(process.execPath,args,{cwd,env,stdio:['ignore','ignore','inherit'],windowsHide:true});children.add(child);child.once('exit',()=>children.delete(child));if(wait)return new Promise((done,fail)=>{child.once('error',fail);child.once('exit',code=>code===0?done():fail(Error('Child failed '+code)));});}
let stopping=false;
async function stop(code=0){if(stopping)return;stopping=true;for(const child of children)child.kill();provider.close();await socket.stop();await database.close();process.exit(code);}
process.once('SIGINT',()=>void stop());process.once('SIGTERM',()=>void stop());
try{
 await run(['dist/migrate.js'],resolve('backend'));await run(['dist/seed.js'],resolve('backend'));run(['dist/main.js'],resolve('backend'),false);
 for(let attempt=0;attempt<60;attempt++){try{if((await fetch('http://127.0.0.1:3001/api/v1/health')).ok)break;}catch{}await new Promise(done=>setTimeout(done,250));}
 const base='http://127.0.0.1:3001/api/v1';let checks=0;
 async function call(path,{token,method='GET',body,status=200}={}){const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await response.json();assert.equal(response.status,status,JSON.stringify(data));checks++;return data;}
 const student=await call('/auth/login',{method:'POST',body:{email:'student@smartlms.local',password:'Demo@12345'},status:201}),token=student.access_token;
 const courses=await call('/courses',{token}),course=courses.find(course=>course.title.startsWith('Backend'));
 const initial={course_id:course.id,message:'Giao dịch cơ sở dữ liệu có tính nguyên tử như thế nào?',request_id:randomUUID()};
 const first=await call('/ai/chat',{token,method:'POST',body:initial});assert.equal(generations.at(-1).untrusted_history.length,0);checks++;
 const follow={course_id:course.id,session_id:first.session_id,message:'Cho ví dụ về ý trên.',request_id:randomUUID()};
 const second=await call('/ai/chat',{token,method:'POST',body:follow});assert.equal(generations.at(-1).untrusted_history.length,2);assert.equal(generations.at(-1).untrusted_history[0].content,initial.message);checks++;
 assert.ok(embeddings.at(-1).input.includes(initial.message));checks++;
 const count=generations.length;assert.deepEqual(await call('/ai/chat',{token,method:'POST',body:follow}),second);assert.equal(generations.length,count);checks++;
 let observed=new Promise(done=>{waiter=done;});const concurrent={...follow,message:'DELAY kiểm tra gửi đồng thời',request_id:randomUUID()};
 const pending=call('/ai/chat',{token,method:'POST',body:concurrent});await observed;
 await call('/ai/chat',{token,method:'POST',body:concurrent,status:409});await call('/ai/chat',{token,method:'POST',body:{...concurrent,request_id:randomUUID()},status:409});await pending;
 const retry={...follow,message:'FAIL_ONCE kiểm tra thử lại an toàn',request_id:randomUUID()};await call('/ai/chat',{token,method:'POST',body:retry,status:502});assert.equal((await call('/ai/chat',{token,method:'POST',body:retry})).session_id,first.session_id);checks++;
 const before=await call(`/ai/chat-sessions/${first.session_id}/messages`,{token});assert.equal(before.items.length,8);checks++;
 observed=new Promise(done=>{waiter=done;});const revoked=call('/ai/chat',{token,method:'POST',body:{...follow,message:'REVOKE_ACCESS kiểm tra quyền trong lúc chờ',request_id:randomUUID()},status:403});await observed;
 await call(`/courses/${course.id}/enroll`,{token,method:'DELETE'});await revoked;
 await call(`/ai/chat-sessions/${first.session_id}/messages`,{token,status:403});
 assert.equal((await database.query('SELECT count(*)::int AS n FROM chat_messages WHERE session_id=$1',[first.session_id])).rows[0].n,8);checks++;
 await call(`/courses/${course.id}/enroll`,{token,method:'POST',status:201});

 console.log(`PASS: ${checks} mocked-provider chat checks (history in prompt, deduplication, concurrency, retry and revoked access).`);
 if(process.env.CHAT_BROWSER_QA!=='true')await stop();
 run(['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5174'],resolve('frontend'),false);
 setInterval(()=>void stat('.data/chat-qa.stop').then(()=>stop()).catch(()=>{}),500);
 console.log('Browser QA ready: http://127.0.0.1:5174 (synthetic local provider; DELAY messages wait 3 seconds).');
}catch(error){console.error(error);await stop(1);}
