import {validateOfficeZip} from './docx-validation';
export const SHEET_MAX_BYTES=256*1024;
export const QUESTION_COLUMNS=['type','topic','content','option_A','option_B','option_C','option_D','correct_answer','rubric','explanation','rubric_criteria'];
type Row={line:number;cells:string[]};
export function parseQuestionCsv(input:string):Row[]{
 let text=input.replace(/^\uFEFF/,''),offset=0,delimiter=',';
 if(/^sep=[,;]\r?\n/i.test(text)){delimiter=text[4];text=text.replace(/^sep=[,;]\r?\n/i,'');offset=1;}
 else{const first=text.split(/\r?\n/,1)[0];if(first.includes(';')&&!first.includes(','))delimiter=';';}
 const rows:Row[]=[];let cells:string[]=[],value='',quoted=false,closed=false,line=1+offset,start=line;
 const cell=()=>{cells.push(value);value='';closed=false;if(cells.length>32)throw Error(`Dòng ${start}: quá nhiều cột`);};
 const row=()=>{cell();rows.push({line:start,cells});cells=[];if(rows.length>1001)throw Error('Tệp có quá nhiều dòng');};
 for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'){if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}else{value+=ch;if(ch==='\n')line++;}continue;}
  if(ch==='"'){if(value||closed)throw Error(`Dòng ${line}: dấu nháy CSV không hợp lệ`);quoted=true;}
  else if(ch===delimiter)cell();else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row();line++;start=line;}
  else{if(closed)throw Error(`Dòng ${line}: có nội dung sau dấu nháy đóng`);value+=ch;}
 }
 if(quoted)throw Error(`Dòng ${start}: chưa đóng dấu nháy CSV`);if(value||cells.length||closed)row();return rows;
}
export function questionRows(rows:Row[]){
 const header=rows.shift();if(!header)throw Error('Tệp chưa có dòng tiêu đề');const names=header.cells.map(s=>s.trim().replace(/^\uFEFF/,''));
 if(new Set(names.filter(Boolean)).size!==names.filter(Boolean).length)throw Error('Dòng tiêu đề có cột trùng');
 if(names.some(n=>n&&!QUESTION_COLUMNS.includes(n)))throw Error('Cột chưa hỗ trợ. Hãy sử dụng đúng tên cột trong tệp mẫu');
 if(['type','topic','content'].some(n=>!names.includes(n)))throw Error('Thiếu cột type, topic hoặc content');
 const questions:any[]=[],lines:number[]=[];
 for(const row of rows){if(row.cells.every(c=>!c.trim()))continue;if(questions.length>=100)throw Error('Mỗi tệp tối đa 100 câu hỏi');const data:Record<string,string>={};row.cells.forEach((value,i)=>{if(value&&!names[i])throw Error(`Dòng ${row.line}: có dữ liệu ngoài cột đã đặt tên`);if(names[i])data[names[i]]=value;});
  const q:any={type:(data.type||'').trim().toLowerCase(),topic:(data.topic||'').trim(),content:data.content||'',explanation:data.explanation||''};
  if(q.type==='mcq'){q.options=Object.fromEntries(['A','B','C','D'].map(k=>[k,data['option_'+k]||'']));q.correct_answer=(data.correct_answer||'').trim().toUpperCase();}else q.rubric=data.rubric||'';
  if(data.rubric_criteria?.trim()){try{q.rubric_criteria=JSON.parse(data.rubric_criteria);}catch{throw Error(`Dòng ${row.line}: rubric_criteria phải là mảng JSON hợp lệ`);}}
  questions.push(q);lines.push(row.line);
 }
 return {bank:{format:'smart-lms-questions',version:1,questions},lines};
}
export async function readQuestionSheet(buffer:Buffer,ext:string){
 if(buffer.length>SHEET_MAX_BYTES)throw Error('Excel/CSV tối đa 256 KiB');
 if(ext==='.csv')return questionRows(parseQuestionCsv(new TextDecoder('utf-8',{fatal:true}).decode(buffer)));
 if(ext!=='.xlsx')throw Error('Chỉ hỗ trợ CSV UTF-8 hoặc Excel .xlsx');
 await validateOfficeZip(buffer,'XLSX');
 const {readSheet}=require('read-excel-file/node');const data:any[][]=await readSheet(buffer,{sheet:1});
 if(data.length>1001)throw Error('Tệp có quá nhiều dòng');
 return questionRows(data.map((cells,i)=>({line:i+1,cells:cells.map(value=>{if(value===null||value===undefined)return '';if(typeof value!=='string'&&typeof value!=='number')throw Error(`Dòng ${i+1}: hãy dùng ô văn bản hoặc số`);return String(value);})})));
}
