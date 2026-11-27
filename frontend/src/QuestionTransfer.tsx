import {useEffect,useRef,useState} from 'react';
import {Download,Upload} from 'lucide-react';
import {api,apiBlob,optionsOf,type Question} from './api';
import {draftStorage} from './draft-store';
import {Badge,ErrorNotice,errorMessage,Field,Modal,useSession,useToast} from './ui';
import {clearQuestionImportRequest,QUESTION_FILE_LIMIT,questionImportRequest,readQuestionFile,sampleQuestionBank} from './question-transfer-state';
import './question-transfer.css';
type Preview={valid:true;bank:{format:string;version:number;questions:Question[]};digest:string;count:number;mcq:number;essay:number;warnings:string[]};
function saveFile(blob:Blob,name:string){const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function QuestionTransfer({courseId,status,topics,onImported}:{courseId:string;status:string;topics:string[];onImported:()=>void}){
 const {user}=useSession(),toast=useToast(),[mode,setMode]=useState<'import'|'export'|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[errors,setErrors]=useState<string[]>([]),[preview,setPreview]=useState<Preview|null>(null),[name,setName]=useState(''),[ack,setAck]=useState(false),[notice,setNotice]=useState('');
 const [storage]=useState(draftStorage),receipts=useRef(new Map<string,string>()),active=useRef<AbortController|null>(null),sending=useRef(false),fileInput=useRef<HTMLInputElement|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 const load=async(file?:File)=>{
  if(!file||sending.current)return;sending.current=true;setBusy(true);setError('');setErrors([]);setPreview(null);setAck(false);setNotice('');setName(file.name);
  const controller=new AbortController();active.current=controller;
  try{const sheet=/\.(csv|xlsx)$/i.test(file.name);if(!sheet&&!/\.json$/i.test(file.name))throw Error('Chọn tệp JSON, CSV UTF-8 hoặc Excel .xlsx');if(file.size>(sheet?256*1024:QUESTION_FILE_LIMIT))throw Error(sheet?'Excel/CSV tối đa 256 KiB. Hãy chia nhỏ tệp.':'JSON tối đa 200 KiB. Hãy chia nhỏ tệp.');
   const form=new FormData();form.append('file',file);const result=await api<Preview|{valid:false;errors:string[]}>(`/courses/${courseId}/questions/import/${sheet?'file-preview':'preview'}`,{method:'POST',body:sheet?form:JSON.stringify(readQuestionFile(await file.text())),signal:controller.signal});if(controller.signal.aborted)return;
   if(!result.valid){setErrors(result.errors);return;}
   const receipt=questionImportRequest(storage,user.id,courseId,result.digest,receipts.current.get(result.digest)||crypto.randomUUID());receipts.current.set(result.digest,receipt.requestId);
   setNotice(!receipt.persisted?'Trình duyệt chưa giữ được mã lần nhập. Hãy giữ trang mở để thử lại an toàn nếu mất kết nối.':receipt.reused?'Đã khôi phục mã lần nhập của tệp này. Thử lại sẽ đối chiếu lần lưu trước, không thêm trùng.':'');setPreview(result);
  }catch(e){if(!controller.signal.aborted)setError(errorMessage(e));}finally{if(!controller.signal.aborted){sending.current=false;setBusy(false);}}
 };
 const commit=async()=>{
  if(!preview||!ack||sending.current)return;sending.current=true;setBusy(true);setError('');
  const controller=new AbortController();active.current=controller;
  try{const result=await api<{count:number;replayed:boolean}>(`/courses/${courseId}/questions/import`,{method:'POST',body:JSON.stringify({request_id:receipts.current.get(preview.digest),bank:preview.bank}),signal:controller.signal});if(controller.signal.aborted)return;
   clearQuestionImportRequest(storage,user.id,courseId,preview.digest);receipts.current.delete(preview.digest);setPreview(null);setAck(false);setMode(null);onImported();toast(`${result.replayed?'Đã đối chiếu lần nhập trước:':'Đã nhập'} ${result.count} câu hỏi chờ duyệt.`);
  }catch(e){if(!controller.signal.aborted)setError(errorMessage(e));}finally{if(!controller.signal.aborted){sending.current=false;setBusy(false);}}
 };
 const download=async(form:HTMLFormElement)=>{
  if(sending.current)return;sending.current=true;setBusy(true);setError('');const controller=new AbortController();active.current=controller;
  try{const data=new FormData(form),query=new URLSearchParams({status:String(data.get('status')||'all'),type:String(data.get('type')||'all'),topic:String(data.get('topic')||'')});
   const blob=await apiBlob(`/courses/${courseId}/questions/export?${query}`,controller.signal);if(controller.signal.aborted)return;saveFile(blob,`cau-hoi-${courseId}.json`);toast('Đã xuất tệp câu hỏi. Tệp có chứa đáp án và tiêu chí chấm.');
  }catch(e){if(!controller.signal.aborted)setError(errorMessage(e));}finally{if(!controller.signal.aborted){sending.current=false;setBusy(false);}}
 };
 return <><button className="button secondary" onClick={()=>{setError('');setMode('import');}}><Upload size={16}/>Nhập tệp</button><button className="button secondary" onClick={()=>{setError('');setMode('export');}}><Download size={16}/>Xuất tệp</button>
  {mode==='export'&&<Modal title="Xuất ngân hàng câu hỏi" onClose={()=>{if(!busy)setMode(null);}}><p className="modal-description">Tệp JSON có đáp án và tiêu chí chấm, dùng để lưu bản sao hoặc nhập vào lớp khác. Tối đa 100 câu và 200 KiB mỗi tệp.</p><form className="form" onSubmit={event=>{event.preventDefault();void download(event.currentTarget);}}><fieldset className="editor-fields" disabled={busy}><Field label="Trạng thái cần xuất"><select name="status" defaultValue={status}><option value="all">Tất cả</option><option value="draft">Chờ duyệt</option><option value="approved">Đã duyệt</option></select></Field><Field label="Loại câu hỏi cần xuất"><select name="type"><option value="all">Tất cả</option><option value="mcq">Trắc nghiệm</option><option value="essay">Tự luận</option></select></Field><Field label="Chủ đề cần xuất"><select name="topic"><option value="">Tất cả</option>{topics.map(topic=><option key={topic}>{topic}</option>)}</select></Field><button className="button primary" type="submit">{busy?'Đang xuất…':'Tải tệp JSON'}</button></fieldset></form>{error&&<ErrorNotice message={error}/>}</Modal>}
  {mode==='import'&&<Modal title="Nhập ngân hàng câu hỏi" wide onClose={()=>{if(!busy)setMode(null);}}><p className="modal-description">Chọn JSON, CSV UTF-8 hoặc Excel .xlsx để kiểm tra và xem trước. Excel đọc trang tính đầu tiên; dùng văn bản, không dùng công thức hay ô gộp. Chỉ khi xác nhận mới tạo câu hỏi chờ duyệt; một câu lỗi sẽ chặn cả tệp. Tệp tối đa 100 câu; JSON 200 KiB, Excel/CSV 256 KiB.</p><div className="transfer-file-actions"><button className="button secondary" disabled={busy} onClick={()=>saveFile(new Blob([JSON.stringify(sampleQuestionBank,null,2)+'\n'],{type:'application/json'}),'mau-cau-hoi.json')}><Download size={16}/>Mẫu JSON</button><button className="button secondary" disabled={busy} onClick={()=>saveFile(new Blob([sampleCsv()],{type:'text/csv;charset=utf-8'}),'mau-cau-hoi.csv')}>Mẫu CSV</button><button className="button secondary" disabled={busy} onClick={async()=>{try{saveFile(await apiBlob(`/courses/${courseId}/questions/import/template.xlsx`),'mau-cau-hoi.xlsx');}catch(e){setError(errorMessage(e));}}}>Mẫu Excel</button><label className={`button secondary ${busy?'transfer-disabled':''}`}><Upload size={16}/>{busy?'Đang xử lý…':'Chọn tệp câu hỏi'}<input ref={fileInput} className="sr-only" aria-label="Tệp câu hỏi JSON, Excel hoặc CSV" type="file" accept=".json,.csv,.xlsx,application/json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy} onChange={event=>{void load(event.target.files?.[0]);event.target.value='';}}/></label></div>
   {name&&<p className="muted transfer-filename">Tệp: {name}</p>}{error&&<ErrorNotice message={error}/>} {errors.length>0&&<div className="transfer-errors" role="alert"><strong>Chưa nhập câu hỏi nào. Hãy sửa tệp rồi chọn lại.</strong><ul>{errors.map((message,index)=><li key={index}>{message}</li>)}</ul><p>Hiển thị tối đa 30 lỗi, tối đa 5 lỗi mỗi câu.</p></div>}
   {notice&&<p className="info-notice">{notice}</p>}{preview&&<><p className="info-notice">Tệp hợp lệ: {preview.count} câu · {preview.mcq} trắc nghiệm · {preview.essay} tự luận. Chưa lưu vào lớp.</p>{preview.warnings.length>0&&<div className="transfer-errors"><strong>Lưu ý trước khi nhập</strong><ul>{preview.warnings.map((message,index)=><li key={index}>{message}</li>)}</ul></div>}<div className="transfer-preview" aria-label="Xem trước câu hỏi">{preview.bank.questions.map((q,index)=><article className="transfer-question" key={index}><div className="question-top"><Badge>Câu {index+1}</Badge><Badge>{q.type==='mcq'?'Trắc nghiệm':'Tự luận'}</Badge><Badge>{q.topic}</Badge></div><h3>{q.content}</h3>{q.type==='mcq'?<><ul>{optionsOf(q).map(([key,value])=><li key={key}><strong>{key}.</strong> {value}{key===q.correct_answer?' ✓ Đáp án đúng':''}</li>)}</ul>{q.explanation&&<p>Giải thích: {q.explanation}</p>}</>:<p>Tiêu chí chấm: {q.rubric}</p>}</article>)}</div><label className="transfer-confirm"><input type="checkbox" checked={ack} disabled={busy} onChange={event=>setAck(event.target.checked)}/>Tôi đã kiểm tra nội dung và muốn thêm {preview.count} câu chờ duyệt. Câu đang có trong lớp không bị sửa hoặc gộp.</label><div className="form-actions"><button className="button primary" disabled={busy||!ack} onClick={()=>void commit()}>{busy?'Đang nhập…':`Xác nhận nhập ${preview.count} câu`}</button></div></>}
  </Modal>}
 </>;
}

function sampleCsv(){
 const columns=['type','topic','content','option_A','option_B','option_C','option_D','correct_answer','rubric','explanation'];
 const rows=sampleQuestionBank.questions.map(q=>[q.type,q.topic,q.content,...['A','B','C','D'].map(k=>(q.options as Record<string,string>|undefined)?.[k]||''),q.correct_answer||'',q.rubric||'',q.explanation||'']);
 return '\uFEFF'+[columns,...rows].map(row=>row.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(',')).join('\r\n')+'\r\n';
}
