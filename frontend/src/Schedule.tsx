import {useEffect,useRef,useState} from 'react';
import {ArrowRight,CalendarDays,Clock,Download,RefreshCw} from 'lucide-react';
import {apiBlob} from './api';
import {Badge,Empty,ErrorNotice,errorMessage,Field,go,Loading,PageHeading,useData,useSession} from './ui';
import {localDay,readScheduleFilters,scheduleAction,scheduleApiQuery,scheduleLabels,scheduleRange,scheduleUrl,type ScheduleFilters,type ScheduleItem} from './schedule-state';
import './schedule.css';
type ScheduleData={items:ScheduleItem[];total:number;courses:{id:string;title:string}[];server_now:string};
const fullDate=(value:string)=>new Date(value).toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
export function SchedulePage({location}:{location:string}){
 const {user}=useSession(),filters=readScheduleFilters(location),query=scheduleApiQuery(filters),state=useData<ScheduleData>(`/schedule?${query}`);
 const [exporting,setExporting]=useState(false),[error,setError]=useState(''),downloadRef=useRef<AbortController|null>(null);
 useEffect(()=>{setError('');setExporting(false);return()=>downloadRef.current?.abort();},[query]);
 // A focused tab refreshes server-derived states; reading a schedule never starts or submits an attempt.
 const reload=useRef(state.reload);reload.current=state.reload;
 useEffect(()=>{const refresh=()=>{if(document.visibilityState==='visible')reload.current();};const timer=setInterval(refresh,60000);window.addEventListener('focus',refresh);return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);};},[]);
 const download=async()=>{
  if(exporting)return;const controller=new AbortController();downloadRef.current=controller;setExporting(true);setError('');
  try{const blob=await apiBlob(`/schedule.ics?${query}`,controller.signal);if(controller.signal.aborted)return;
   const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`smart-lms-${filters.from}-${filters.to}.ics`;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){if(!controller.signal.aborted)setError(errorMessage(e));}finally{if(downloadRef.current===controller){setExporting(false);downloadRef.current=null;}}
 };
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
 return <><PageHeading eyebrow="CHỦ ĐỘNG THỜI GIAN" title="Lịch học & hạn nộp" action={<button className="button secondary" onClick={state.reload}><RefreshCw size={16}/>Làm mới</button>}>{user.role==='student'?'Theo dõi bài sắp mở, hạn đang làm và kết quả và hạn bài tập trong các lớp đã tham gia.':'Theo dõi thời gian bài thi và hạn bài tập trong các lớp bạn quản lý.'}</PageHeading>
  <p className="schedule-zone"><Clock size={15}/> Giờ hiển thị theo {zone}. Ngày kết thúc được tính trọn ngày.</p>
  <ScheduleFilter key={JSON.stringify(filters)} filters={filters} courses={state.data?.courses||[]} student={user.role==='student'}/>
  {error&&<ErrorNotice message={error}/>}
  {state.loading?<Loading/>:state.error?<ErrorNotice message={state.error} retry={state.reload}/>:state.data&&<>
   <div className="schedule-result-heading"><div><strong>{state.data.total} bài thi/bài tập phù hợp</strong><p>Cập nhật theo máy chủ lúc {fullDate(state.data.server_now)}.</p></div><button className="button secondary" disabled={exporting||!state.data.total||state.data.total>2000} onClick={()=>void download()}><Download size={16}/>{exporting?'Đang xuất…':'Xuất lịch (.ics)'}</button></div>
   <p className="schedule-import-note">Tệp lịch chứa toàn bộ kết quả lọc, tối đa 2.000 bài. Sau khi nhập vào ứng dụng lịch cá nhân, tệp không tự đồng bộ thay đổi; hãy kiểm tra thời hạn mới nhất trong Smart LMS.</p>
   {!state.data.items.length?<Empty title={state.data.total?'Trang này không còn kết quả':'Chưa có bài thi/bài tập phù hợp'} action={state.data.total?<button className="button secondary" onClick={()=>go(scheduleUrl({...filters,page:1}))}>Về trang đầu</button>:undefined}>Thử đổi khoảng ngày, lớp hoặc trạng thái. Bài có khoảng mở giao với các ngày đã chọn sẽ xuất hiện.</Empty>:<div className="schedule-list">{state.data.items.map(item=>{
    const action=scheduleAction(item,user.role==='student');return <article className="panel schedule-card" key={item.id}><div className="schedule-card-icon"><CalendarDays size={24}/></div><div className="schedule-card-main"><div className="schedule-card-top"><a href={`#/courses/${item.course_id}?tab=${item.kind==='assignment'?'assignments':'exams'}`}>{item.course_title}</a><Badge tone={['open','in_progress'].includes(item.state)?'teal':['closed','expired'].includes(item.state)?'orange':''}>{scheduleLabels[item.state]}</Badge></div><h2>{item.kind==='assignment'?'Bài tập: ':''}{item.title}</h2><div className="schedule-times"><span>Mở: <strong>{fullDate(item.open_at)}</strong></span><span>Đóng: <strong>{fullDate(item.close_at)}</strong></span>{item.kind==='assignment'?<span>Đúng giờ: <strong>{fullDate(item.due_at!)}</strong></span>:<span>Thời lượng: <strong>{item.duration_min} phút</strong></span>}</div>{item.kind!=='assignment'&&item.submission_status==='in_progress'&&item.deadline_at&&<p className="schedule-deadline">Hạn bài của bạn: <strong>{fullDate(item.deadline_at)}</strong> · tính từ lúc bắt đầu, có thể sớm hơn giờ đóng.</p>}<button className="button secondary small" onClick={()=>go(action.to)}>{action.label}<ArrowRight size={15}/></button></div></article>;
   })}</div>}
   <div className="classroom-pagination"><button className="button secondary small" disabled={filters.page<=1} onClick={()=>go(scheduleUrl({...filters,page:filters.page-1}))}>Trước</button><span>Trang {filters.page}/{Math.max(1,Math.ceil(state.data.total/20))}</span><button className="button secondary small" disabled={filters.page*20>=state.data.total} onClick={()=>go(scheduleUrl({...filters,page:filters.page+1}))}>Sau</button></div>
  </>}
 </>;
}
function ScheduleFilter({filters,courses,student}:{filters:ScheduleFilters;courses:{id:string;title:string}[];student:boolean}){
 const [draft,setDraft]=useState(filters),[error,setError]=useState('');
 const apply=(next:ScheduleFilters)=>{try{scheduleRange(next.from,next.to);setError('');go(scheduleUrl({...next,page:1}));}catch(e){setError(errorMessage(e));}};
 return <section className="panel schedule-filter"><form onSubmit={event=>{event.preventDefault();const data=new FormData(event.currentTarget);apply({...draft,from:String(data.get('from')||''),to:String(data.get('to')||''),course:String(data.get('course')||''),state:String(data.get('state')||'all')});}}><Field label="Từ ngày"><input type="date" name="from" required value={draft.from} onChange={event=>setDraft({...draft,from:event.target.value})}/></Field><Field label="Đến hết ngày"><input type="date" name="to" required value={draft.to} onChange={event=>setDraft({...draft,to:event.target.value})}/></Field><Field label="Lớp học"><select name="course" value={draft.course} onChange={event=>setDraft({...draft,course:event.target.value})}><option value="">Tất cả lớp có quyền truy cập</option>{draft.course&&!courses.some(course=>course.id===draft.course)&&<option value={draft.course}>Lớp đã chọn</option>}{courses.map(course=><option key={course.id} value={course.id}>{course.title}</option>)}</select></Field><Field label="Trạng thái"><select name="state" value={draft.state} onChange={event=>setDraft({...draft,state:event.target.value})}><option value="all">Tất cả</option>{Object.entries(scheduleLabels).filter(([key])=>student||['upcoming','open','closed'].includes(key)).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></Field><button className="button primary">Áp dụng</button></form><div className="schedule-shortcuts"><span>Từ hôm nay:</span>{[7,30,90].map(days=><button className="text-button" key={days} onClick={()=>{const now=new Date(),last=new Date(now);last.setDate(last.getDate()+days-1);apply({...draft,from:localDay(now),to:localDay(last)});}}>{days} ngày</button>)}</div>{error&&<ErrorNotice message={error}/>}</section>;
}
