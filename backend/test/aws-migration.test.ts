import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateAwsProfile } from '../src/aws-profile';
import { copyVerified } from '../src/storage-copy';

const aws = (): NodeJS.ProcessEnv => ({
 DEPLOYMENT_TARGET:'aws', NODE_ENV:'production', DATABASE_URL:'postgresql://lms_user:encoded-password@db.abc.ap-southeast-2.rds.amazonaws.com:5432/lms',
 DB_SSL:'true', DB_SSL_CA:'/certs/global-bundle.pem', JWT_SECRET:'a'.repeat(64), AWS_REGION:'ap-southeast-2', S3_DOCS_BUCKET:'private-docs',
 STORAGE_PROVIDER:'s3', LLM_PROVIDER:'bedrock', EMBEDDING_PROVIDER:'bedrock', BEDROCK_MODEL_ID:'amazon.nova-lite-v1:0',
 EMBEDDING_MODEL_ID:'amazon.titan-embed-text-v2:0', EMBEDDING_DIMENSIONS:'1024', ORIGIN_SECRET:'b'.repeat(48),
 BACKEND_LOG_GROUP:'/smart-lms/backend', TRUST_PROXY:'1',
});

test('AWS profile rejects other Regions and cross-Region inference profiles',()=>{
 for (const change of [
  {AWS_REGION:'us-east-1'}, {AWS_DEFAULT_REGION:'ap-southeast-1'},
  {DATABASE_URL:aws().DATABASE_URL!.replace('ap-southeast-2','ap-southeast-1')},
  ...['apac.amazon.nova-lite-v1:0','global.amazon.nova-2-lite-v1:0','au.amazon.nova-lite-v1:0','arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-lite-v1:0'].map(BEDROCK_MODEL_ID=>({BEDROCK_MODEL_ID})),
 ]) assert.throws(()=>validateAwsProfile({...aws(),...change}));
});
test('AWS profile accepts configured AWS services and leaves local mode available',()=>{
 assert.doesNotThrow(()=>validateAwsProfile(aws()));
 assert.doesNotThrow(()=>validateAwsProfile({}));
 for (const change of [{STORAGE_PROVIDER:'supabase'},{LLM_PROVIDER:'gemini'},{DB_SSL:'false'},{EMBEDDING_DIMENSIONS:'768'},{SEED_DEMO:'true'},{S3_DOCS_BUCKET:'REPLACE_DOCS_BUCKET'},{TRUST_PROXY:'0'},{DATABASE_URL:aws().DATABASE_URL+'?sslmode=no-verify'},{DATABASE_URL:'postgresql://user:secret@neon.example/lms'}]) {
  assert.throws(()=>validateAwsProfile({...aws(),...change}));
 }
});

function stores(initial?: string) {
 let stored = initial === undefined ? undefined : Buffer.from(initial);
 let writes = 0;
 const source = {get:async()=>Buffer.from('document bytes')};
 const target = {
  get:async()=>{if(!stored)throw Object.assign(new Error('missing'),{name:'NoSuchKey'}); return stored;},
  put:async(_key:string,body:Buffer,_mime:string,_filename:string,ifAbsent?:boolean)=>{assert.equal(ifAbsent,true);writes++;stored=body;},
 };
 return {source,target,writes:()=>writes};
}
test('storage copy verifies new objects and resumes without extra writes',async()=>{
 const {source,target,writes}=stores();
 assert.equal(await copyVerified(source,target,'courses/doc.txt','text/plain','doc.txt'),'copied');
 assert.equal(await copyVerified(source,target,'courses/doc.txt','text/plain','doc.txt'),'verified');
 assert.equal(writes(),1);
});
test('storage copy refuses conflicts, access errors, source errors and bad read-back',async()=>{
 const {source,target,writes}=stores('different');
 await assert.rejects(copyVerified(source,target,'key','text/plain','doc.txt'),/conflict/);
 assert.equal(writes(),0);
 await assert.rejects(copyVerified(source,{...target,get:async()=>{throw Object.assign(new Error('denied'),{name:'AccessDenied'});}},'key','text/plain','doc.txt'),/denied/);
 await assert.rejects(copyVerified({get:async()=>{throw new Error('source missing');}},target,'key','text/plain','doc.txt'),/source missing/);
 let reads=0;
 await assert.rejects(copyVerified(source,{put:async()=>{},get:async()=>{if(reads++===0)throw Object.assign(new Error('missing'),{name:'NoSuchKey'});return Buffer.from('damaged');}},'key','text/plain','doc.txt'),/checksum/);
});
