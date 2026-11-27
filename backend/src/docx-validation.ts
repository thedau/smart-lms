import yauzl from 'yauzl';
import type {Readable} from 'node:stream';
const table=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
export const validateDocx=(buffer:Buffer)=>validateOfficeZip(buffer,'DOCX');
export function validateOfficeZip(buffer:Buffer,kind:'DOCX'|'XLSX'){const maxBytes=kind==='DOCX'?30*1024*1024:2*1024*1024,maxEntries=kind==='DOCX'?2000:100;return new Promise<void>((resolve,reject)=>{
 let archive:yauzl.ZipFile|undefined,stream:Readable|undefined,settled=false,total=0,declared=0,count=0;const names=new Set<string>(),actualNames=new Set<string>();
 const finish=(error?:Error)=>{if(settled)return;settled=true;stream?.destroy();archive?.close();error?reject(error):resolve();};
 yauzl.fromBuffer(buffer,{lazyEntries:true,validateEntrySizes:true,strictFileNames:true},(error,zip)=>{
  if(error||!zip)return finish(Error(`Cấu trúc ZIP của ${kind} không hợp lệ`));archive=zip;
  if(zip.entryCount>maxEntries)return finish(Error('DOCX chứa quá nhiều thành phần'));
  zip.on('error',()=>finish(Error(`Cấu trúc ${kind} không hợp lệ`)));
  zip.on('end',()=>finish(actualNames.has('[Content_Types].xml')&&(kind==='DOCX'?actualNames.has('word/document.xml'):actualNames.has('xl/workbook.xml'))?undefined:Error(`Thiếu thành phần bắt buộc của ${kind}`)));
  zip.on('entry',async(entry:yauzl.Entry)=>{try{
   const name=entry.fileName.normalize('NFC').toLowerCase();if(++count>maxEntries||entry.fileName.length>1024||names.has(name)||name.includes(':')||name.includes('\\')||name.split('/').includes('..')||name.startsWith('/'))throw Error('Tên thành phần DOCX không hợp lệ hoặc trùng lặp');names.add(name);actualNames.add(entry.fileName);
   if(entry.generalPurposeBitFlag&1||![0,8].includes(entry.compressionMethod)||(name.endsWith('vbaproject.bin')||kind==='XLSX'&&/xl\/(externallinks|embeddings)\//.test(name)))throw Error('DOCX mã hóa, chứa macro hoặc dùng phương thức nén không được hỗ trợ');
   declared+=entry.uncompressedSize;if(!Number.isSafeInteger(entry.uncompressedSize)||declared>maxBytes)throw Error('DOCX giải nén quá 30 MB');
   if(name.endsWith('/')){if(entry.uncompressedSize)throw Error('Thư mục DOCX không hợp lệ');zip.readEntry();return;}
   const input=await new Promise<Readable>((done,fail)=>zip.openReadStream(entry,(e,s)=>e||!s?fail(e):done(s)));stream=input;
   let crc=0xffffffff,bytes=0,tail='';const xmlParts:Buffer[]=[];const decoder=/\.(xml|rels)$/.test(name)?new TextDecoder('utf-8',{fatal:true}):null;
   for await(const value of input){const chunk=Buffer.from(value);bytes+=chunk.length;total+=chunk.length;if(total>maxBytes||bytes>entry.uncompressedSize)throw Error('Dung lượng giải nén DOCX không đúng hoặc vượt 30 MB');for(const b of chunk)crc=table[(crc^b)&255]^(crc>>>8);if(kind==='XLSX'&&decoder)xmlParts.push(chunk);if(decoder){const text=tail+decoder.decode(chunk,{stream:true});if(text.includes('\u0000')||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('DOCX chứa khai báo XML không được phép');tail=text.slice(-32);}}
   if(decoder)decoder.decode();if(kind==='XLSX'&&xmlParts.length)validateSheetXml(name,Buffer.concat(xmlParts).toString('utf8'));if(bytes!==entry.uncompressedSize||((crc^0xffffffff)>>>0)!==(entry.crc32>>>0))throw Error('Dữ liệu hoặc mã kiểm tra DOCX không khớp');stream=undefined;if(!settled)zip.readEntry();
  }catch(error){finish(Error(kind==='DOCX'?'DOCX không hợp lệ, mã hóa hoặc vượt giới hạn giải nén 30 MB':String((error as Error).message||'XLSX không hợp lệ')));}});zip.readEntry();
 });
});}

function validateSheetXml(name:string,xml:string){
 if(/<(?:[\w.-]+:)?f(?=[\s/>])/.test(xml)||/<(?:[\w.-]+:)?mergeCell\b/.test(xml))throw Error('XLSX không hỗ trợ công thức hoặc ô gộp');
 if(!name.startsWith('xl/worksheets/'))return;
 for(const match of xml.matchAll(/<(?:[\w.-]+:)?row\b[^>]*\br=["']([0-9]+)["']/g))if(Number(match[1])>1001)throw Error('Vùng dữ liệu XLSX quá lớn');
 for(const match of xml.matchAll(/\b(?:r|ref)=["']([A-Z]+)([0-9]+)(?::([A-Z]+)([0-9]+))?["']/g)){
  for(const [column,row] of [[match[1],match[2]],[match[3],match[4]]])if(column&&(column.length>2||column.length===2&&column>'AF'||Number(row)>1001))throw Error('Vùng dữ liệu XLSX quá lớn');
 }
}
