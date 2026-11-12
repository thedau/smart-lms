import {ActionsMenu,CourseNavigation} from './Navigation';
import {CopyCourseButton,ExtensionsButton} from './CourseTools';
import './teaching.css';
import {Assignments} from './Assignments';
import {WeightedGrades} from './WeightedGrades';
import {Discussions} from './Discussions';
import {Appeals} from './Appeals';
import {ReviewPolicy} from './ReviewPolicy';
import {ArchiveCourse,ExamPublication} from './Readiness';
import { useEffect, useState } from 'react';
import { chooseLesson, clearCourseBookmark, courseLocation, courseUrl, learningStorage, readCourseBookmark, resumeCourseUrl, saveCourseBookmark } from './learning-state';
import './learning.css';
import {Gradebook} from './Gradebook';
import {Announcements} from './Announcements';
import {CourseAccess} from './StudyAccess';
import {PersonalNotes,WrongBook} from './PersonalStudy';
import {QuestionTransfer} from './QuestionTransfer';
import {CourseProgress} from './CourseProgress';
import {ExamBuilder} from './ExamBuilder';
import { DocumentStudy, StudentPractice } from './Study';
import { LessonEditor, QuestionEditor } from './ContentEditors';
import { ArrowLeft, ArrowRight, Bell, BookOpen, Check, ChevronDown, ChevronRight, ClipboardCheck, Clock, Cloud, Download, FileText, Layers, LoaderCircle, MoreHorizontal, Pencil, Plus, RefreshCw, Sparkles, Trash2, Upload, Users } from 'lucide-react';
import { api, enrolled, optionsOf, patch, post, put, remove, type Course, type Exam, type Job, type Lesson, type Material, type Question } from './api';
import { Badge, datetime, Empty, ErrorNotice, errorMessage, Field, Form, go, Loading, Modal, PageHeading, SubmitButton, useData, useSession, useToast } from './ui';

export function CourseCard({course,index=0,compact=false}:{course:Course;index?:number;compact?:boolean}) {
  const {user}=useSession(); const icons=[Cloud,Layers,BookOpen],Icon=icons[index%icons.length];
  return <a className={`course-card ${compact?'compact':''}`} href={`#${user.role==='student'&&enrolled(course)?resumeCourseUrl(learningStorage(),user.id,course.id):courseUrl(course.id)}`}><div className={`course-cover cover-${index%4}`}><div className="cover-orbit"/><div className="cover-orbit second"/><span className="cover-icon"><Icon size={compact?31:45}/></span><span className="cover-code">LEARN / {String(index+1).padStart(2,'0')}</span>{(enrolled(course)||course.visibility==='private') && <span className="cover-tag"><Check size={12}/> {enrolled(course)?'Đã tham gia':'Lớp riêng'}</span>}</div><div className="course-card-body"><div className="course-card-meta"><span>{course.teacher_name || course.teacher?.full_name || 'Smart LMS'}</span><MoreHorizontal size={17}/></div><h3>{course.title}</h3>{course.archived_at&&<Badge tone="orange">Đã lưu trữ</Badge>}<p>{course.description || 'Khám phá kiến thức và thực hành qua từng bài giảng.'}</p><div className="course-facts"><span><BookOpen size={14}/>{course.lesson_count??0} bài giảng</span><span><Users size={14}/>{course.student_count??0} sinh viên</span></div>{user.role==='student'&&enrolled(course)&&<div><small>Đã học {course.completed_lessons??0}/{course.lesson_count??0} bài</small><div className="progress-track"><span style={{width:`${course.lesson_count?100*(course.completed_lessons??0)/course.lesson_count:0}%`}}/></div></div>}<div className="course-card-footer">{user.role==='student'&&enrolled(course)&&Boolean(course.unread_announcements)&&<span className="course-announcement-count"><Bell size={14}/> {course.unread_announcements} chưa đọc</span>}<span>{(user.role==='admin'||user.role==='teacher'&&course.teacher_id===user.id) ? 'Quản lý khóa học' : enrolled(course) ? 'Tiếp tục học' : 'Khám phá khóa học'}</span><ArrowRight size={18}/></div></div></a>;
}
export function CourseEditor({course,onSaved,onClose}:{course?:Course;onSaved:()=>void;onClose:()=>void}) {
  return <Modal title={course?'Chỉnh sửa khóa học':'Tạo khóa học mới'} onClose={onClose}><Form onSubmit={async d=>{const body={title:d.get('title'),description:d.get('description'),...(!course?{visibility:d.get('visibility')}: {})};if(course)await put(`/courses/${course.id}`,body);else await post('/courses',body);onSaved();}}>{busy=><><Field label="Tên khóa học"><input name="title" defaultValue={course?.title} required minLength={3} maxLength={200} placeholder="Ví dụ: Nhập môn Điện toán đám mây"/></Field><Field label="Giới thiệu khóa học"><textarea name="description" defaultValue={course?.description} required rows={5} maxLength={5000} placeholder="Sinh viên sẽ học được gì từ khóa học này?"/></Field>{!course&&<Field label="Chế độ lớp"><select name="visibility" defaultValue="public"><option value="public">Công khai — xuất hiện trong danh mục</option><option value="private">Riêng tư — tham gia bằng mã mời</option></select></Field>}<div className="form-actions"><button type="button" className="button secondary" onClick={onClose}>Hủy</button><SubmitButton busy={busy}>{course?'Lưu thay đổi':'Tạo khóa học'}</SubmitButton></div></>}</Form></Modal>;
}
export function CourseDetail({id,location}:{id:string;location:string}) {
  const {user}=useSession(),toast=useToast(),{data:course,loading,error,reload}=useData<Course>(`/courses/${id}`);
  const [edit,setEdit]=useState(false),[busy,setBusy]=useState(false),[practiceDocument,setPracticeDocument]=useState('');
  const requested=courseLocation(location);
  if(loading&&!course)return <Loading/>;
  if(error)return <ErrorNotice message={error} retry={reload}/>;
  if(!course)return null;
  const manage=user.role==='admin'||user.role==='teacher'&&course.teacher_id===user.id,canAccess=manage||enrolled(course);
  const tabs=[{id:'announcements',label:`Thông báo lớp${user.role==='student'&&course.unread_announcements?` (${course.unread_announcements})`:''}`,icon:Bell},{id:'lessons',label:'Bài giảng',icon:BookOpen},{id:'documents',label:'Tài liệu',icon:FileText},{id:'exams',label:'Bài kiểm tra',icon:ClipboardCheck},{id:'assignments',label:'Bài tập',icon:FileText},{id:'final-grades',label:'Điểm tổng kết',icon:Check},{id:'discussions',label:'Hỏi đáp bài giảng',icon:Users},{id:'appeals',label:'Xem lại điểm',icon:Pencil},...(user.role==='student'?[{id:'notes',label:'Ghi chú của tôi',icon:Pencil},{id:'wrong',label:'Sổ câu sai',icon:Check},{id:'practice',label:'Ôn tập AI',icon:Sparkles}]:[]),...(manage?[{id:'questions',label:'Ngân hàng câu hỏi',icon:Layers},{id:'members',label:'Thành viên & quyền vào lớp',icon:Users},{id:'progress',label:'Tiến độ học tập',icon:BookOpen},{id:'submissions',label:'Bảng điểm & chấm bài',icon:Check}]:[])];
  const tab=tabs.some(item=>item.id===requested.tab)?requested.tab:'lessons';
  const selectTab=(tabId:string)=>go(courseUrl(id,{tab:tabId}),{preserveScroll:true});
  const changeEnrollment=async()=>{if(enrolled(course)&&!confirm('Hủy đăng ký khóa học? Bạn sẽ mất quyền truy cập bài giảng và tài liệu.'))return;setBusy(true);try{if(enrolled(course))await remove(`/courses/${id}/enroll`);else await post(`/courses/${id}/enroll`);if(enrolled(course)&&course.visibility==='private')go('/my-courses');else reload();toast(enrolled(course)?'Đã hủy đăng ký khóa học.':'Đăng ký thành công. Chúc bạn học tốt!');}catch(e){toast(errorMessage(e),true);}finally{setBusy(false);}};
  const deleteCourse=async()=>{if(!confirm('Xóa khóa học cùng nội dung liên quan? Thao tác này không thể hoàn tác.'))return;try{await remove(`/courses/${id}`);toast('Đã xóa khóa học.');go('/my-courses');}catch(e){toast(errorMessage(e),true);}};
  return <>
    <button className="back-link" onClick={()=>go('/my-courses')}><ArrowLeft size={16}/> Quay lại khóa học</button>
    <div className="course-detail-hero"><div><Badge tone="teal">{course.visibility==='private'?'LỚP RIÊNG':'KHÔNG GIAN KIẾN THỨC'}</Badge><h1>{course.title}</h1><p>{course.description}</p><div className="course-detail-facts"><span><span className="avatar small">{(course.teacher_name||'G')[0]}</span>{course.teacher_name||'Giảng viên'}</span><span><BookOpen size={16}/>{course.lesson_count??0} bài giảng</span><span><Users size={16}/>{course.student_count??0} sinh viên</span></div></div>
      <div className="course-detail-actions">{manage?<><button className="button secondary" onClick={()=>setEdit(true)}><Pencil size={16}/> Chỉnh sửa</button><ActionsMenu><CopyCourseButton key={course.id} course={course}/><ArchiveCourse course={course} onChanged={reload}/><button className="button secondary danger" onClick={deleteCourse}><Trash2 size={18}/>Xóa khóa học</button></ActionsMenu></>:user.role==='student'&&<button className={`button ${enrolled(course)?'secondary':'primary'}`} disabled={busy||(!enrolled(course)&&course.enrollment_open===false)} onClick={changeEnrollment}>{enrolled(course)?'Hủy đăng ký':course.enrollment_open===false?'Đã đóng đăng ký':'Đăng ký học'}<ArrowRight size={17}/></button>}</div>
    </div>
    {course.archived_at&&<p className="info-notice">Khóa học đã lưu trữ. Nội dung, điểm và ghi chú vẫn được giữ. Lượt làm bài mới và đăng ký đã đóng.</p>}
    {canAccess?<>
      <div className="course-workspace"><CourseNavigation tabs={tabs} selected={tab} onSelect={selectTab} courseId={id}/>
      <div className="course-panel" role="tabpanel" id={`course-panel-${id}`} aria-labelledby={`course-tab-${id}-${tab}`} tabIndex={0}>
        {tab==='assignments'?<Assignments key={id} courseId={id} manage={manage} location={location}/>:tab==='final-grades'?<WeightedGrades key={id} courseId={id}/>:tab==='discussions'?<Discussions key={id} courseId={id} manage={manage} location={location}/>:tab==='appeals'?<Appeals key={id} courseId={id} location={location}/>:tab==='announcements'?<Announcements key={id} courseId={id} manage={manage} onChanged={reload}/>:tab==='lessons'?<Lessons courseId={id} manage={manage} requestedId={requested.lessonId} onSelect={lessonId=>go(courseUrl(id,{tab:'lessons',lessonId}))}/>
          :tab==='documents'?<Documents courseId={id} manage={manage} documentId={requested.documentId} onDocumentChange={documentId=>go(courseUrl(id,{tab:'documents',documentId}))} onPractice={user.role==='student'?documentId=>{setPracticeDocument(documentId);selectTab('practice');}:undefined}/>
          :tab==='practice'?<StudentPractice key={id+practiceDocument} courseId={id} initialDocumentId={practiceDocument}/>
          :tab==='notes'?<PersonalNotes key={id} courseId={id}/>:tab==='wrong'?<WrongBook key={id} courseId={id}/>:tab==='progress'?<CourseProgress key={id} courseId={id} location={location}/>:tab==='members'?<CourseAccess key={id} courseId={id} onChanged={reload}/>:tab==='questions'?<Questions courseId={id}/>:tab==='exams'?<Exams courseId={id} manage={manage} archived={Boolean(course.archived_at)}/>:<Gradebook key={id} courseId={id}/>}
      </div></div>
    </>:<div className="panel"><Empty title="Một hành trình kiến thức đang chờ bạn" action={user.role==='student'?<button className="button primary" onClick={changeEnrollment} disabled={busy||course.enrollment_open===false}>{course.enrollment_open===false?'Đã đóng đăng ký':'Đăng ký khóa học'} <ArrowRight size={17}/></button>:undefined}>Đăng ký để xem bài giảng, tải tài liệu và tham gia các bài kiểm tra.</Empty></div>}
    {edit&&<CourseEditor course={course} onClose={()=>setEdit(false)} onSaved={()=>{setEdit(false);reload();toast('Đã lưu khóa học.');}}/>}
  </>;
}

function Lessons({courseId,manage,requestedId,onSelect}:{courseId:string;manage:boolean;requestedId?:string;onSelect:(id:string)=>void}) {
  const {user}=useSession(),{data,loading,error,reload}=useData<Lesson[]>(`/courses/${courseId}/lessons`);
  const [editor,setEditor]=useState<Lesson|null|false>(false),[expanded,setExpanded]=useState<string|null>(null),[storageError,setStorageError]=useState(false),toast=useToast();
  useEffect(()=>{
    if(!data)return;
    const remembered=readCourseBookmark(learningStorage(),user.id,courseId);
    const selected=chooseLesson(data,requestedId,remembered?.tab==='lessons'?remembered.lessonId:undefined);
    const next=requestedId||!manage?selected?.id||null:null;
    setExpanded(next);
    if(next&&!manage)setStorageError(!saveCourseBookmark(learningStorage(),user.id,courseId,{tab:'lessons',lessonId:next}));
  },[data,requestedId,manage,user.id,courseId]);
  useEffect(()=>{
    if(!expanded||!requestedId||loading)return;
    const frame=requestAnimationFrame(()=>document.getElementById(`lesson-${expanded}`)?.scrollIntoView({behavior:'smooth',block:'start'}));
    return()=>cancelAnimationFrame(frame);
  },[expanded,requestedId,loading]);
  const open=(lessonId:string)=>{
    if(expanded===lessonId){setExpanded(null);return;}
    setExpanded(lessonId);
    if(!manage)setStorageError(!saveCourseBookmark(learningStorage(),user.id,courseId,{tab:'lessons',lessonId}));
    onSelect(lessonId);
  };
  const complete=async(id:string)=>{try{await post(`/lessons/${id}/complete`);reload();toast('Đã ghi nhận hoàn thành bài giảng.');}catch(e){toast(errorMessage(e),true);}};
  const deleteLesson=async(id:string)=>{if(!confirm('Xóa bài giảng này?'))return;try{await remove(`/lessons/${id}`);reload();toast('Đã xóa bài giảng.');}catch(e){toast(errorMessage(e),true);}};
  const missing=requestedId&&!loading&&data&&!data.some(lesson=>lesson.id===requestedId);
  return <>
    <div className="section-heading"><div><h2>Nội dung khóa học</h2><p>Đi từng bước, hiểu từng chủ đề.</p></div>{manage&&<button className="button primary" disabled={loading} onClick={()=>setEditor(null)}><Plus size={17}/>Thêm bài giảng</button>}</div>
    {missing&&<p className="info-notice">Bài giảng trong liên kết không còn ở khóa học này. Bạn có thể tiếp tục với bài hiện có bên dưới.</p>}
    {storageError&&<p className="info-notice">Trình duyệt chưa lưu được vị trí học. Bạn có thể dùng đường dẫn hiện tại để mở lại bài.</p>}
    {loading?<Loading/>:error?<ErrorNotice message={error} retry={reload}/>:!data?.length?<Empty title="Bài giảng đang được chuẩn bị">{manage?'Thêm bài giảng đầu tiên cho khóa học.':'Quay lại sau để khám phá nội dung mới.'}</Empty>:<div className="lesson-list">{data.map((lesson,i)=><article id={`lesson-${lesson.id}`} className={`lesson-item ${expanded===lesson.id?'expanded':''}`} key={lesson.id}>
      <div className="lesson-top"><button className="lesson-toggle" onClick={()=>open(lesson.id)} aria-expanded={expanded===lesson.id}><span className="lesson-number">{String(i+1).padStart(2,'0')}</span><span><small>{lesson.topic||'BÀI GIẢNG'}</small><h3>{lesson.title}</h3></span><ChevronDown className={expanded===lesson.id?'rotated':''} size={20}/></button>
        {manage&&<div className="row-actions"><button className="icon-button" aria-label={`Sửa ${lesson.title}`} onClick={()=>setEditor(lesson)}><Pencil size={16}/></button><button className="icon-button danger" aria-label={`Xóa ${lesson.title}`} onClick={()=>deleteLesson(lesson.id)}><Trash2 size={16}/></button></div>}
      </div>
      {expanded===lesson.id&&<div className="lesson-content">{lesson.content.split('\n').map((line,n)=><p key={n}>{line||'\u00A0'}</p>)}<button className="button secondary" onClick={()=>go(`/courses/${courseId}?tab=discussions&lesson=${lesson.id}`)}>Hỏi đáp về bài này</button>{!manage&&<button className="button secondary" disabled={lesson.completed} onClick={()=>complete(lesson.id)}><Check size={16}/>{lesson.completed?'Đã hoàn thành':'Đánh dấu hoàn thành'}</button>}</div>}
    </article>)}</div>}
    {editor!==false&&<LessonEditor key={editor?.id||'new'} courseId={courseId} lesson={editor||undefined} order={(data?.length||0)+1} onClose={()=>setEditor(false)} onSaved={()=>{setEditor(false);reload();toast('Đã lưu bài giảng.');}}/>}
  </>;
}

function Documents({courseId,manage,documentId,onDocumentChange,onPractice}:{courseId:string;manage:boolean;documentId?:string;onDocumentChange:(id?:string)=>void;onPractice?:(id:string)=>void}) {
  const {user}=useSession(),{data,loading,error,reload}=useData<Material[]>(`/courses/${courseId}/documents`);
  const [uploading,setUploading]=useState(false),[retrying,setRetrying]=useState(''),[storageError,setStorageError]=useState(false),toast=useToast();
  const reading=data?.find(document=>document.id===documentId);
  useEffect(()=>{if(!data?.some(d=>['uploaded','processing'].includes(d.status)))return;const t=setInterval(reload,2500);return()=>clearInterval(t);},[data]);
  useEffect(()=>{
    if(reading&&!manage)setStorageError(!saveCourseBookmark(learningStorage(),user.id,courseId,{tab:'documents',documentId:reading.id}));
    if(documentId&&data&&!loading&&!reading){
      const remembered=readCourseBookmark(learningStorage(),user.id,courseId);
      if(remembered?.tab==='documents'&&remembered.documentId===documentId)clearCourseBookmark(learningStorage(),user.id,courseId);
    }
  },[reading?.id,documentId,data,loading,manage,user.id,courseId]);
  const upload=async(file?:File)=>{if(!file)return;if(file.size>10*1024*1024){toast('Tệp vượt quá giới hạn 10 MB.',true);return;}setUploading(true);try{const form=new FormData();form.append('file',file);await api(`/courses/${courseId}/documents`,{method:'POST',body:form});reload();toast('Đã tải lên. Tài liệu đang được xử lý.');}catch(e){toast(errorMessage(e),true);}finally{setUploading(false);}};
  const retryDocument=async(id:string)=>{setRetrying(id);try{await post(`/documents/${id}/retry`);reload();toast('Đã đưa tài liệu vào hàng chờ xử lý lại.');}catch(e){toast(errorMessage(e),true);}finally{setRetrying('');}};
  const download=async(id:string)=>{try{const res=await api<{url:string}>(`/documents/${id}/download`);const target=new URL(res.url,window.location.origin);if(!['http:','https:'].includes(target.protocol))throw new Error('Liên kết tải xuống không hợp lệ.');window.open(target.href,'_blank','noopener,noreferrer');}catch(e){toast(errorMessage(e),true);}};
  return <>
    <div className="section-heading"><div><h2>Thư viện tài liệu</h2><p>Nguồn kiến thức cho bạn và trợ lý học tập.</p></div><button className="button secondary" onClick={reload}><RefreshCw size={16}/>Làm mới</button></div>
    {documentId&&!loading&&data&&!reading&&<p className="info-notice">Tài liệu trong liên kết không còn ở khóa học này. Hãy chọn tài liệu khác trong danh sách.</p>}
    {storageError&&<p className="info-notice">Trình duyệt chưa lưu được tài liệu đang đọc. Đường dẫn hiện tại vẫn mở được tài liệu này.</p>}
    {manage&&<label className={`upload-zone ${uploading?'busy':''}`}><input type="file" accept=".pdf,.docx,.txt" disabled={uploading} onChange={e=>{upload(e.target.files?.[0]);e.target.value='';}}/>{uploading?<LoaderCircle className="spin" size={28}/>:<Upload size={28}/>}<strong>{uploading?'Đang tải tài liệu lên…':'Chọn tài liệu để tải lên'}</strong><span>PDF, DOCX hoặc TXT · Tối đa 10 MB</span><small>Hệ thống tự xử lý nội dung để tạo câu hỏi và hỏi đáp có nguồn.</small></label>}
    {loading&&!data?<Loading/>:error?<ErrorNotice message={error} retry={reload}/>:!data?.length?<Empty title="Chưa có tài liệu">Tài liệu của khóa học sẽ được lưu ở đây.</Empty>:<div className="document-list">{data.map(d=><div className="document-item" key={d.id}>
      <span className="document-icon"><FileText size={23}/></span><div className="document-details"><strong>{d.filename}</strong><small>{datetime(d.created_at)}</small>{(d.error||d.error_message)&&<span className="error-text">{d.error||d.error_message}</span>}</div>
      <Badge tone={d.status==='ready'?'teal':d.status==='failed'?'red':'orange'}>{d.status==='ready'?'Sẵn sàng':d.status==='failed'?'Xử lý thất bại':'Đang xử lý'}</Badge>
      <div className="document-study-actions">{manage&&d.status==='failed'&&<button className="button secondary small" disabled={retrying===d.id} onClick={()=>retryDocument(d.id)}><RefreshCw size={16}/>Xử lý lại</button>}
        {(d.status==='ready'||/\.pdf$/i.test(d.filename))&&<><button className="button secondary small" onClick={()=>onDocumentChange(d.id)}><BookOpen size={16}/>Đọc tài liệu</button>{onPractice&&d.status==='ready'&&<button className="button secondary small" onClick={()=>onPractice(d.id)}><Sparkles size={16}/>Ôn tập AI</button>}</>}
        <button className="icon-button" aria-label={`Tải ${d.filename}`} onClick={()=>download(d.id)}><Download size={18}/></button>
      </div>
    </div>)}</div>}
    {reading&&<DocumentStudy key={reading.id} document={reading} onClose={()=>onDocumentChange(undefined)}/>}
  </>;
}

function Questions({courseId}:{courseId:string}) {
  const {data,loading,error,reload}=useData<Question[]>(`/courses/${courseId}/questions`),[editor,setEditor]=useState<Question|null|false>(false),[generate,setGenerate]=useState(false),[filter,setFilter]=useState('all'),[job,setJob]=useState<Job|null>(null),toast=useToast();
  useEffect(()=>{if(!job?.job_id||['done','failed'].includes(job.status))return;const t=setInterval(async()=>{try{const result=await api<Job>(`/ai/jobs/${job.job_id}`);setJob({...result,job_id:job.job_id});if(result.status==='done'){reload();toast('Đã tạo câu hỏi nháp. Hãy kiểm tra trước khi duyệt.');}if(result.status==='failed')toast(result.error||result.error_message||'Không tạo được câu hỏi.',true);}catch(e){clearInterval(t);toast(errorMessage(e),true);}},2000);return()=>clearInterval(t);},[job?.job_id,job?.status]);
  const approve=async(q:Question)=>{try{await patch(`/questions/${q.id}`,{status:'approved'});reload();toast('Đã duyệt câu hỏi.');}catch(e){toast(errorMessage(e),true);}};
  const erase=async(q:Question)=>{if(!confirm('Xóa câu hỏi này?'))return;try{await remove(`/questions/${q.id}`);reload();}catch(e){toast(errorMessage(e),true);}};
  const list=(data||[]).filter(q=>filter==='all'||q.status===filter);
  return <><div className="section-heading"><div><h2>Ngân hàng câu hỏi</h2><p>Câu hỏi AI cần được giảng viên kiểm tra và duyệt.</p></div><div className="button-group"><QuestionTransfer courseId={courseId} status={filter} topics={[...new Set((data||[]).map(q=>q.topic))].sort()} onImported={()=>{setFilter('draft');reload();}}/><button className="button secondary" onClick={()=>setGenerate(true)} disabled={Boolean(job&&!['done','failed'].includes(job.status))}><Sparkles size={17}/>Tạo bằng AI</button><button className="button primary" onClick={()=>setEditor(null)}><Plus size={17}/>Thêm câu hỏi</button></div></div>{job&&!['done','failed'].includes(job.status)&&<div className="info-notice"><LoaderCircle className="spin" size={19}/>Đang tạo câu hỏi. Bạn có thể tiếp tục làm việc trong lúc chờ.</div>}{job?.status==='failed'&&<ErrorNotice message={job.error||job.error_message||'Không tạo được câu hỏi. Hãy thử lại sau.'}/>}<div className="filter-chips">{[['all','Tất cả'],['draft','Chờ duyệt'],['approved','Đã duyệt']].map(([value,label])=><button key={value} className={filter===value?'selected':''} onClick={()=>setFilter(value)}>{label} <span>{value==='all'?data?.length||0:data?.filter(q=>q.status===value).length||0}</span></button>)}</div>{loading&&!data?<Loading/>:error?<ErrorNotice message={error} retry={reload}/>:!list.length?<Empty title="Chưa có câu hỏi trong mục này">Thêm câu hỏi thủ công hoặc tạo từ tài liệu bằng AI.</Empty>:<div className="question-list">{list.map((q,i)=><article className="question-card" key={q.id}><div className="question-top"><span className="question-counter">CÂU {String(i+1).padStart(2,'0')}</span><Badge tone={q.status==='approved'?'teal':'orange'}>{q.status==='approved'?'Đã duyệt':'Chờ duyệt'}</Badge><Badge>{q.type==='mcq'?'Trắc nghiệm':'Tự luận'}</Badge>{q.ai_generated&&<Badge tone="lilac"><Sparkles size={11}/>AI</Badge>}<span className="question-topic">{q.topic}</span></div><h3>{q.content}</h3>{q.type==='mcq'?<div className="question-options">{optionsOf(q).map(([key,text])=><div key={key} className={q.correct_answer===key?'correct':''}><b>{key}</b>{text}{q.correct_answer===key&&<Check size={15}/>}</div>)}</div>:<p className="rubric"><strong>Tiêu chí chấm: </strong>{q.rubric}</p>}{q.explanation&&<p className="explanation">{q.explanation}</p>}<div className="question-actions"><button className="text-button" onClick={()=>setEditor(q)}><Pencil size={14}/>Chỉnh sửa</button><button className="text-button danger" onClick={()=>erase(q)}><Trash2 size={14}/>Xóa</button>{q.status!=='approved'&&<button className="button small primary" onClick={()=>approve(q)}><Check size={15}/>Duyệt câu hỏi</button>}</div></article>)}</div>}{editor!==false&&<QuestionEditor courseId={courseId} question={editor||undefined} onClose={()=>setEditor(false)} onSaved={()=>{setEditor(false);reload();toast('Đã lưu câu hỏi.');}}/>}{generate&&<GenerateQuiz courseId={courseId} onClose={()=>setGenerate(false)} onJob={j=>{setJob(j);setGenerate(false);}}/>}</>;
}
function GenerateQuiz({courseId,onClose,onJob}:{courseId:string;onClose:()=>void;onJob:(job:Job)=>void}) {
  const {data,loading,error}=useData<Material[]>(`/courses/${courseId}/documents`),ready=data?.filter(d=>d.status==='ready')||[];
  return <Modal title="Tạo câu hỏi từ tài liệu" onClose={onClose}><p className="modal-description">Trợ lý đọc tài liệu và tạo câu hỏi nháp. Bạn quyết định những câu hỏi nào được đưa vào bài kiểm tra.</p>{loading?<Loading/>:error?<ErrorNotice message={error}/>:!ready.length?<Empty title="Cần tài liệu sẵn sàng">Hãy tải tài liệu lên và đợi xử lý xong trước khi tạo câu hỏi.</Empty>:<Form onSubmit={async d=>onJob(await post('/ai/quiz-jobs',{course_id:courseId,document_id:d.get('document_id'),count:Number(d.get('count')),topic:d.get('topic')}))}>{busy=><><Field label="Tài liệu nguồn"><select name="document_id">{ready.map(d=><option key={d.id} value={d.id}>{d.filename}</option>)}</select></Field><div className="form-grid"><Field label="Số câu hỏi"><input name="count" type="number" defaultValue={5} min={1} max={15} required/></Field><Field label="Chủ đề"><input name="topic" placeholder="Ví dụ: AWS cơ bản" required/></Field></div><div className="form-actions"><SubmitButton busy={busy}>Tạo câu hỏi</SubmitButton></div></>}</Form>}</Modal>;
}
function Exams({courseId,manage,archived=false}:{courseId:string;manage:boolean;archived?:boolean}) {
  const {data,loading,error,reload}=useData<(Exam&{submission_id?:string;submission_status?:string;total_points?:number;has_submissions?:boolean})[]>(`/courses/${courseId}/exams`),[builder,setBuilder]=useState<{mode:'new'|'edit'|'copy';id?:string}|null>(null);
  return <><div className="section-heading"><div><h2>Kiểm tra kiến thức</h2><p>Mỗi bài kiểm tra là một cơ hội hiểu rõ bản thân hơn.</p></div>{manage&&<button className="button primary" onClick={()=>setBuilder({mode:'new'})}><Plus size={17}/>Tạo bài kiểm tra</button>}</div>{loading?<Loading/>:error?<ErrorNotice message={error} retry={reload}/>:!data?.length?<Empty title="Chưa có bài kiểm tra">Bài kiểm tra mới sẽ xuất hiện tại đây.</Empty>:<div className="exam-grid">{data.map(exam=>{const closed=Boolean(exam.close_at&&new Date(exam.close_at)<new Date()),future=Boolean(exam.open_at&&new Date(exam.open_at)>new Date()),done=exam.submission_status==='submitted'||exam.submission_status==='graded';return <article className="exam-card" key={exam.id}><div className="exam-icon"><ClipboardCheck size={26}/></div><Badge tone={done?'teal':closed?'':'orange'}>{done?'Đã hoàn thành':closed?'Đã đóng':future?'Sắp mở':'Đang mở'}</Badge><h3>{exam.title}</h3><div className="exam-facts"><span><Clock size={15}/>{exam.duration_min} phút</span><span><FileText size={15}/>{exam.question_count??0} câu hỏi</span><span>{exam.total_points??'—'} điểm</span></div><div className="exam-dates"><span>Mở: <strong>{datetime(exam.open_at)}</strong></span><span>Đóng: <strong>{datetime(exam.close_at)}</strong></span></div>{!manage&&<button className={`button ${done?'secondary':'primary'}`} disabled={!done&&!exam.submission_id&&(archived||closed||future||exam.publication_state!=='published')} onClick={()=>go(done&&exam.submission_id?`/results/${exam.submission_id}`:`/exams/${exam.id}`)}>{done?'Xem kết quả':exam.submission_id?'Tiếp tục làm bài':'Bắt đầu làm bài'}<ArrowRight size={16}/></button>}{manage&&<div><div className="exam-manage-actions"><ExamPublication exam={exam} onChanged={reload}/><ReviewPolicy exam={exam} onChanged={reload}/><ExtensionsButton courseId={courseId} targetId={exam.id} kind="exam"/><button className="button secondary small" disabled={exam.has_submissions||exam.publication_state==='archived'} onClick={()=>setBuilder({mode:'edit',id:exam.id})}>Chỉnh sửa đề</button><button className="button secondary small" onClick={()=>setBuilder({mode:'copy',id:exam.id})}>Tạo bản sao</button></div><small className="exam-lock-note">{exam.has_submissions?'Đã có lượt làm; cấu hình đề được khóa. Có thể tạo bản sao với lịch mới.':'Có thể sửa đề cho đến khi có sinh viên bắt đầu.'}</small></div>}</article>;})}</div>}{builder&&<ExamBuilder key={`${builder.mode}:${builder.id||'new'}`} courseId={courseId} mode={builder.mode} sourceId={builder.id} onClose={()=>setBuilder(null)} onSaved={reload} onCopy={()=>setBuilder({mode:'copy',id:builder.id})}/>}</>;
}
