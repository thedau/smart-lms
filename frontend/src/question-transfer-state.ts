import {draftKey,DRAFT_TTL} from './draft-store';
export const QUESTION_FILE_LIMIT=200*1024;
type ReceiptStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const receiptKey=(user:string,course:string,digest:string)=>draftKey(user,`question-import:${course}:${digest}`);
export function readQuestionFile(text:string):unknown{
 if(new TextEncoder().encode(text).length>QUESTION_FILE_LIMIT)throw Error('Tệp tối đa 200 KiB. Hãy chia nhỏ tệp trước khi nhập.');
 try{return JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('Tệp JSON chưa đúng cú pháp. Hãy đối chiếu với mẫu hoặc tệp đã xuất.');}
}
export function questionImportRequest(storage:ReceiptStorage|undefined,user:string,course:string,digest:string,newId:string,now=Date.now()){
 const key=receiptKey(user,course,digest);let requestId=newId,reused=false;
 try{const raw=JSON.parse(storage?.getItem(key)||'null');if(raw&&typeof raw.id==='string'&&/^[0-9a-f-]{36}$/i.test(raw.id)&&now>=raw.time&&now-raw.time<DRAFT_TTL){requestId=raw.id;reused=true;}}catch{/* Fall back to this tab's in-memory receipt. */}
 try{if(!storage)throw Error('storage unavailable');storage.setItem(key,JSON.stringify({id:requestId,time:now}));return {requestId,reused,persisted:true};}catch{return {requestId,reused,persisted:false};}
}
export function clearQuestionImportRequest(storage:ReceiptStorage|undefined,user:string,course:string,digest:string){try{storage?.removeItem(receiptKey(user,course,digest));}catch{/* Successful imports remain safe to acknowledge without storage. */}}
export const sampleQuestionBank={format:'smart-lms-questions',version:1,questions:[
 {type:'mcq',topic:'Cơ sở dữ liệu',content:'Giao dịch có tính nguyên tử nghĩa là gì?',options:{A:'Mọi thay đổi cùng thành công hoặc cùng hoàn tác',B:'Luôn bỏ qua lỗi',C:'Chỉ lưu một cột',D:'Không cần kiểm tra dữ liệu'},correct_answer:'A',explanation:'Giao dịch được xử lý như một đơn vị thống nhất.'},
 {type:'essay',topic:'Cơ sở dữ liệu',content:'Nêu một ví dụ cần dùng giao dịch.',rubric:'Nêu tình huống, các thao tác liên quan và cách hoàn tác khi lỗi.'}
]};
