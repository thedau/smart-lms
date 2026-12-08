import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectAws,privateIngress,awsReader} from './aws-readiness.mjs';
import {inspectWebsite} from './aws-smoke.mjs';
import {stampFrontend} from './stamp-frontend.mjs';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {trustedCloudFrontRanges,refreshProxyTrust} from '../deploy/refresh-proxy-trust.mjs';
const managed={GroupId:'sg-managed',VpcId:'vpc-lms',GroupName:'CloudFront-VPCOrigins-Service-SG'},app={GroupId:'sg-app',VpcId:'vpc-lms',IpPermissions:[{IpProtocol:'tcp',FromPort:80,ToPort:80,UserIdGroupPairs:[{GroupId:managed.GroupId}]}]};
const outputs={Url:'https://dtest.cloudfront.net',ConfiguredWebsiteOrigin:'https://dtest.cloudfront.net',VpcId:'vpc-lms',InstanceId:'i-lms',AppSecurityGroupId:app.GroupId,OriginSecurityGroupBound:managed.GroupId,DatabaseEndpoint:'lms.ap-southeast-2.rds.amazonaws.com',WebBucket:'web-bucket',DocsBucket:'docs-bucket'};
const state={accountPlanType:'FREE',accountPlanStatus:'ACTIVE',accountPlanExpirationDate:'2027-04-26'};
function reader({plan=state,group=app,ssm=true,publicDb=false,retention=plan.accountPlanType==='FREE'?1:7,backup=retention,versioned=true,publicS3=false,created=false,corsOrigin='https://dtest.cloudfront.net',corsRange=true}={}){
 const calls=[];
 const read=async args=>{calls.push(args);switch(args.slice(0,2).join(' ')){
  case 'freetier get-account-plan-state':return plan;
  case 'ec2 describe-managed-prefix-lists':return {PrefixLists:[{PrefixListId:'pl-cloudfront'}]};
  case 'ec2 describe-instance-types':return {InstanceTypes:[{InstanceType:'t3.small'}]};
  case 'rds describe-orderable-db-instance-options':return {OrderableDBInstanceOptions:[{}]};
  case 'cloudformation validate-template':return {};
  case 'cloudformation describe-stacks':return {Stacks:[{StackStatus:created?'CREATE_COMPLETE':'REVIEW_IN_PROGRESS',Parameters:[{ParameterKey:'RdsBackupRetentionDays',ParameterValue:String(retention)}],Outputs:Object.entries(outputs).map(([OutputKey,OutputValue])=>({OutputKey,OutputValue}))}]};
  case 'ec2 describe-security-groups':return {SecurityGroups:[group,managed]};
  case 'ssm describe-instance-information':return {InstanceInformationList:[{InstanceId:'i-lms',PingStatus:ssm?'Online':'ConnectionLost'}]};
  case 'rds describe-db-instances':return [{Status:'available',Encrypted:true,Public:publicDb,Backups:backup,Protected:true}];
  case 's3api get-bucket-cors':return {CORSRules:[{AllowedOrigins:[corsOrigin],AllowedMethods:['GET','HEAD'],ExposeHeaders:corsRange?['Content-Range','Content-Length']:[]}]};
  case 's3api get-bucket-versioning':return {Status:versioned?'Enabled':'Suspended'};
  case 's3api get-bucket-encryption':return {ServerSideEncryptionConfiguration:{Rules:[{ApplyServerSideEncryptionByDefault:{SSEAlgorithm:'AES256'}}]}};
  case 's3api get-public-access-block':return {PublicAccessBlockConfiguration:{BlockPublicAcls:true,IgnorePublicAcls:true,BlockPublicPolicy:true,RestrictPublicBuckets:!publicS3}};
  default:throw Error('Unexpected command '+args.join(' '));
 }};return {read,calls};
}
test('bootstrap is read-only, keeps the website disabled and requires a real budget contact',async()=>{
 const mock=reader(),r=await inspectAws({read:mock.read,budgetEmail:'owner@example.test'});assert.equal(r.ready,true);assert.equal(r.plan.type,'FREE');assert.equal(r.parameters.find(p=>p.ParameterKey==='EnableWebsite').ParameterValue,'false');assert.ok(mock.calls.every(c=>/^(get-|describe-|validate-)/.test(c[1])));assert.equal((await inspectAws({read:reader().read})).ready,false);
});
test('expired sessions are reported without opening a sign-in, creating resources or exposing CLI errors',async()=>{
 let calls=0;const r=await inspectAws({read:async()=>{calls++;throw Error('AWS_LOGIN_REQUIRED');}});assert.equal(r.ready,false);assert.deepEqual(r.blockers,['AWS_LOGIN_REQUIRED']);assert.equal(calls,1);assert.throws(()=>awsReader('profile;danger'));
});
test('inactive plans stop the preflight before resource checks',async()=>{const mock=reader({plan:{...state,accountPlanStatus:'EXPIRED'}}),r=await inspectAws({read:mock.read});assert.equal(r.ready,false);assert.equal(mock.calls.length,1);});
test('bootstrap chooses the smallest positive recovery window for Free and seven days for Paid',async()=>{
 for(const [type,days] of [['FREE','1'],['PAID','7']]){
  const r=await inspectAws({read:reader({plan:{...state,accountPlanType:type}}).read,budgetEmail:'owner@example.test'});
  assert.equal(r.ready,true);assert.equal(r.parameters.find(p=>p.ParameterKey==='RdsBackupRetentionDays').ParameterValue,days);
 }
});
test('release blocks disabled or mismatched backups and an unsupported Free recovery request',async()=>{
 assert.equal((await inspectAws({read:reader({created:true,retention:1,backup:1}).read,mode:'release'})).ready,true);
 for(const change of [{retention:1,backup:0},{retention:1,backup:7},{retention:7,backup:7}])assert.equal((await inspectAws({read:reader({created:true,...change}).read,mode:'release'})).ready,false);
 const paid={...state,accountPlanType:'PAID'};
 assert.equal((await inspectAws({read:reader({plan:paid,created:true,retention:7,backup:7}).read,mode:'release'})).ready,true);
 assert.equal((await inspectAws({read:reader({plan:paid,created:true,retention:7,backup:1}).read,mode:'release'})).ready,false);
});
test('private ingress cannot be satisfied by a broad CIDR, the prefix list, a wrong VPC or an extra port',()=>{
 assert.equal(privateIngress([app,managed],app.GroupId,managed.GroupId,'vpc-lms'),true);
 for(const extra of [{IpRanges:[{CidrIp:'0.0.0.0/0'}]},{Ipv6Ranges:[{CidrIpv6:'::/0'}]},{PrefixListIds:[{PrefixListId:'pl-cloudfront'}]},{FromPort:22},{UserIdGroupPairs:[{GroupId:'sg-other'}]}])assert.equal(privateIngress([{...app,IpPermissions:[{...app.IpPermissions[0],...extra}]},managed],app.GroupId,managed.GroupId,'vpc-lms'),false);
 assert.equal(privateIngress([app,{...managed,VpcId:'vpc-other'}],app.GroupId,managed.GroupId,'vpc-lms'),false);assert.equal(privateIngress([{...app,IpPermissions:[...app.IpPermissions,{IpProtocol:'-1'}]},managed],app.GroupId,managed.GroupId,'vpc-lms'),false);
});
test('release preflight accepts a private, backed-up environment and blocks degraded dependencies',async()=>{
 assert.equal((await inspectAws({read:reader({created:true}).read,mode:'release'})).ready,true);
 for(const change of [{ssm:false},{publicDb:true},{backup:0},{versioned:false},{publicS3:true},{corsOrigin:'*'},{corsRange:false},{group:{...app,IpPermissions:[]}}])assert.equal((await inspectAws({read:reader({created:true,...change}).read,mode:'release'})).ready,false);
 assert.equal((await inspectAws({read:reader({created:true}).read,mode:'bootstrap',budgetEmail:'owner@example.test'})).ready,false);
});
test('unexpected or unauthorized operations produce a blocker, not a ready report',async()=>{const r=await inspectAws({read:async()=>{const e=Error('AWS_ACCESS_DENIED');e.operation='freetier get-account-plan-state';throw e;}});assert.equal(r.ready,false);assert.ok(r.notes.some(n=>n.includes('Billing')));});
function website({rewrite=false,revision='a'.repeat(12),missingAsset=false}={}){
 const paths=[];const request=async url=>{paths.push(url.pathname);switch(url.pathname){
  case '/api/v1/health':return Response.json({status:'ok',database:'connected',build_revision:revision});
  case '/api/v1/me':return rewrite?new Response('<html>SPA</html>',{headers:{'content-type':'text/html'}}):Response.json({error:{code:'UNAUTHORIZED'}},{status:401,headers:{'cache-control':'no-store'}});
  case '/':return new Response(`<meta name="lms-build" content="${'a'.repeat(40)}"><div id="root"></div><script type="module" src="/assets/index-123.js"></script>`,{headers:{'content-type':'text/html','strict-transport-security':'max-age=31536000','x-content-type-options':'nosniff'}});
  case '/assets/index-123.js':return new Response('console.log("compiled");',{status:missingAsset?404:200,headers:{'content-type':'text/javascript'}});
  default:throw Error('Unexpected website request');
 }};return {request,paths};
}
test('public smoke test reads only public health, protected denial, HTML and its own compiled asset',async()=>{const mock=website(),r=await inspectWebsite('https://dtest.cloudfront.net',{request:mock.request,revision:'a'.repeat(40)});assert.equal(r.ready,true);assert.deepEqual(mock.paths,['/api/v1/health','/api/v1/me','/','/assets/index-123.js']);});
test('smoke blocks SPA API rewrites, wrong builds and missing assets',async()=>{for(const change of [{rewrite:true},{revision:'b'.repeat(12)},{missingAsset:true}])assert.equal((await inspectWebsite('https://dtest.cloudfront.net',{request:website(change).request,revision:'a'.repeat(40)})).ready,false);await assert.rejects(inspectWebsite('http://dtest.cloudfront.net'));});
test('release stamps replace an old build exactly once and reject untrusted metadata',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'lms-stamp-'));try{await writeFile(join(dir,'index.html'),'<html><head></head><body></body></html>');await stampFrontend(dir,'a'.repeat(40));await stampFrontend(dir,'b'.repeat(40));const html=await readFile(join(dir,'index.html'),'utf8');assert.equal((html.match(/name="lms-build"/g)||[]).length,1);assert.ok(html.includes('b'.repeat(40)));await assert.rejects(stampFrontend(dir,'<script>'));}finally{await rm(dir,{recursive:true,force:true});}
});

test('log agent configuration binds Sydney, the project log group and only the intended metrics/files',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'lms-agent-')),target=join(dir,'agent.json'),exec=promisify(execFile);try{
  const env={...process.env,AWS_REGION:'ap-southeast-2',BACKEND_LOG_GROUP:'/smart-lms/backend'};
  await exec(process.execPath,['deploy/render-log-agent.mjs',target],{env});const raw=await readFile(target,'utf8'),config=JSON.parse(raw);assert.equal(config.agent.region,'ap-southeast-2');assert.equal(config.metrics.namespace,'SmartLMS');assert.deepEqual(config.metrics.aggregation_dimensions,[['InstanceId']]);assert.equal(config.logs.logs_collected.files.collect_list.length,3);assert.ok(config.logs.logs_collected.files.collect_list.every(f=>f.log_group_name==='/smart-lms/backend'));
  await assert.rejects(exec(process.execPath,['deploy/render-log-agent.mjs',target],{env:{...env,AWS_REGION:'us-east-1'}}));assert.equal(await readFile(target,'utf8'),raw);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('proxy trust uses only validated CloudFront origin-facing ranges and keeps the previous list on failure',async()=>{
 const data={prefixes:[{service:'CLOUDFRONT_ORIGIN_FACING',ip_prefix:'192.0.2.0/24'},{service:'EC2',ip_prefix:'198.51.100.0/24'}]},text=trustedCloudFrontRanges(data);assert.ok(text.includes('192.0.2.0/24'));assert.ok(!text.includes('198.51.100.0/24'));assert.throws(()=>trustedCloudFrontRanges({prefixes:[]}));assert.throws(()=>trustedCloudFrontRanges({prefixes:[{service:'CLOUDFRONT_ORIGIN_FACING',ip_prefix:'0.0.0.0/0'}]}));
 const dir=await mkdtemp(join(tmpdir(),'lms-trust-')),path=join(dir,'trusted.inc');try{await writeFile(path,'previous\n');await assert.rejects(refreshProxyTrust(path,{request:async()=>Response.json(data),reload:async()=>{throw Error('nginx rejected');}}));assert.equal(await readFile(path,'utf8'),'previous\n');await assert.rejects(refreshProxyTrust(path,{request:async()=>Response.json({prefixes:[]})}));assert.equal(await readFile(path,'utf8'),'previous\n');assert.equal(await refreshProxyTrust(path,{request:async()=>Response.json(data)}),true);assert.equal(await refreshProxyTrust(path,{request:async()=>Response.json(data)}),false);}finally{await rm(dir,{recursive:true,force:true});}
});
