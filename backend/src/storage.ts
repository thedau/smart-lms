import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {basename,extname,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {runFileTask} from './file-tasks';

import {config} from './config';
import {fail} from './security';
import {ObjectStorage} from './object-storage';
const remote = config.storage === 'local' ? undefined : new ObjectStorage(config.objectStorage);
export function validateFile(file:Express.Multer.File){
 if(file.buffer.length>10*1024*1024)fail(400,'Tệp vượt quá giới hạn 10 MB');
 if(file.buffer.length<4)fail(400,'Tài liệu rỗng hoặc không hợp lệ');
 const ext=extname(file.originalname).toLowerCase();if(!['.pdf','.docx','.txt'].includes(ext))fail(400,'Chỉ nhận PDF, DOCX hoặc TXT');
 if(ext==='.pdf'&&file.buffer.subarray(0,5).toString()!=='%PDF-')fail(400,'Nội dung PDF không hợp lệ');
 if(ext==='.docx'){
  if(file.buffer.readUInt32LE(0)!==0x04034b50)fail(400,'Nội dung DOCX không hợp lệ');

 }
 if(ext==='.txt'){try{if(file.buffer.includes(0))throw Error();new TextDecoder('utf-8',{fatal:true}).decode(file.buffer);}catch{fail(400,'TXT không phải văn bản UTF-8');}}
 return ext;
}
export async function validateUpload(file:Express.Multer.File){const ext=validateFile(file);if(ext==='.docx'){try{await runFileTask('validate',{buffer:file.buffer},5000);}catch(e:any){if(e?.getStatus?.()===429)throw e;fail(400,e.message);}}return ext;}
export async function storeUpload(cid:string,file:Express.Multer.File,validated=false){
 const ext=validated?validateFile(file):await validateUpload(file);const filename=basename(file.originalname).replace(/[\x00-\x1f]/g,'').slice(0,180);const key=`courses/${cid}/${randomUUID()}${ext}`;
 const contentType=ext==='.pdf'?'application/pdf':ext==='.docx'?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'text/plain; charset=utf-8';
 if(remote)await remote.put(key,file.buffer,contentType,filename);
 else{const path=storagePath(key);await mkdir(resolve(path,'..'),{recursive:true});await writeFile(path,file.buffer);}
 return {filename,key};
}
export function storagePath(key:string){const root=resolve(config.uploadDir);const path=resolve(root,key);if(!path.startsWith(root+require('node:path').sep))throw new Error('Invalid storage key');return path;}
export async function fileBuffer(key:string){if(!remote)return readFile(storagePath(key));return remote.get(key);}
export async function extractText(key:string,signal?:AbortSignal){const buffer=await fileBuffer(key);if(buffer.length>10*1024*1024)throw Error('Tệp vượt quá 10 MB');return runFileTask<string>('extract',{buffer,ext:extname(key).toLowerCase()},15000,signal);}
export async function signedObjectDownload(key:string,filename:string){if(!remote)throw new Error('Object storage is not enabled');return remote.downloadUrl(key,filename);}
