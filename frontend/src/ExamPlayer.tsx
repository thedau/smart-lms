import {useCallback,useEffect,useRef,useState} from 'react';
import {AlertCircle,ArrowLeft,ArrowRight,CheckCircle2,ClipboardCheck,Clock,LoaderCircle,RefreshCw,Send} from 'lucide-react';
import {api,hasSession,optionsOf,type Submission} from './api';
import {Badge,ErrorNotice,errorMessage,go,Modal,PageHeading,useSession} from './ui';
import {anchorExamClock,examAnswers,examDraftKey,examRemaining,examStorage,ExamDraftSaver,loadExamDraft,persistExamDraft,removeExamDraft,type DraftSnapshot,type ExamClock,type ExamDraftState} from './exam-state';
import './exam.css';

type OpenExam={submission:Submission;sentAt:number;receivedAt:number};
const finished=(s:Submission)=>Boolean(s.submitted_at||['submitted','graded'].includes(s.status||''));
function snapshot(s:Submission):DraftSnapshot{
 if(!Number.isSafeInteger(s.draft_version)||(s.draft_version??-1)<0)throw new Error('Máy chủ chưa hỗ trợ phiên bản lưu bài. Hãy tải lại sau khi cập nhật backend.');
 return {version:s.draft_version!,savedAt:s.draft_saved_at||null,answers:examAnswers((s.questions||[]).map(q=>q.question_id||q.id),s.draft_answers)};
}
const rows=(answers:Record<string,string>)=>Object.entries(answers).map(([question_id,answer_text])=>({question_id,answer_text}));

export function ExamPlayer({id}:{id:string}){
 const {user}=useSession(),[opened,setOpened]=useState<OpenExam|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const starting=useRef(false),request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 const start=async()=>{
  if(starting.current)return;starting.current=true;setBusy(true);setError('');
  const controller=new AbortController();request.current=controller;
  try{
   const sentAt=performance.now(),submission=await api<Submission>(`/exams/${id}/start`,{method:'POST',signal:controller.signal}),receivedAt=performance.now();
   if(controller.signal.aborted)return;
   if(finished(submission)){removeExamDraft(examStorage(),examDraftKey(user.id,submission.id));go(`/results/${submission.id}`);return;}
   snapshot(submission);anchorExamClock(submission.deadline_at!,submission.server_now!,sentAt,receivedAt);
   setOpened({submission,sentAt,receivedAt});
  }catch(e){if(!controller.signal.aborted)setError(errorMessage(e));}
  finally{starting.current=false;if(!controller.signal.aborted)setBusy(false);}
 };
 if(opened)return <ActiveExam key={opened.submission.id} opened={opened}/>;
 return <>
  <button className="back-link" onClick={()=>history.back()}><ArrowLeft size={16}/>Quay lại</button>
  <div className="exam-start panel"><span className="start-icon"><ClipboardCheck size={45}/></span><Badge tone="teal">SẴN SÀNG THỬ SỨC</Badge><h1>Một bước để hiểu mình hơn.</h1>
   <p>Thời gian bắt đầu khi bạn nhấn nút bên dưới và tiếp tục chạy khi rời trang. Khi hết hạn, máy chủ chấm bản đáp án đã lưu cuối cùng.</p>
   <div className="exam-start-note"><Clock size={20}/><span>Có thể mở lại bài đang làm. Kiểm tra trạng thái lưu để biết đáp án đã lên máy chủ chưa.</span></div>
   {error&&<ErrorNotice message={error}/>}<button className="button primary" disabled={busy} onClick={start}>{busy?<LoaderCircle className="spin" size={18}/>:<ArrowRight size={18}/>}Bắt đầu / tiếp tục làm bài</button>
  </div>
 </>;
}

function ActiveExam({opened}:{opened:OpenExam}){
 const {user}=useSession(),initial=opened.submission,questions=initial.questions||[],key=examDraftKey(user.id,initial.id);
 const [draft,setDraft]=useState<ExamDraftState>(()=>({...snapshot(initial),status:'saved',message:''}));
 const [clock,setClock]=useState<ExamClock>(()=>anchorExamClock(initial.deadline_at!,initial.server_now!,opened.sentAt,opened.receivedAt));
 const [remaining,setRemaining]=useState(()=>examRemaining(clock,performance.now())),[uncertain,setUncertain]=useState(false),[syncing,setSyncing]=useState(false),[submitting,setSubmitting]=useState(false),[confirm,setConfirm]=useState(false);
 const [error,setError]=useState(''),[syncError,setSyncError]=useState(''),[storageNotice,setStorageNotice]=useState('');
 const saver=useRef<ExamDraftSaver|null>(null),alive=useRef(false),checking=useRef<Promise<boolean>|null>(null),sending=useRef(false),syncController=useRef<AbortController|null>(null),postController=useRef<AbortController|null>(null);
 const zeroAttempted=useRef(false),lastZeroCheck=useRef(-Infinity);
 const finish=useCallback((s:Submission)=>{removeExamDraft(examStorage(),key);go(`/results/${s.id}`);},[key]);

 useEffect(()=>{
  alive.current=true;
  const controller=new ExamDraftSaver(snapshot(initial),async(answers,version)=>{
   return api<{draft_version:number;draft_saved_at:string}>(`/submissions/${initial.id}/answers`,{method:'PATCH',body:JSON.stringify({expected_version:version,answers:rows(answers)})});
  },state=>{
   if(saver.current!==controller||!alive.current||!hasSession())return;
   setDraft(state);
   if(!persistExamDraft(examStorage(),key,state))setStorageNotice('Trình duyệt không lưu được bản nháp trong tab. Giữ trang mở cho đến khi máy chủ xác nhận lưu.');
  });
  saver.current=controller;
  const cached=loadExamDraft(examStorage(),key,Object.keys(controller.state.answers));
  if(cached.notice)setStorageNotice(cached.notice);
  if(cached.draft){controller.restore(cached.draft.version,cached.draft.answers);if(controller.state.status==='saved')removeExamDraft(examStorage(),key);}
  return()=>{alive.current=false;controller.dispose();syncController.current?.abort();postController.current?.abort();};
 },[initial.id,key]);

 const sync=useCallback((requireFresh=false):Promise<boolean>=>{
  if(checking.current)return checking.current;
  const controller=saver.current;if(!controller||!alive.current)return Promise.resolve(false);
  if(requireFresh)setUncertain(true);setSyncing(true);
  const request=new AbortController();syncController.current=request;
  const operation=(async()=>{
   try{
    await controller.pending;if(!alive.current||request.signal.aborted)return false;
    const sentAt=performance.now(),s=await api<Submission>(`/submissions/${initial.id}`,{signal:request.signal}),receivedAt=performance.now();
    if(!alive.current||saver.current!==controller||request.signal.aborted)return false;
    if(finished(s)){finish(s);return false;}
    controller.reconcile(snapshot(s));
    const nextClock=anchorExamClock(s.deadline_at!,s.server_now!,sentAt,receivedAt);
    setClock(nextClock);setRemaining(examRemaining(nextClock,receivedAt));setUncertain(false);setSyncError('');zeroAttempted.current=false;
    return controller.state.status!=='conflict'&&controller.state.status!=='error';
   }catch(e){if(alive.current&&!request.signal.aborted)setSyncError(errorMessage(e));return false;}
   finally{if(alive.current&&!request.signal.aborted)setSyncing(false);}
  })();
  checking.current=operation;void operation.finally(()=>{if(checking.current===operation)checking.current=null;});return operation;
 },[initial.id,finish]);

 useEffect(()=>{
  if(draft.status!=='dirty'||syncing||submitting||uncertain||remaining===0)return;
  const timer=setTimeout(()=>{if(!checking.current&&!sending.current)void saver.current?.flush();},500);
  return()=>clearTimeout(timer);
 },[draft,syncing,submitting,uncertain,remaining===0]);
 useEffect(()=>{
  let previousMono=performance.now(),previousWall=Date.now();
  const timer=setInterval(()=>{
   const now=performance.now(),wall=Date.now();
   if(Math.abs((wall-previousWall)-(now-previousMono))>2000&&!checking.current&&!sending.current)void sync(true);
   previousMono=now;previousWall=wall;
   const left=examRemaining(clock,now);setRemaining(left);
   // A browser clock never submits answers: the server verifies expiry first.
   if(left===0&&!zeroAttempted.current&&now-lastZeroCheck.current>1500&&!sending.current){zeroAttempted.current=true;lastZeroCheck.current=now;void sync(true);}
  },250);
  return()=>clearInterval(timer);
 },[clock,sync]);
 useEffect(()=>{
  const resume=()=>{if(document.visibilityState==='visible'&&!sending.current)void sync(true);};
  const visibility=()=>{
   if(document.visibilityState==='visible'){resume();return;}
   // Save the last edit before background timer throttling, including an edit
   // queued behind an earlier save. The server still enforces the deadline.
   const controller=saver.current;
   if(controller&&!checking.current&&!sending.current)void(async()=>{
    await controller.pending;
    if(alive.current&&saver.current===controller&&controller.state.status==='dirty')await controller.flush();
   })();
   setUncertain(true);
  };
  const timer=setInterval(()=>{if(document.visibilityState==='visible'&&!sending.current)void sync();},60000);
  window.addEventListener('focus',resume);window.addEventListener('online',resume);document.addEventListener('visibilitychange',visibility);
  return()=>{clearInterval(timer);window.removeEventListener('focus',resume);window.removeEventListener('online',resume);document.removeEventListener('visibilitychange',visibility);};
 },[sync]);
 useEffect(()=>{
  const warn=(event:BeforeUnloadEvent)=>{if(saver.current?.dirty||sending.current){event.preventDefault();event.returnValue='';}};
  window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
 },[]);

 const retry=async()=>{if(await sync(true))await saver.current?.flush();};
 const submit=async()=>{
  const controller=saver.current;if(!controller||sending.current)return;
  sending.current=true;setSubmitting(true);setError('');setConfirm(false);
  try{
   if(!await sync(true))return;
   const request=new AbortController();postController.current=request;
   const result=await api<Submission>(`/submissions/${initial.id}/submit`,{method:'POST',signal:request.signal,body:JSON.stringify({expected_version:controller.state.version,answers:rows(controller.state.answers)})});
   if(alive.current&&!request.signal.aborted)finish(result);
  }catch(e){if(alive.current){setError(errorMessage(e));await sync(true);}}
  finally{sending.current=false;if(alive.current)setSubmitting(false);}
 };
 const answered=questions.filter(q=>draft.answers[q.question_id||q.id]?.trim()).length;
 const locked=submitting||uncertain||remaining===0||draft.status==='conflict';
 const titles={saved:'Đã lưu trên máy chủ',dirty:'Có thay đổi chưa lưu',saving:'Đang lưu đáp án…',error:'Chưa xác nhận được việc lưu',conflict:'Cần chọn bản đáp án'};
 return <>
  <PageHeading eyebrow="TẬP TRUNG VÀO TỪNG CÂU HỎI" title={initial.exam_title||'Bài kiểm tra'}>Đáp án được tự lưu khi có kết nối. Sau hạn, máy chủ chấm bản đã lưu cuối cùng.</PageHeading>
  {storageNotice&&<div className="info-notice exam-storage-notice"><AlertCircle size={18}/>{storageNotice}</div>}
  {error&&<ErrorNotice message={error}/>}
  <div className={`panel exam-save-status ${draft.status}`} role="status" aria-live="polite">
   {draft.status==='saving'?<LoaderCircle className="spin" size={21}/>:draft.status==='saved'?<CheckCircle2 size={21}/>:<AlertCircle size={21}/>}
   <div><strong>{titles[draft.status]}</strong><p>{draft.message|| (draft.savedAt?`Lần lưu đã xác nhận: ${new Date(draft.savedAt).toLocaleTimeString('vi-VN')}`:draft.status==='saved'?'Chưa có thay đổi cần lưu.':'Nội dung đang được giữ trên trang này; chờ máy chủ xác nhận lưu.')}</p>
    {draft.status==='conflict'&&<p>“Dùng bản máy chủ” thay nội dung trên trang. “Lưu bản trên trang này” thay bản máy chủ sau khi kiểm tra phiên bản.</p>}
   </div>
   {draft.status==='error'&&<button className="button secondary small" disabled={syncing||submitting||remaining===0} onClick={()=>void retry()}><RefreshCw size={15}/>Kiểm tra và thử lưu lại</button>}
   {draft.status==='conflict'&&<div className="exam-conflict-actions"><button className="button secondary small" disabled={syncing||submitting||remaining===0} onClick={()=>saver.current?.chooseRemote()}>Dùng bản máy chủ</button><button className="button primary small" disabled={syncing||submitting||uncertain||remaining===0} onClick={()=>saver.current?.keepLocal()}>Lưu bản trên trang này</button></div>}
  </div>
  <div className="exam-workspace"><div className="exam-question-list">{questions.map((q,index)=>{
   const qid=q.question_id||q.id;
   return <article className="question-card exam-question" id={`question-${index}`} key={qid}><div className="question-top"><span className="question-counter">CÂU {String(index+1).padStart(2,'0')}</span><Badge>{q.type==='mcq'?'Trắc nghiệm':'Tự luận'}</Badge><span className="question-topic">{q.points??1} điểm</span></div><h3>{q.content}</h3>
    {q.type==='mcq'?<fieldset className="answer-options" disabled={locked}><legend className="sr-only">Chọn đáp án cho câu {index+1}</legend>{optionsOf(q).map(([letter,text])=><label key={letter} className={draft.answers[qid]===letter?'selected':''}><input type="radio" name={qid} value={letter} checked={draft.answers[qid]===letter} onChange={()=>saver.current?.edit(qid,letter)}/><span className="option-letter">{letter}</span><span>{text}</span>{draft.answers[qid]===letter&&<CheckCircle2 size={18}/>}</label>)}</fieldset>
     :<textarea aria-label={`Câu trả lời tự luận ${index+1}`} rows={7} maxLength={20000} value={draft.answers[qid]||''} onChange={event=>saver.current?.edit(qid,event.target.value)} disabled={locked} placeholder="Trình bày câu trả lời của bạn…"/>}
   </article>;
  })}</div>
   <aside className="exam-sidebar"><div className="panel timer-panel"><span className="eyebrow">THỜI GIAN CÒN LẠI</span><div className={`timer ${remaining<300?'urgent':''}`}><Clock size={25}/>{`${String(Math.floor(remaining/60)).padStart(2,'0')}:${String(remaining%60).padStart(2,'0')}`}</div>
    <div className="exam-clock-note"><span>{syncing?'Đang kiểm tra giờ máy chủ…':uncertain?'Chưa xác nhận lại thời gian':'Theo thời gian máy chủ'}</span><button className="text-button" disabled={syncing||submitting} onClick={()=>void sync(true)}>{remaining===0?'Kiểm tra trạng thái bài':'Đồng bộ lại'}</button></div>
    {syncError&&<ErrorNotice message={syncError} retry={()=>void sync(true)}/>}
    {remaining===0&&<p className="exam-expiry-note">Đồng hồ đã về 0. Đang chờ máy chủ xác nhận kết quả; chỉ đáp án được máy chủ nhận trước hạn mới được chấm.</p>}
    <div className="exam-progress"><span>Đã trả lời</span><strong>{answered}/{questions.length}</strong></div><div className="progress-track"><span style={{width:`${questions.length?answered/questions.length*100:0}%`}}/></div>
    <div className="question-map">{questions.map((q,index)=><button key={q.id} className={draft.answers[q.question_id||q.id]?.trim()?'answered':''} onClick={()=>document.getElementById(`question-${index}`)?.scrollIntoView({behavior:'smooth',block:'center'})}>{index+1}</button>)}</div>
    <button className="button primary" disabled={locked||syncing} onClick={()=>setConfirm(true)}><Send size={16}/>{submitting?'Đang xác nhận nộp bài…':'Nộp bài kiểm tra'}</button><p className="muted">Sau khi nộp, bạn không thể sửa bài.</p>
   </div></aside>
  </div>
  {confirm&&<Modal title="Nộp bài kiểm tra?" onClose={()=>setConfirm(false)}><p className="modal-description">Bạn đã trả lời {answered}/{questions.length} câu.{answered<questions.length?' Những câu còn trống sẽ được nộp với câu trả lời rỗng.':''} Hệ thống sẽ kiểm tra bản máy chủ trước khi nộp.</p><div className="form-actions"><button className="button secondary" onClick={()=>setConfirm(false)}>Kiểm tra lại</button><button className="button primary" onClick={()=>void submit()}><Send size={17}/>Xác nhận nộp bài</button></div></Modal>}
 </>;
}
