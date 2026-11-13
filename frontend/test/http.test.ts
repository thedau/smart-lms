import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHttpClient, RequestTimeoutError, requestTimeout } from '../src/http.ts';

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: {'Content-Type':'application/json'} });
function deferred<T>() { let resolve!: (value:T)=>void; const promise=new Promise<T>(done=>{resolve=done;}); return {promise,resolve}; }
function harness(handler: (url:string, init:RequestInit)=>Promise<Response>, timeoutMs=500) {
  let tokens={access:'old-access',refresh:'old-refresh'},version=0,expired=0;
  const client=createHttpClient({base:'https://test.invalid/api/v1',timeoutMs,fetch:((url,init)=>handler(String(url),init||{})) as typeof fetch,
    getTokens:()=>tokens,setTokens:(access,refresh)=>{tokens={access,refresh};},sessionId:()=>version,
    expire:()=>{expired++;version++;tokens={access:'',refresh:''};}});
  return {client,tokens:()=>tokens,expired:()=>expired,login:(access:string,refresh:string)=>{version++;tokens={access,refresh};}};
}

test('a hung login is bounded, aborted, and never automatically resubmitted',async()=>{
  let calls=0,signal:AbortSignal|undefined;
  const h=harness(async(_,init)=>{calls++;signal=init.signal!;return new Promise(()=>{});},15);
  await assert.rejects(h.client.json('/auth/login',{method:'POST',body:'{}'}),RequestTimeoutError);
  assert.equal(calls,1);assert.equal(signal?.aborted,true);assert.equal(h.expired(),0);
});

test('deadline includes an unfinished JSON body after headers have arrived',async()=>{
  const h=harness(async()=>new Response(new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('{'));}})),15);
  await assert.rejects(h.client.json('/courses'),/Tải dữ liệu quá lâu/);
});

test('mutation timeout warns about an unknown result instead of claiming failure',async()=>{
  const h=harness(async()=>new Promise(()=>{}),15);
  await assert.rejects(h.client.json('/courses/one/lessons',{method:'POST',body:'{}'}),/kiểm tra dữ liệu.*tránh tạo trùng/);
});

test('network failures preserve tokens and never replay writes',async()=>{
  let calls=0;
  const h=harness(async()=>{calls++;throw new TypeError('network down');});
  await assert.rejects(h.client.json('/questions',{method:'POST',body:'{}'}),/Không kết nối/);
  assert.equal(calls,1);assert.equal(h.expired(),0);assert.equal(h.tokens().refresh,'old-refresh');
});

test('caller cancellation keeps its AbortError and does not expire the session',async()=>{
  const h=harness(async(_,init)=>new Promise((_,reject)=>{
    if(init.signal?.aborted)reject(init.signal.reason);
    else init.signal?.addEventListener('abort',()=>reject(init.signal?.reason),{once:true});
  }));
  const controller=new AbortController();const request=h.client.blob('/documents/one/preview',controller.signal);controller.abort();
  await assert.rejects(request,{name:'AbortError'});assert.equal(h.expired(),0);
});

test('concurrent unauthorized requests rotate once and both use the new token',async()=>{
  const gate=deferred<Response>(),started=deferred<void>();let refreshes=0;
  const h=harness(async(url,init)=>{
    if(url.endsWith('/auth/refresh')){refreshes++;started.resolve();return gate.promise;}
    return new Headers(init.headers).get('Authorization')==='Bearer new-access'?json({ok:true}):json({},401);
  });
  const requests=[h.client.json('/courses'),h.client.json('/dashboard')];await started.promise;
  gate.resolve(json({access_token:'new-access',refresh_token:'new-refresh'}));
  assert.deepEqual(await Promise.all(requests),[{ok:true},{ok:true}]);assert.equal(refreshes,1);assert.equal(h.expired(),0);
});

test('late old-token 401 does not cause a second refresh after token rotation',async()=>{
  const late=deferred<Response>();let refreshes=0;
  const h=harness(async(url,init)=>{
    if(url.endsWith('/auth/refresh')){refreshes++;return json({access_token:'new-access',refresh_token:'new-refresh'});}
    if(new Headers(init.headers).get('Authorization')==='Bearer new-access')return json({ok:true});
    if(url.endsWith('/late'))return late.promise;
    return json({},401);
  });
  const waiting=h.client.json('/late');await h.client.json('/first');late.resolve(json({},401));
  assert.deepEqual(await waiting,{ok:true});assert.equal(refreshes,1);
});

test('temporary refresh failures keep the session and permit a later explicit retry',async()=>{
  let unavailable=true;
  const h=harness(async(url,init)=>{
    if(url.endsWith('/auth/refresh'))return unavailable?json({message:'Máy chủ bận'},503):json({access_token:'new-access',refresh_token:'new-refresh'});
    return new Headers(init.headers).get('Authorization')==='Bearer new-access'?json({ok:true}):json({},401);
  });
  await assert.rejects(h.client.json('/courses'),/Máy chủ bận/);assert.equal(h.expired(),0);assert.equal(h.tokens().refresh,'old-refresh');
  unavailable=false;assert.deepEqual(await h.client.json('/courses'),{ok:true});
});

test('a rejected refresh expires the session while login errors do not',async()=>{
  const h=harness(async()=>json({message:'Invalid credentials'},401));
  await assert.rejects(h.client.json('/auth/login',{method:'POST'}),/Invalid credentials/);assert.equal(h.expired(),0);
  await assert.rejects(h.client.json('/courses'),/hết hạn/);assert.equal(h.expired(),1);
});

test('late refresh cannot restore credentials after logout',async()=>{
  const gate=deferred<Response>(),started=deferred<void>();
  const h=harness(async url=>{if(url.endsWith('/auth/refresh')){started.resolve();return gate.promise;}return json({},401);});
  const request=h.client.json('/courses');await started.promise;h.login('','');
  gate.resolve(json({access_token:'new-access',refresh_token:'new-refresh'}));
  await assert.rejects(request,/đã thay đổi/);assert.deepEqual(h.tokens(),{access:'',refresh:''});
});

test('a pending request is not replayed under a different signed-in account',async()=>{
  const gate=deferred<Response>();let calls=0;
  const h=harness(async()=>{calls++;return gate.promise;});
  const request=h.client.json('/courses',{method:'POST',body:'{"title":"private"}'});
  h.login('other-access','other-refresh');gate.resolve(json({},401));
  await assert.rejects(request,/đã thay đổi/);assert.equal(calls,1);assert.equal(h.tokens().access,'other-access');
});

test('timeouts differ for ordinary requests, refresh, PDF, upload and chat',()=>{
  assert.equal(requestTimeout('/auth/login'),30000);assert.equal(requestTimeout('/auth/refresh'),15000);
  assert.equal(requestTimeout('/ai/chat'),120000);assert.equal(requestTimeout('/documents/a/preview'),90000);
  assert.equal(requestTimeout('/courses/a/documents',new FormData()),90000);
});

test('bad JSON and HTTP errors have readable messages, and 204 stays empty',async()=>{
  const h=harness(async url=>url.endsWith('/empty')?new Response(null,{status:204}):url.endsWith('/bad')?new Response('<html>bad gateway</html>'):json({message:['Tên quá ngắn','Thiếu chủ đề']},400));
  assert.equal(await h.client.json('/empty'),undefined);
  await assert.rejects(h.client.json('/bad'),/Phản hồi máy chủ không hợp lệ/);
  await assert.rejects(h.client.json('/invalid'),/Tên quá ngắn · Thiếu chủ đề/);
});

test('public authentication requests omit stale access headers while protected session requests keep them',async()=>{const seen:(string|null)[]=[];const h=harness(async(_url,init)=>{seen.push(new Headers(init.headers).get('Authorization'));return json({ok:true});});for(const path of ['/auth/login','/auth/register','/auth/refresh','/auth/forgot-password','/auth/reset-password','/auth/recovery-status'])await h.client.json(path,{headers:{Authorization:'Bearer stale'}});await h.client.json('/auth/sessions');assert.deepEqual(seen,[null,null,null,null,null,null,'Bearer old-access']);});
