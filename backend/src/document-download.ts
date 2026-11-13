import jwt from 'jsonwebtoken';
import {z} from 'zod';
import {config} from './config';
import {fail} from './security';
const claims=z.object({type:z.literal('document_download'),document_id:z.uuid(),user_id:z.uuid(),sv:z.number().int().min(0),sid:z.uuid()});
const options={algorithms:['HS256'] as jwt.Algorithm[],issuer:'smart-lms',audience:'smart-lms-document'};
export function documentDownloadToken(documentId:string,userId:string,sessionVersion:number,sessionId:string){return jwt.sign({type:'document_download',document_id:documentId,user_id:userId,sv:sessionVersion,sid:sessionId},config.jwtSecret,{algorithm:'HS256',expiresIn:300,issuer:options.issuer,audience:options.audience});}
export function verifyDocumentDownload(token:unknown,documentId:string){
 try{if(typeof token!=='string'||token.length>2048)throw Error();const data=claims.parse(jwt.verify(token,config.jwtSecret,options));if(data.document_id!==documentId)throw Error();return data;}catch{return fail(401,'Liên kết tải không hợp lệ hoặc đã hết hạn');}
}
