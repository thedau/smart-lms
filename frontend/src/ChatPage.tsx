import {useEffect,useRef,useState} from 'react';
import {ArrowRight,BookOpen,ChevronRight,FileText,LoaderCircle,Plus,RefreshCw,Send,Sparkles} from 'lucide-react';
import {api,enrolled,type Course,type Material} from './api';
import {Badge,datetime,Empty,ErrorNotice,errorMessage,go,Loading,PageHeading,useData,useSession} from './ui';
import {DocumentStudy} from './Study';
import {chatAttempt,chatLocation,chatUrl,mergeChatItems,type ChatAttempt} from './chat-state';
import './chat.css';

type Source={document_id:string;filename:string;chunk_index:number;content?:string};
type Message={id:string;role:'user'|'assistant';content:string;sources:Source[];provider?:string|null;created_at:string};
type ChatSession={id:string;title:string;updated_at:string;active:boolean};
type SessionsPage={items:ChatSession[];next_cursor:string|null};
type MessagesPage={items:Message[];next_cursor:string|null;active:boolean;session_id:string;course_id:string};
function navigate(courseId:string,sessionId?:string,replace=false){
 const target=chatUrl(courseId,sessionId);
 if(replace)window.location.replace('#'+target);else go(target);
}

export function AssistantPage({location}:{location:string}){
 const {user}=useSession(),state=useData<Course[]>('/courses'),route=chatLocation(location);
 const courses=(state.data||[]).filter(course=>user.role==='admin'||enrolled(course)||course.teacher_id===user.id);
 const courseId=route.courseId||courses[0]?.id;
 useEffect(()=>{
  if(!state.loading&&!route.invalid&&!route.courseId&&courses[0])navigate(courses[0].id,undefined,true);
 },[state.loading,route.courseId,route.invalid,courses[0]?.id]);
 return <>
  <PageHeading eyebrow="CÙNG KHÁM PHÁ, CÙNG HIỂU SÂU" title="Trợ lý học tập">Hỏi đáp từ tài liệu khóa học và tiếp tục những cuộc trò chuyện đã lưu.</PageHeading>
  {state.loading?<Loading/>:state.error?<ErrorNotice message={state.error} retry={state.reload}/>:!courses.length?<Empty title="Hãy bắt đầu với một khóa học" action={<button className="button primary" onClick={()=>go('/courses')}>Khám phá khóa học <ArrowRight size={16}/></button>}>Tham gia khóa học để hỏi đáp với tài liệu của lớp.</Empty>
   :route.invalid||!courses.some(course=>course.id===courseId)?<Empty title="Không mở được liên kết cuộc trò chuyện" action={<button className="button primary" onClick={()=>navigate(courses[0].id,'new')}>Chọn khóa học của bạn</button>}>Liên kết không hợp lệ hoặc bạn không còn quyền vào khóa học này.</Empty>
   :courseId&&<ChatWorkspace key={courseId} courses={courses} courseId={courseId} sessionId={route.sessionId}/>}
 </>;
}

function ChatWorkspace({courses,courseId,sessionId}:{courses:Course[];courseId:string;sessionId?:string}){
 const sessions=useData<SessionsPage>(`/courses/${courseId}/chat-sessions`);
 const [older,setOlder]=useState<ChatSession[]>([]),[cursor,setCursor]=useState<string|null>(null),[moreBusy,setMoreBusy]=useState(false),[moreError,setMoreError]=useState('');
 const controller=useRef<AbortController|null>(null);
 useEffect(()=>{controller.current?.abort();setOlder([]);setCursor(sessions.data?.next_cursor||null);setMoreError('');setMoreBusy(false);},[sessions.data]);
 useEffect(()=>()=>controller.current?.abort(),[]);
 useEffect(()=>{if(!sessionId&&sessions.data)navigate(courseId,sessions.data.items[0]?.id||'new',true);},[sessionId,sessions.data,courseId]);
 const items=mergeChatItems(sessions.data?.items||[],older);
 const loadMore=async()=>{
  if(!cursor||moreBusy)return;
  const request=new AbortController();controller.current=request;setMoreBusy(true);setMoreError('');
  try{const page=await api<SessionsPage>(`/courses/${courseId}/chat-sessions?before=${cursor}`,{signal:request.signal});if(!request.signal.aborted){setOlder(items=>mergeChatItems(items,page.items));setCursor(page.next_cursor);}}
  catch(error){if(!request.signal.aborted)setMoreError(errorMessage(error));}
  finally{if(!request.signal.aborted)setMoreBusy(false);}
 };
 return <div className="chat-layout">
  <aside className="chat-context panel">
   <span className="context-icon"><BookOpen size={23}/></span><span className="eyebrow">ĐANG HỌC CÙNG BẠN</span>
   <label className="field"><span>Chọn khóa học</span><select value={courseId} onChange={event=>navigate(event.target.value)}>{courses.map(course=><option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
   <button className="button secondary" onClick={()=>navigate(courseId,'new')}><Plus size={16}/>Cuộc trò chuyện mới</button>
   <div className="chat-history-heading"><h2>Lịch sử trò chuyện</h2><button className="icon-button" aria-label="Làm mới lịch sử" disabled={sessions.loading} onClick={sessions.reload}><RefreshCw size={16}/></button></div>
   {sessions.loading&&!sessions.data?<Loading text="Đang tải lịch sử…"/>:sessions.error?<ErrorNotice message={sessions.error} retry={sessions.reload}/>:!items.length?<p className="muted">Chưa có cuộc trò chuyện trong khóa học này.</p>:<div className="chat-session-list" aria-label="Lịch sử trò chuyện">{items.map(session=><button key={session.id} className="chat-session" aria-current={session.id===sessionId?'true':undefined} onClick={()=>navigate(courseId,session.id)}><strong>{session.title}</strong><small>{session.active?'Đang trả lời…':datetime(session.updated_at)}</small></button>)}</div>}
   {moreError&&<ErrorNotice message={moreError} retry={loadMore}/>}
   {cursor&&<button className="button secondary small" disabled={moreBusy} onClick={loadMore}>{moreBusy?'Đang tải…':'Xem lịch sử cũ hơn'}</button>}
   <p className="chat-history-note">Lịch sử chỉ dành cho tài khoản của bạn. Đổi khóa học hoặc rời trang không hủy tác vụ AI đã gửi.</p>
  </aside>
  {sessionId?<Conversation key={sessionId} courseId={courseId} sessionId={sessionId} onReply={id=>{sessions.reload();if(id!==sessionId)navigate(courseId,id,true);}}/>:<Loading text="Đang mở cuộc trò chuyện…"/>}
 </div>;
}

function Conversation({courseId,sessionId,onReply}:{courseId:string;sessionId:string;onReply:(id:string)=>void}){
 const isNew=sessionId==='new';
 const [messages,setMessages]=useState<Message[]>([]),[cursor,setCursor]=useState<string|null>(null),[loading,setLoading]=useState(!isNew),[historyError,setHistoryError]=useState('');
 const [input,setInput]=useState(''),[busy,setBusy]=useState(false),[active,setActive]=useState(false),[pending,setPending]=useState<string|null>(null),[chatError,setChatError]=useState(''),[version,setVersion]=useState(0),[moreBusy,setMoreBusy]=useState(false);
 const [reading,setReading]=useState<Material|null>(null),[sourceBusy,setSourceBusy]=useState(false),[sourceError,setSourceError]=useState('');
 const alive=useRef(true),sending=useRef(false),attempt=useRef<ChatAttempt|undefined>(undefined),postController=useRef<AbortController|null>(null),sourceController=useRef<AbortController|null>(null),moreController=useRef<AbortController|null>(null),loaded=useRef(false),bottom=useRef<HTMLDivElement>(null);
 const wasActive=useRef(false),replyCallback=useRef(onReply);replyCallback.current=onReply;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;postController.current?.abort();sourceController.current?.abort();moreController.current?.abort();};},[]);
 useEffect(()=>{
  if(isNew)return;
  const controller=new AbortController();let current=true,timer:ReturnType<typeof setTimeout>|undefined;
  const load=async()=>{
   try{
    const page=await api<MessagesPage>(`/ai/chat-sessions/${sessionId}/messages?course_id=${courseId}`,{signal:controller.signal});
    if(!current)return;
    if(page.course_id!==courseId||page.session_id!==sessionId)throw new Error('Lịch sử không thuộc cuộc trò chuyện đang mở.');
    setMessages(old=>mergeChatItems(old,page.items));if(!loaded.current){setCursor(page.next_cursor);loaded.current=true;}
    if(wasActive.current&&!page.active)replyCallback.current(sessionId);
    wasActive.current=page.active;setActive(page.active);setHistoryError('');setPending(null);setLoading(false);
    if(page.active)timer=setTimeout(load,2500);
   }catch(error){if(current){setHistoryError(errorMessage(error));setLoading(false);}}
  };
  void load();return()=>{current=false;controller.abort();clearTimeout(timer);};
 },[isNew,sessionId,courseId,version]);
 useEffect(()=>{bottom.current?.scrollIntoView({behavior:'smooth',block:'end'});},[messages[messages.length-1]?.id,pending,busy]);
 const send=async(value=input)=>{
  const question=value.trim();if(question.length<2||sending.current||active||loading||historyError)return;
  const request=chatAttempt(attempt.current,courseId,sessionId,question,()=>crypto.randomUUID());attempt.current=request;
  const controller=new AbortController();postController.current=controller;sending.current=true;setBusy(true);setChatError('');setInput('');setPending(question);
  try{
   const response=await api<{session_id:string}>('/ai/chat',{method:'POST',signal:controller.signal,body:JSON.stringify({course_id:courseId,message:question,request_id:request.requestId,...(!isNew?{session_id:sessionId}:{})})});
   if(!alive.current||controller.signal.aborted)return;
   attempt.current=undefined;onReply(response.session_id);if(!isNew)setVersion(value=>value+1);
  }catch(error){if(alive.current&&!controller.signal.aborted){setChatError(errorMessage(error));setInput(question);setPending(null);onReply(sessionId);if(!isNew)setVersion(value=>value+1);}}
  finally{sending.current=false;if(alive.current&&!controller.signal.aborted)setBusy(false);}
 };
 const loadOlder=async()=>{
  if(!cursor||moreBusy)return;
  const controller=new AbortController();moreController.current=controller;setMoreBusy(true);
  try{const page=await api<MessagesPage>(`/ai/chat-sessions/${sessionId}/messages?course_id=${courseId}&before=${cursor}`,{signal:controller.signal});if(alive.current&&!controller.signal.aborted){setMessages(old=>mergeChatItems(old,page.items,true));setCursor(page.next_cursor);}}
  catch(error){if(alive.current&&!controller.signal.aborted)setHistoryError(errorMessage(error));}
  finally{if(alive.current&&!controller.signal.aborted)setMoreBusy(false);}
 };
 const openSource=async(source:Source)=>{
  sourceController.current?.abort();const controller=new AbortController();sourceController.current=controller;setSourceBusy(true);setSourceError('');
  try{
   const documents=await api<Material[]>(`/courses/${courseId}/documents`,{signal:controller.signal});
   if(!alive.current||controller.signal.aborted)return;
   const document=documents.find(document=>document.id===source.document_id);
   if(!document)throw new Error('Tài liệu nguồn không còn trong khóa học này.');
   setReading(document);
  }catch(error){if(alive.current&&!controller.signal.aborted)setSourceError(errorMessage(error));}
  finally{if(alive.current&&!controller.signal.aborted)setSourceBusy(false);}
 };
 const locked=busy||active||loading||Boolean(historyError);
 return <section className="chat-panel">
  <div className="chat-header"><span className="assistant-logo small"><Sparkles size={20}/></span><div><strong>Trợ lý Smart LMS</strong><small>Hội thoại riêng theo tài liệu khóa học</small></div><Badge tone="teal">AI</Badge></div>
  <div className="chat-messages" aria-live="polite">
   {loading?<Loading text="Đang mở lịch sử…"/>:historyError?<ErrorNotice message={historyError} retry={()=>setVersion(value=>value+1)}/>:null}
   {cursor&&<button className="button secondary small chat-older" disabled={moreBusy} onClick={loadOlder}>{moreBusy?'Đang tải…':'Xem tin nhắn cũ hơn'}</button>}
   {!loading&&!historyError&&!messages.length&&!pending&&!active&&<div className="chat-welcome"><span className="chat-welcome-icon"><Sparkles size={34}/></span><h2>Hôm nay bạn muốn hiểu điều gì?</h2><p>Đặt câu hỏi từ tài liệu, rồi hỏi tiếp để làm rõ.</p><div className="prompt-suggestions">{['Khái niệm chính của tài liệu này là gì?','Giải thích một ví dụ thực tế trong tài liệu.'].map(text=><button key={text} disabled={locked} onClick={()=>send(text)}>{text}<ArrowRight size={16}/></button>)}</div></div>}
   {messages.map(message=><article className={`chat-message ${message.role}`} key={message.id}>
    {message.role==='assistant'&&<span className="message-avatar"><Sparkles size={18}/></span>}
    <div className="message-content"><span className="message-author">{message.role==='assistant'?'Trợ lý Smart LMS':'Bạn'}</span><div className="message-text">{message.content}</div>
     {message.sources?.length>0&&<div className="message-sources"><span className="mini-kicker">NGUỒN THAM KHẢO</span>{message.sources.map((source,index)=><details key={source.document_id+'-'+index}><summary><FileText size={14}/>{source.filename}<span>Đoạn {source.chunk_index+1}</span><ChevronRight size={13}/></summary><p>{source.content||'Mở tài liệu để đối chiếu nội dung gốc.'}</p><button className="button secondary small source-open" disabled={sourceBusy} onClick={()=>openSource(source)}><BookOpen size={14}/>Mở tài liệu {source.filename}</button></details>)}</div>}
     {message.provider==='demo'&&<small className="provider-note">Trích nội dung theo quy tắc để minh họa; chưa dùng mô hình AI thật.</small>}
    </div>
   </article>)}
   {pending&&<article className="chat-message user"><div className="message-content"><span className="message-author">Bạn</span><div className="message-text">{pending}</div></div></article>}
   {(busy||active)&&<div className="chat-thinking"><LoaderCircle className="spin" size={18}/>Đang tìm câu trả lời. Bạn có thể mở lại cuộc trò chuyện này sau.</div>}
   <div ref={bottom}/>
  </div>
  <div className="chat-compose">
   {sourceError&&<ErrorNotice message={sourceError}/>}{chatError&&<ErrorNotice message={chatError}/>}
   <form onSubmit={event=>{event.preventDefault();void send();}}>
    <textarea aria-label="Câu hỏi cho trợ lý" value={input} onChange={event=>setInput(event.target.value)} disabled={locked} rows={2} maxLength={2000} placeholder="Hỏi về tài liệu của khóa học…" onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();void send();}}}/>
    <button className="send-button" aria-label="Gửi câu hỏi" disabled={locked||input.trim().length<2}>{busy?<LoaderCircle className="spin" size={19}/>:<Send size={19}/>}</button>
   </form>
   <small>Enter để gửi · Shift + Enter xuống dòng · AI có thể sai, hãy kiểm tra tài liệu gốc.</small>
  </div>
  {reading&&<DocumentStudy key={reading.id} document={reading} onClose={()=>setReading(null)}/>}
 </section>;
}
