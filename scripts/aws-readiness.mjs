import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const exec=promisify(execFile);
export const selectedRegion='ap-southeast-2';
export function awsReader(profile='smart-lms'){
 if(!/^[\w.-]+$/.test(profile))throw Error('Invalid AWS profile name');
 return async(args)=>{
  try{const {stdout}=await exec('aws',[...args,'--profile',profile,'--region',selectedRegion,'--output','json','--no-cli-pager','--cli-connect-timeout','5','--cli-read-timeout','15'],{timeout:25000,maxBuffer:2*1024*1024,windowsHide:true,env:{...process.env,AWS_MAX_ATTEMPTS:'1',AWS_CLI_AUTO_PROMPT:'off',AWS_PAGER:''}});return JSON.parse(stdout);}
  catch(error){const raw=String(error.stderr||error.message);const e=new Error(/session has expired|ExpiredToken|reauthenticate|Unable to locate credentials/i.test(raw)?'AWS_LOGIN_REQUIRED':/AccessDenied|not authorized|UnauthorizedOperation/i.test(raw)?'AWS_ACCESS_DENIED':/does not exist/i.test(raw)?'AWS_STACK_NOT_FOUND':'AWS_READ_FAILED');e.operation=args.slice(0,2).join(' ');throw e;}
 };
}
export function privateIngress(groups,appId,managedId,vpcId){
 const app=groups.find(g=>g.GroupId===appId),managed=groups.find(g=>g.GroupId===managedId);
 if(!app||!managed||app.VpcId!==vpcId||managed.VpcId!==vpcId||!managed.GroupName?.startsWith('CloudFront-VPCOrigins-Service-SG'))return false;
 // Check every ingress rule: no IPv4/IPv6 CIDR, prefix list, other ports or groups.
 const rules=app.IpPermissions||[];
 return rules.length===1&&rules.every(p=>p.IpProtocol==='tcp'&&p.FromPort===80&&p.ToPort===80&&!p.IpRanges?.length&&!p.Ipv6Ranges?.length&&!p.PrefixListIds?.length&&p.UserIdGroupPairs?.length===1&&p.UserIdGroupPairs[0].GroupId===managedId);
}
export async function inspectAws({read,stack='smart-lms',mode='bootstrap',budgetEmail}={}){
 if(!/^[A-Za-z][A-Za-z0-9-]{0,127}$/.test(stack)||!['bootstrap','release'].includes(mode))throw Error('Invalid stack or readiness mode');
 const report={region:selectedRegion,mode,stack,ready:false,checks:[],blockers:[],notes:['Review Region in AWS Settings > View all projects > Overview > Additional Info > Region.','Review current credit, Paid/Free Plan and spend limit in AWS Settings > Billing. The budget alert is not a spending cap.']};
 const check=(name,passed)=>{passed=Boolean(passed);report.checks.push({name,passed});if(!passed)report.blockers.push('Required check failed: '+name);};
 try{
  const plan=await read(['freetier','get-account-plan-state']);report.plan={type:plan.accountPlanType,status:plan.accountPlanStatus,expires:plan.accountPlanExpirationDate};check('Project plan is active',plan.accountPlanStatus==='ACTIVE'&&['FREE','PAID'].includes(plan.accountPlanType));
  if(report.blockers.length)return report;
  const freePlan=plan.accountPlanType==='FREE',bootstrapRetention=freePlan?1:7;
  report.proposedBackupRetentionDays=bootstrapRetention;
  if(freePlan)report.notes.push('Free-plan bootstrap requests one day of automated backups. The service rejected seven days; the new request still needs provisioning confirmation. Do not disable backups or upgrade the plan automatically.');
  const prefix=await read(['ec2','describe-managed-prefix-lists','--filters','Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing']);report.cloudFrontPrefixList=prefix.PrefixLists?.[0]?.PrefixListId;check('CloudFront prefix list exists in Sydney',Boolean(report.cloudFrontPrefixList));
  const instance=await read(['ec2','describe-instance-types','--instance-types','t3.small']);check('EC2 t3.small is offered',instance.InstanceTypes?.some(t=>t.InstanceType==='t3.small'));
  const db=await read(['rds','describe-orderable-db-instance-options','--engine','postgres','--engine-version','17.11','--db-instance-class','db.t3.micro']);check('RDS PostgreSQL 17.11 db.t3.micro is orderable',Boolean(db.OrderableDBInstanceOptions?.length));
  await read(['cloudformation','validate-template','--template-body','file://deploy/aws-stack.yml']);check('CloudFormation validates the current template',true);
  let deployed;try{deployed=(await read(['cloudformation','describe-stacks','--stack-name',stack])).Stacks?.[0];}catch(e){if(e.message!=='AWS_STACK_NOT_FOUND')throw e;}
  report.stackStatus=deployed?.StackStatus||'NOT_CREATED';
  if(mode==='bootstrap'){
   check('Initial stack is absent or not yet executed',!deployed||deployed.StackStatus==='REVIEW_IN_PROGRESS');
   check('Budget alert email is configured',Boolean(budgetEmail&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(budgetEmail)));
   report.parameters=[{ParameterKey:'Project',ParameterValue:'smart-lms'},{ParameterKey:'CloudFrontPrefixList',ParameterValue:report.cloudFrontPrefixList||''},{ParameterKey:'BudgetEmail',ParameterValue:budgetEmail||'REPLACE_ALERT_EMAIL'},{ParameterKey:'MonthlyBudgetUSD',ParameterValue:'15'},{ParameterKey:'RdsBackupRetentionDays',ParameterValue:String(bootstrapRetention)},{ParameterKey:'EnableWebsite',ParameterValue:'false'},{ParameterKey:'EnableGitHubDeploy',ParameterValue:'false'},{ParameterKey:'CloudFrontVpcSecurityGroupId',ParameterValue:''},{ParameterKey:'WebsiteOrigin',ParameterValue:''}];
   report.notes.push('Bootstrap readiness does not authorize executing a change set. Keep the website disabled until the private ingress binding and runtime checks pass.');
  }else{
   check('Stack has finished provisioning',Boolean(deployed&&['CREATE_COMPLETE','UPDATE_COMPLETE','UPDATE_ROLLBACK_COMPLETE'].includes(deployed.StackStatus)));
   const outputs=Object.fromEntries((deployed?.Outputs||[]).map(o=>[o.OutputKey,o.OutputValue]));report.outputs=outputs;
   if(!outputs.VpcId||!outputs.InstanceId||!outputs.AppSecurityGroupId){check('Required stack outputs exist',false);return report;}
   check('Document viewer origin matches the CloudFront URL',Boolean(outputs.Url&&outputs.ConfiguredWebsiteOrigin===outputs.Url));
   const groups=await read(['ec2','describe-security-groups','--filters',`Name=vpc-id,Values=${outputs.VpcId}`]);
   const managed=groups.SecurityGroups?.filter(g=>g.GroupName?.startsWith('CloudFront-VPCOrigins-Service-SG'))||[];
   report.originSecurityGroupCandidates=managed.map(g=>g.GroupId);
   check('API ingress is restricted to the AWS-managed VPC origin group',privateIngress(groups.SecurityGroups||[],outputs.AppSecurityGroupId,outputs.OriginSecurityGroupBound,outputs.VpcId));
   const managedInstances=await read(['ssm','describe-instance-information','--filters',`Key=InstanceIds,Values=${outputs.InstanceId}`]);check('EC2 is online in Systems Manager',managedInstances.InstanceInformationList?.some(i=>i.InstanceId===outputs.InstanceId&&i.PingStatus==='Online'));
   const configuredRetention=Number(deployed.Parameters?.find(p=>p.ParameterKey==='RdsBackupRetentionDays')?.ParameterValue??7);
   check('Configured database recovery window is valid for this plan',Number.isInteger(configuredRetention)&&configuredRetention>=1&&configuredRetention<=35&&(!freePlan||configuredRetention===1));
   report.configuredBackupRetentionDays=configuredRetention;
   const databases=await read(['rds','describe-db-instances','--query',`DBInstances[?Endpoint.Address=='${outputs.DatabaseEndpoint}'].{Status:DBInstanceStatus,Encrypted:StorageEncrypted,Public:PubliclyAccessible,Backups:BackupRetentionPeriod,Protected:DeletionProtection,Endpoint:Endpoint.Address}`]);check('RDS is available, private, encrypted and protected with configured backups',databases.some(d=>d.Status==='available'&&d.Encrypted&&d.Public===false&&d.Backups===configuredRetention&&d.Backups>=1&&d.Protected));
   for(const bucket of [outputs.WebBucket,outputs.DocsBucket]){
    if(!bucket){check('Required S3 bucket output exists',false);continue;}
    const versioning=await read(['s3api','get-bucket-versioning','--bucket',bucket]);const encryption=await read(['s3api','get-bucket-encryption','--bucket',bucket]);const access=await read(['s3api','get-public-access-block','--bucket',bucket]);
    check(`S3 ${bucket} is private and versioned`,versioning.Status==='Enabled'&&encryption.ServerSideEncryptionConfiguration?.Rules?.some(r=>r.ApplyServerSideEncryptionByDefault?.SSEAlgorithm==='AES256')&&['BlockPublicAcls','IgnorePublicAcls','BlockPublicPolicy','RestrictPublicBuckets'].every(k=>access.PublicAccessBlockConfiguration?.[k]===true));
   }
   const cors=await read(['s3api','get-bucket-cors','--bucket',outputs.DocsBucket]);check('Private file CORS permits only the website with range response headers',cors.CORSRules?.some(rule=>rule.AllowedOrigins?.length===1&&rule.AllowedOrigins[0]===outputs.Url&&['GET','HEAD'].every(m=>rule.AllowedMethods?.includes(m))&&['Content-Range','Content-Length'].every(h=>rule.ExposeHeaders?.some(value=>value.toLowerCase()===h.toLowerCase()))));
   report.notes.push('Run the SSM host checks, review the latest database recovery point, confirm the SNS email subscription, then enable the website and run aws-smoke.mjs.');
  }
  report.ready=report.blockers.length===0;
 }catch(error){report.blockers.push(error.message);report.failedOperation=error.operation;if(error.message==='AWS_LOGIN_REQUIRED')report.notes.push('Sign in again using aws login --profile smart-lms, then repeat this read-only check.');if(error.message==='AWS_ACCESS_DENIED')report.notes.push('Check AWS Settings > Billing for a paused project/spend limit and review the allowed project services; do not bypass managed policies.');}
 return report;
}
async function main(){
 const args=process.argv.slice(2),get=(key,fallback)=>args.includes(key)?args[args.indexOf(key)+1]:fallback;
 const profile=get('--profile','smart-lms'),stack=get('--stack','smart-lms'),mode=get('--mode','bootstrap');
 const report=await inspectAws({read:awsReader(profile),stack,mode,budgetEmail:get('--budget-email')});
 report.template_sha256=createHash('sha256').update(await readFile('deploy/aws-stack.yml')).digest('hex');
 if(get('--out'))await writeFile(resolve(get('--out')),JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
 if(get('--parameters-out')&&report.ready&&report.parameters)await writeFile(resolve(get('--parameters-out')),JSON.stringify(report.parameters,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify(report,null,2));if(!report.ready)process.exitCode=2;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(()=>{console.error('AWS readiness failed; no resources were created or modified.');process.exitCode=2;});
