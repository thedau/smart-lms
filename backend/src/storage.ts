import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {basename,extname,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import mammoth from 'mammoth';
import pdfParse from 'pdf-parse';
import {config} from './config';
import {fail} from './security';
import {ObjectStorage} from './object-storage';
const remote = config.storage === 'local' ? undefined : new ObjectStorage(config.objectStorage);
export function validateFile(file:Express.Multer.File){
 if(file.buffer.length<4)fail(400,'Tài liệu rỗng hoặc không hợp lệ');
 const ext=extname(file.originalname).toLowerCase();if(!['.pdf','.docx','.txt'].includes(ext))fail(400,'Chỉ nhận PDF, DOCX hoặc TXT');
 if(ext==='.pdf'&&file.buffer.subarray(0,5).toString()!=='%PDF-')fail(400,'Nội dung PDF không hợp lệ');
 if(ext==='.docx'){
  if(file.buffer.readUInt32LE(0)!==0x04034b50)fail(400,'Nội dung DOCX không hợp lệ');
  let uncompressed=0;for(let i=0;i<file.buffer.length-46;i++){if(file.buffer.readUInt32LE(i)===0x02014b50){uncompressed+=file.buffer.readUInt32LE(i+24);if(uncompressed>30*1024*1024)fail(400,'DOCX giải nén quá lớn');}}
 }
 if(ext==='.txt'&&file.buffer.includes(0))fail(400,'TXT không phải văn bản UTF-8');
 return ext;
}
export async function storeUpload(cid:string,file:Express.Multer.File){
 const ext=validateFile(file);const filename=basename(file.originalname).replace(/[\x00-\x1f]/g,'').slice(0,180);const key=`courses/${cid}/${randomUUID()}${ext}`;
 const contentType=ext==='.pdf'?'application/pdf':ext==='.docx'?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'text/plain; charset=utf-8';
 if(remote)await remote.put(key,file.buffer,contentType,filename);
 else{const path=storagePath(key);await mkdir(resolve(path,'..'),{recursive:true});await writeFile(path,file.buffer);}
 return {filename,key};
}
export function storagePath(key:string){const root=resolve(config.uploadDir);const path=resolve(root,key);if(!path.startsWith(root+require('node:path').sep))throw new Error('Invalid storage key');return path;}
export async function fileBuffer(key:string){if(!remote)return readFile(storagePath(key));return remote.get(key);}
export async function extractText(key:string){const buffer=await fileBuffer(key);const ext=extname(key);let text:string;if(ext==='.pdf')text=(await pdfParse(buffer)).text;else if(ext==='.docx')text=(await mammoth.extractRawText({buffer})).value;else text=new TextDecoder('utf-8',{fatal:true}).decode(buffer);text=text.replace(/\u0000/g,'').trim();if(text.length<30)throw new Error('Không tìm thấy đủ văn bản. PDF scan cần OCR trước khi tải lên.');if(text.length>100000)throw new Error('Tài liệu quá dài, giới hạn 100.000 ký tự; hãy chia nhỏ.');return text;}
export async function signedObjectDownload(key:string,filename:string){if(!remote)throw new Error('Object storage is not enabled');return remote.downloadUrl(key,filename);}
