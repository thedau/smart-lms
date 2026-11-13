import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import jwt from 'jsonwebtoken';
import {AuthGuard,ErrorFilter} from '../src/security';
import {config} from '../src/config';
import {documentDownloadToken,verifyDocumentDownload} from '../src/document-download';
test('malformed and oversized JSON return safe responses without logging payload contents',()=>{
 const original=console.error,logged:unknown[]=[];console.error=(...v)=>logged.push(v);
 try{for(const [type,status] of [['entity.parse.failed',400],['entity.too.large',413],['encoding.unsupported',415],['request.aborted',400]] as const){let code=0,body:any;new ErrorFilter().catch({type,message:'private-password-fragment',body:'private-password-fragment'},{switchToHttp:()=>({getResponse:()=>({status:(v:number)=>{code=v;return {json:(v:any)=>body=v};}})})} as any);assert.equal(code,status);assert.ok(!JSON.stringify(body).includes('private-password-fragment'));}assert.equal(logged.length,0);}finally{console.error=original;}
});
test('download claims bind document, session version, signature purpose and expiry',()=>{
 const previous=config.jwtSecret;config.jwtSecret='isolated-download-claims-secret-12345';
 try{const doc=randomUUID(),user=randomUUID(),sid=randomUUID(),token=documentDownloadToken(doc,user,7,sid);assert.deepEqual(verifyDocumentDownload(token,doc),{type:'document_download',document_id:doc,user_id:user,sv:7,sid});for(const value of [undefined,[token],token+'x','x'.repeat(2049),documentDownloadToken(randomUUID(),user,7,sid),jwt.sign({type:'access',document_id:doc,user_id:user,sv:7},config.jwtSecret,{issuer:'smart-lms',audience:'smart-lms-document'}),jwt.sign({type:'document_download',document_id:doc,user_id:user,sv:7},config.jwtSecret,{issuer:'smart-lms',audience:'other'}),jwt.sign({type:'document_download',document_id:doc,user_id:user},config.jwtSecret,{issuer:'smart-lms',audience:'smart-lms-document'}),jwt.sign({type:'document_download',document_id:doc,user_id:user,sv:7},config.jwtSecret,{issuer:'smart-lms',audience:'smart-lms-document',expiresIn:-1})])assert.throws(()=>verifyDocumentDownload(value,doc),(e:any)=>e.getStatus()===401);}finally{config.jwtSecret=previous;}
});

test('refresh authentication uses its refresh credential even when an expired access header is present',async()=>{const guard=new AuthGuard({getAllAndOverride:()=>true} as any);assert.equal(await guard.canActivate({switchToHttp:()=>({getRequest:()=>({path:'/api/v1/auth/refresh',headers:{authorization:'Bearer expired'}})}),getHandler:()=>null,getClass:()=>null} as any),true);});
