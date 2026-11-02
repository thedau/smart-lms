import { lazy, Suspense, useEffect, useState } from 'react';
import { BookOpen, Check, LoaderCircle, RefreshCw, Sparkles } from 'lucide-react';
import { api, optionsOf, post, type Job, type Material, type Question } from './api';
import { Badge, Empty, ErrorNotice, errorMessage, Field, Form, Loading, Modal, useData, useSession } from './ui';
import './study.css';
import './learning.css';
const PdfPreview=lazy(()=>import('./PdfPreview'));

export function DocumentStudy({ document, onClose }: { document: Material; onClose: () => void }) {
 const isPdf=/\.pdf$/i.test(document.filename),[view,setView]=useState(isPdf?'pdf':'text');
 return <Modal title={document.filename} wide className="document-reader-modal" onClose={onClose}>
  {isPdf&&<div className="reader-tabs" role="tablist" aria-label="Cách đọc tài liệu"><button role="tab" aria-selected={view==='pdf'} onClick={()=>setView('pdf')}>PDF gốc</button><button role="tab" aria-selected={view==='text'} onClick={()=>setView('text')}>Nội dung chữ</button></div>}
  <div role="tabpanel">{view==='pdf'?<Suspense fallback={<Loading text="Đang tải trình xem PDF…"/>}><PdfPreview key={document.id} documentId={document.id} filename={document.filename}/></Suspense>:<DocumentText documentId={document.id}/>}</div>
 </Modal>;
}
function DocumentText({documentId}:{documentId:string}){
 const {data,loading,error,reload}=useData<{text:string}>(`/documents/${documentId}/study`);
 return <><p className="modal-description">Văn bản trích xuất để đọc và ôn tập. Hình ảnh và bảng đầy đủ có trong PDF gốc.</p>{loading?<Loading text="Đang mở nội dung tài liệu…"/>:error?<ErrorNotice message={error} retry={reload}/>:<article className="study-reader" aria-label="Nội dung tài liệu">{data?.text||'Tài liệu chưa có nội dung chữ.'}</article>}</>;
}

type PracticeResult = {is_practice:boolean;provider:string;document:{id:string;filename:string};questions:Question[]};
export function StudentPractice({courseId, initialDocumentId=''}:{courseId:string;initialDocumentId?:string}) {
 const {user} = useSession();
 const cacheKey = `lms_practice_${user.id}_${courseId}`;
 const {data:documents,loading,error,reload} = useData<Material[]>(`/courses/${courseId}/documents`);
 const ready = documents?.filter(d=>d.status==='ready') || [];
 const [documentId,setDocumentId] = useState(initialDocumentId);
 const [jobId,setJobId] = useState(()=>sessionStorage.getItem(cacheKey)||'');
 const [job,setJob] = useState<Job|null>(null), [pollError,setPollError] = useState(''), [retry,setRetry] = useState(0);
 const [answers,setAnswers] = useState<Record<string,string>>({}), [checked,setChecked] = useState(false);
 const [reading,setReading] = useState<Material|null>(null);

 useEffect(()=>{if(ready.length&&!ready.some(d=>d.id===documentId))setDocumentId(ready[0].id);},[documents,documentId]);
 useEffect(()=>{
  if(!jobId)return;
  let active=true, timer:ReturnType<typeof setTimeout>|undefined;
  setPollError('');
  const poll=async()=>{
   try {
    const next=await api<Job>(`/ai/jobs/${jobId}`);
    if(!active)return;
    setJob(next);
    if(!['done','failed'].includes(next.status))timer=setTimeout(poll,2000);
   } catch(e){if(active)setPollError(errorMessage(e));}
  };
  void poll();
  return()=>{active=false;if(timer)clearTimeout(timer);};
 },[jobId,retry]);

 const waiting=Boolean(jobId&&(!job||!['done','failed'].includes(job.status)));
 const result=job?.status==='done' ? job.result as PracticeResult|undefined : undefined;
 const questions=result?.is_practice ? result.questions : [];
 const answered=questions.filter(q=>answers[q.id]).length;
 const score=questions.filter(q=>answers[q.id]===q.correct_answer).length;
 const selected=ready.find(d=>d.id===documentId);
 const clear=()=>{setJobId('');setJob(null);setPollError('');setAnswers({});setChecked(false);sessionStorage.removeItem(cacheKey);};

 return <div className="practice-space">
  <div className="section-heading"><div><h2>Ôn tập cùng AI</h2><p>Đọc tài liệu, tự tạo câu hỏi và kiểm tra mức độ hiểu bài của bạn.</p></div><Badge tone="teal">TỰ LUYỆN</Badge></div>
  <div className="practice-intro"><Sparkles size={23}/><p>Câu hỏi được tạo từ tài liệu giảng viên đã đăng. Kết quả dùng để tự ôn tập, không tính vào điểm môn học. Hãy đối chiếu đáp án AI với tài liệu gốc.</p></div>
  {loading ? <Loading/> : error ? <ErrorNotice message={error} retry={reload}/> : !ready.length ?
   <Empty title="Đợi tài liệu của giảng viên" action={<button className="button secondary" onClick={reload}><RefreshCw size={17}/>Kiểm tra lại</button>}>Bạn có thể tạo câu hỏi khi khóa học có tài liệu ở trạng thái Sẵn sàng.</Empty> :
   <div className="panel practice-setup"><Form onSubmit={async d=>{
    const created=await post<{job_id:string}>('/ai/practice-jobs',{course_id:courseId,document_id:documentId,count:Number(d.get('count')),topic:d.get('topic')||'Tổng quan'});
    setJob({status:'pending'});setPollError('');setAnswers({});setChecked(false);setJobId(created.job_id);sessionStorage.setItem(cacheKey,created.job_id);
   }}>{busy=><>
    <Field label="Tài liệu ôn tập"><select value={documentId} disabled={busy||waiting} onChange={e=>{clear();setDocumentId(e.target.value);}}>{ready.map(d=><option key={d.id} value={d.id}>{d.filename}</option>)}</select></Field>
    <div className="form-grid"><Field label="Số câu hỏi"><select name="count" disabled={busy||waiting} defaultValue="5"><option value="3">3 câu · Khởi động</option><option value="5">5 câu · Củng cố</option><option value="10">10 câu · Ôn tập</option></select></Field>
    <Field label="Chủ đề muốn ôn" hint="Để trống để ôn tổng quan tài liệu."><input name="topic" maxLength={120} disabled={busy||waiting} placeholder="Ví dụ: IaaS, PaaS và SaaS"/></Field></div>
    <div className="form-actions practice-actions">{selected&&<button type="button" className="button secondary" onClick={()=>setReading(selected)}><BookOpen size={17}/>Đọc tài liệu</button>}
    <button type="submit" className="button primary" disabled={busy||waiting||!selected}>{busy||waiting?<LoaderCircle className="spin" size={17}/>:<Sparkles size={17}/>}Tạo câu hỏi ôn tập</button></div>
   </>}</Form></div>}
  {pollError&&<ErrorNotice message={pollError} retry={()=>setRetry(n=>n+1)}/>}
  {waiting&&!pollError&&<Loading text="AI đang đọc tài liệu và tạo câu hỏi. Bạn có thể quay lại mục này sau…"/>}
  {job?.status==='failed'&&<ErrorNotice message={job.error||'Chưa tạo được câu hỏi. Hãy thử lại sau.'}/>}
  {questions.length>0&&<section className="practice-questions" aria-label="Bộ câu hỏi ôn tập">
   <div className="section-heading"><div><h2>{checked?'Kết quả tự luyện':'Đến lượt bạn thử sức'}</h2><p>Nguồn: {result?.document.filename}</p></div><Badge>{checked?`${score}/${questions.length} câu đúng`:`${answered}/${questions.length} câu đã chọn`}</Badge></div>
   {result?.provider==='demo'&&<p className="info-notice">Câu hỏi hiện tạo theo quy tắc, chưa dùng mô hình AI thật.</p>}
   {questions.map((q,index)=><fieldset className="practice-question panel" key={q.id}>
    <legend><span>Câu {index+1}</span>{q.content}</legend>
    <div className="practice-options">{optionsOf(q).map(([key,text])=>{
     const correct=checked&&key===q.correct_answer, wrong=checked&&answers[q.id]===key&&!correct;
     return <label className={`practice-option ${correct?'correct':wrong?'incorrect':''}`} key={key}>
      <input type="radio" name={q.id} value={key} checked={answers[q.id]===key} disabled={checked} onChange={()=>setAnswers(old=>({...old,[q.id]:key}))}/>
      <span className="practice-letter">{key}</span><span>{text}</span>{correct&&<Check size={18} aria-label="Đáp án đúng"/>}
     </label>;
    })}</div>
    {checked&&<div className="practice-explanation"><strong>{answers[q.id]===q.correct_answer?'Bạn đã trả lời đúng.':`Đáp án đúng: ${q.correct_answer}.`}</strong><p>{q.explanation||'Hãy đọc lại tài liệu nguồn để đối chiếu nội dung.'}</p></div>}
   </fieldset>)}
   <div className="practice-bottom"><p>{checked?'Bạn có thể làm lại hoặc tạo một bộ câu hỏi mới ở phía trên.':'Chọn đáp án cho tất cả câu hỏi trước khi xem kết quả.'}</p>
    {checked?<button className="button secondary" onClick={()=>{setAnswers({});setChecked(false);}}><RefreshCw size={17}/>Làm lại bộ này</button>:
     <button className="button primary" disabled={answered!==questions.length} onClick={()=>setChecked(true)}><Check size={17}/>Kiểm tra đáp án</button>}
   </div>
  </section>}
  {reading&&<DocumentStudy document={reading} onClose={()=>setReading(null)}/>}
 </div>;
}
