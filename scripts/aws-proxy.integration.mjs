import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
if(process.platform!=='linux')throw Error('Run the real nginx integration on Linux; CI supplies this check');
const root=await mkdtemp(join(tmpdir(),'lms-proxy-')),secret='test-origin-'.replaceAll('-','')+'a'.repeat(54);let processNginx,checks=0;
const backend=http.createServer(async(req,res)=>{let size=0;for await(const chunk of req)size+=chunk.length;res.setHeader('content-type','application/json');res.end(JSON.stringify({client:req.headers['x-forwarded-for'],protocol:req.headers['x-forwarded-proto'],authorization:req.headers.authorization,uri:req.url,size}));});
const listen=server=>new Promise((done,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',()=>done(server.address().port));});
const freePort=async()=>{const s=http.createServer(),port=await listen(s);await new Promise(r=>s.close(r));return port;};
try{
 const backendPort=await listen(backend),trustedPort=await freePort(),untrustedPort=await freePort(),original=await readFile('deploy/nginx.aws.conf.template','utf8');
 const render=(port,trusted)=>original.replaceAll('${ORIGIN_SECRET}',secret).replace('listen 80;',`listen 127.0.0.1:${port};`).replace('set_real_ip_from 10.42.0.0/16;',`set_real_ip_from ${trusted};`).replace('  include /etc/nginx/conf.d/smart-lms-realip.inc;','').replace('http://127.0.0.1:3000',`http://127.0.0.1:${backendPort}`);
 const config=`daemon off;\npid ${root}/nginx.pid;\nerror_log ${root}/error.log;\nevents { worker_connections 64; }\nhttp { access_log off; client_body_temp_path ${root}/body; proxy_temp_path ${root}/proxy; ${render(trustedPort,'127.0.0.1/32')} ${render(untrustedPort,'198.18.0.0/15')} }\n`;
 await writeFile(join(root,'nginx.conf'),config);processNginx=spawn('nginx',['-p',root+'/', '-c',join(root,'nginx.conf')],{stdio:'ignore'});await new Promise((done,fail)=>{processNginx.once('spawn',done);processNginx.once('error',fail);});
 let running=false;for(let n=0;n<60;n++){try{await fetch(`http://127.0.0.1:${trustedPort}/api/v1/health`);running=true;break;}catch{}await new Promise(r=>setTimeout(r,100));}assert.ok(running,await readFile(join(root,'error.log'),'utf8').catch(()=>''));checks++;
 const get=(port,headers={})=>fetch(`http://127.0.0.1:${port}/api/v1/health`,{headers});
 for(const headers of [{},{'X-Lms-Origin':'wrong'}]){assert.equal((await get(trustedPort,headers)).status,403);checks++;}
 const response=await get(trustedPort,{'X-Lms-Origin':secret,'X-Forwarded-For':'198.51.100.99, 192.0.2.14, 203.0.113.8',Authorization:'Bearer test-fixture'}),body=await response.json();assert.equal(response.status,200);assert.equal(body.client,'203.0.113.8');assert.equal(body.protocol,'https');assert.equal(body.authorization,'Bearer test-fixture');assert.equal(body.uri,'/api/v1/health');checks+=5;
 const ipv6=await (await get(trustedPort,{'X-Lms-Origin':secret,'X-Forwarded-For':'198.51.100.99, 2001:db8::7'})).json();assert.equal(ipv6.client,'2001:db8::7');checks++;
 const untrusted=await (await get(untrustedPort,{'X-Lms-Origin':secret,'X-Forwarded-For':'203.0.113.9'})).json();assert.equal(untrusted.client,'127.0.0.1');checks++;
 const data='x'.repeat(256*1024),posted=await (await fetch(`http://127.0.0.1:${trustedPort}/api/v1/upload`,{method:'POST',headers:{'X-Lms-Origin':secret},body:data})).json();assert.equal(posted.size,Buffer.byteLength(data));checks++;
 const maxFile='x'.repeat(10*1024*1024+1024),multipart=await (await fetch(`http://127.0.0.1:${trustedPort}/api/v1/upload`,{method:'POST',headers:{'X-Lms-Origin':secret},body:maxFile})).json();assert.equal(multipart.size,Buffer.byteLength(maxFile));checks++;
 const tooLarge=await new Promise((done,fail)=>{const request=http.request({hostname:'127.0.0.1',port:trustedPort,path:'/api/v1/upload',method:'POST',headers:{'X-Lms-Origin':secret,'content-length':12*1024*1024,expect:'100-continue'}},res=>{res.resume();done(res.statusCode);});request.on('error',fail);request.setTimeout(5000,()=>request.destroy(Error('Oversized request was not rejected promptly')));request.on('continue',()=>request.end());request.flushHeaders();});assert.equal(tooLarge,413);checks++;
 assert.equal((await fetch(`http://127.0.0.1:${trustedPort}/`,{headers:{'X-Lms-Origin':secret}})).status,404);checks++;
 console.log(`PASS: ${checks} real nginx checks: origin secret, trusted last viewer IP, spoof prevention, IPv6, Authorization, request bodies and size limits`);
}finally{
 if(processNginx?.pid&&processNginx.exitCode===null&&processNginx.signalCode===null){const stopped=new Promise(r=>processNginx.once('exit',r));processNginx.kill('SIGTERM');await stopped;}
 await new Promise(r=>backend.close(r));if(root.startsWith(resolve(tmpdir(),'lms-proxy-')))await rm(root,{recursive:true,force:true});
}
