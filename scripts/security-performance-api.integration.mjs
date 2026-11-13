import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
export async function testSecurityPerformance({request,base,course,doc}){
 // Preserve the normal 20/minute IP auth limit. Use a new window for this attack scenario.
 await new Promise(resolve=>setTimeout(resolve,61000));let checks=0;
 const password='Security@12345',address=`limit-${randomUUID()}@example.test`,readerEmail=`reader-${randomUUID()}@example.test`;
 await request('/auth/register',{method:'POST',expected:201,body:{email:address,password,full_name:'Login limit test'}});
 const attempts=await Promise.all(Array.from({length:10},()=>fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:address,password:'Incorrect@12345'})})));
 for(const r of attempts){assert.equal(r.status,401);checks++;await r.arrayBuffer();}
 // A fresh network address cannot bypass the account bucket; proxy headers are untrusted.
 const blocked=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Forwarded-For':'192.0.2.5'},body:JSON.stringify({email:address.toUpperCase(),password})});assert.equal(blocked.status,429);assert.equal((await blocked.json()).error.code,'RATE_LIMITED');checks+=2;
 const reader=await request('/auth/register',{method:'POST',expected:201,body:{email:readerEmail,password,full_name:'Document revocation test'}});await request(`/courses/${course.id}/enroll`,{method:'POST',token:reader.access_token,expected:201});
 const download=async token=>request(`/documents/${doc.id}/download`,{token}),content=async(link,status)=>{const r=await fetch(new URL(link.url,new URL(base).origin));assert.equal(r.status,status);assert.equal(r.headers.get('cache-control'),status===200?'private, no-store':'no-store');await r.arrayBuffer();checks+=2;};
 let link=await download(reader.access_token);await content(link,200);await request('/auth/logout-all',{token:reader.access_token,method:'POST',expected:201,body:{}});await content(link,401);
 const current=await request('/auth/login',{method:'POST',expected:201,body:{email:readerEmail,password}});link=await download(current.access_token);await content(link,200);
 await request('/auth/change-password',{token:current.access_token,method:'POST',expected:201,body:{current_password:password,new_password:'UpdatedSecurity@12345',confirm_password:'UpdatedSecurity@12345'}});await content(link,401);
 const fresh=await request('/auth/login',{method:'POST',expected:201,body:{email:readerEmail,password:'UpdatedSecurity@12345'}});await content(await download(fresh.access_token),200);
 for(const body of ['{"password":"never-log-this-password",',JSON.stringify({value:'x'.repeat(270000)})]){const r=await fetch(base+'/me',{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:`Bearer ${fresh.access_token}`},body});assert.equal(r.status,body.length>260000?413:400);const value=await r.json();assert.ok(!JSON.stringify(value).includes('never-log-this-password'));assert.ok(r.headers.get('x-request-id'));assert.equal(r.headers.get('cache-control'),'no-store');checks+=4;}
 return checks;
}
