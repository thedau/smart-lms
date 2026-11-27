import {validateDocx} from './docx-validation';
async function run(workerData:any){const data=workerData.payload;const buffer=data.buffer?Buffer.from(data.buffer.buffer,data.buffer.byteOffset,data.buffer.byteLength):undefined;
 if(workerData.task==='question-sheet')return require('./question-sheet').readQuestionSheet(buffer!,data.ext);
 if(workerData.task==='validate'){await validateDocx(buffer!);return true;}
 if(workerData.task==='extract'){
  let text:string;if(data.ext==='.docx'){await validateDocx(buffer!);text=(await require('mammoth').extractRawText({buffer})).value;}else if(data.ext==='.pdf'){const {PDFParse}=require('pdf-parse'),parser=new PDFParse({data:new Uint8Array(buffer!),isEvalSupported:false,disableFontFace:true,enableXfa:false,useSystemFonts:false});try{const info=await parser.getInfo();if(info.total>200)throw Error('PDF vượt quá 200 trang; hãy chia nhỏ tài liệu.');text=(await parser.getText({first:200})).text;}finally{await parser.destroy();}}else text=new TextDecoder('utf-8',{fatal:true}).decode(buffer);
  text=text.replace(/\u0000/g,'').trim();if(text.length<30)throw Error('Không tìm thấy đủ văn bản. PDF scan cần OCR trước khi tải lên.');if(text.length>100000)throw Error('Tài liệu quá dài, giới hạn 100.000 ký tự; hãy chia nhỏ.');return text;
 }
 if(workerData.task==='zip'){const JSZip=require('jszip'),zip=new JSZip();for(const file of data.files)zip.file(file.name,file.text===undefined?Buffer.from(file.buffer):file.text);return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:6}});}
 throw Error('Tác vụ tệp không hợp lệ');
}
process.once('message',(message:any)=>{void run(message).then(value=>process.send!({ok:true,value})).catch(error=>process.send!({ok:false,message:String(error.message).slice(0,500)}));});
