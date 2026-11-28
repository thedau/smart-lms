import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
export async function inspectWebsite(origin,{request=fetch,revision}={}){
 const base=new URL(origin);if(base.protocol!=='https:'||base.username||base.password||base.search||base.hash||base.pathname!=='/'||base.port)throw Error('Use the exact HTTPS website origin');
 const results=[],check=(name,passed)=>results.push({name,passed});
 const get=async path=>request(new URL(path,base),{redirect:'error',signal:AbortSignal.timeout(20000),headers:{'User-Agent':'Smart-LMS-read-only-smoke'}});
 const health=await get('/api/v1/health');let status;try{status=await health.json();}catch{}
 check('API and database are healthy',health.status===200&&status?.status==='ok'&&status?.database==='connected');
 if(revision){if(!/^[a-f0-9]{7,64}$/i.test(revision))throw Error('Expected a Git commit SHA');check('API runs the expected release',status?.build_revision===revision.toLowerCase().slice(0,12));}
 const privateRoute=await get('/api/v1/me');let denied;try{denied=await privateRoute.json();}catch{}
 check('Unauthenticated API remains 401 JSON, not a frontend rewrite',privateRoute.status===401&&denied?.error?.code==='UNAUTHORIZED');
 check('Private API responses are not cached',/no-store/i.test(privateRoute.headers.get('cache-control')||''));
 const page=await get('/');const html=await page.text();check('Frontend HTML is served',page.status===200&&/text\/html/i.test(page.headers.get('content-type')||'')&&/id=["']root["']/.test(html));
 if(revision)check('Frontend runs the expected release',html.match(/<meta name="lms-build" content="([a-f0-9]+)">/)?.[1]===revision.toLowerCase());
 check('Frontend has HTTPS and content-type protection',/max-age=/i.test(page.headers.get('strict-transport-security')||'')&&page.headers.get('x-content-type-options')==='nosniff');
 const script=html.match(/<script\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1],asset=script?new URL(script,base):null;
 check('Frontend refers to its own compiled asset',Boolean(asset&&asset.origin===base.origin&&asset.pathname.startsWith('/assets/')));
 if(asset&&asset.origin===base.origin&&asset.pathname.startsWith('/assets/')){const response=await get(asset.pathname);check('Compiled frontend asset is available',response.status===200&&/javascript/i.test(response.headers.get('content-type')||''));await response.body?.cancel();}
 return {origin:base.origin,ready:results.every(r=>r.passed),checks:results};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const origin=process.argv[2],index=process.argv.indexOf('--expect-revision');inspectWebsite(origin,{revision:index>=0?process.argv[index+1]:undefined}).then(result=>{console.log(JSON.stringify(result,null,2));if(!result.ready)process.exitCode=1;}).catch(()=>{console.error('Website smoke check failed. Check the HTTPS URL, distribution status and origin service logs.');process.exitCode=1;});
}
