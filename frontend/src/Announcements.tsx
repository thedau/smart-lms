import {useEffect,useRef,useState} from 'react';
import {Archive,Check,ChevronLeft,ChevronRight,Pencil,Plus,RefreshCw,RotateCcw} from 'lucide-react';
import {api} from './api';
import {Badge,datetime,Empty,ErrorNotice,errorMessage,Field,Loading,Modal,useData,useToast} from './ui';
import {DraftEditor} from './DraftEditor';
import './classroom.css';
type Announcement={id:string;title:string;body:string;revision:number;author_name:string;created_at:string;updated_at:string;is_read:boolean;archived_at:string|null};
type Page={items:Announcement[];total:number;unread_count:number;page:number;limit:number};
export function Announcements({courseId,manage,onChanged}:{courseId:string;manage:boolean;onChanged:()=>void}){
 const [scope,setScope]=useState({archived:false,page:1}),[editor,setEditor]=useState<Announcement|null|false>(false),[archiveTarget,setArchiveTarget]=useState<Announcement|null>(null),[acting,setActing]=useState(''),[error,setError]=useState('');
 const toast=useToast(),state=useData<Page>(`/courses/${courseId}/announcements?status=${scope.archived?'archived':'active'}&page=${scope.page}`),request=useRef<AbortController|null>(null);
 useEffect(()=>{request.current?.abort();setActing('');setError('');return()=>request.current?.abort();},[courseId,scope.archived,scope.page]);
 const act=async(item:Announcement,action:'read'|'archive')=>{
  if(acting)return;
  const controller=new AbortController();request.current=controller;setActing(item.id);setError('');
  try{
   await api(`/announcements/${item.id}/${action}`,{method:action==='read'?'PUT':'POST',signal:controller.signal,body:JSON.stringify(action==='read'?{revision:item.revision}:{expected_revision:item.revision,archived:!item.archived_at})});
   if(controller.signal.aborted)return;setArchiveTarget(null);state.reload();onChanged();toast(action==='read'?'Đã đánh dấu đọc.':item.archived_at?'Đã khôi phục thông báo.':'Đã lưu trữ thông báo.');
  }catch(e){if(!controller.signal.aborted)setError(errorMessage(e));}
  finally{if(!controller.signal.aborted)setActing('');}
 };
 const data=state.data,pages=Math.max(1,Math.ceil((data?.total||0)/10));
 return <>
  <div className="section-heading"><div><h2>Thông báo lớp học</h2><p>{manage?'Đăng cập nhật để sinh viên theo dõi trong lớp.':`${data?.unread_count??0} thông báo chưa đọc. Thông báo sửa nội dung sẽ hiện chưa đọc lại.`}</p></div><div className="button-group"><button className="button secondary" onClick={()=>{state.reload();onChanged();}} disabled={state.loading}><RefreshCw size={16}/>Làm mới</button>{manage&&<button className="button primary" onClick={()=>setEditor(null)}><Plus size={16}/>Đăng thông báo</button>}</div></div>
  {manage&&<label className="field announcement-scope"><span>Danh sách thông báo</span><select value={scope.archived?'archived':'active'} onChange={event=>setScope({archived:event.target.value==='archived',page:1})}><option value="active">Đang hiển thị</option><option value="archived">Đã lưu trữ</option></select></label>}
  {error&&<ErrorNotice message={error} retry={state.reload}/>}
  {state.loading?<Loading text="Đang tải thông báo…"/>:state.error?<ErrorNotice message={state.error} retry={state.reload}/>:!data?.items.length?<Empty title={scope.archived?'Chưa có thông báo lưu trữ':'Chưa có thông báo'} action={scope.page>1?<button className="button secondary" onClick={()=>setScope(old=>({...old,page:1}))}>Về trang đầu</button>:undefined}>Thông báo của giảng viên sẽ xuất hiện tại đây.</Empty>:<div className="announcement-list">{data.items.map(item=><article className={`panel announcement-card ${!manage&&!item.is_read?'unread':''}`} key={item.id}>
   <div className="announcement-heading"><h3>{item.title}</h3>{item.archived_at?<Badge>Đã lưu trữ</Badge>:!manage&&<Badge tone={item.is_read?'':'orange'}>{item.is_read?'Đã đọc':'Chưa đọc'}</Badge>}</div>
   <p className="announcement-meta">{item.author_name} · {datetime(item.updated_at)}{item.revision>1?' · Đã cập nhật':''}</p><div className="announcement-body">{item.body}</div>
   <div className="announcement-actions">{manage?<>{!item.archived_at&&<button className="button secondary small" disabled={Boolean(acting)} onClick={()=>setEditor(item)}><Pencil size={14}/>Sửa thông báo</button>}<button className="button secondary small" disabled={Boolean(acting)} onClick={()=>item.archived_at?void act(item,'archive'):setArchiveTarget(item)}>{item.archived_at?<RotateCcw size={14}/>:<Archive size={14}/>} {item.archived_at?'Khôi phục':'Lưu trữ'}</button></>:!item.is_read&&<button className="button secondary small" disabled={Boolean(acting)} onClick={()=>void act(item,'read')}><Check size={15}/>{acting===item.id?'Đang ghi nhận…':'Đánh dấu đã đọc'}</button>}</div>
  </article>)}</div>}
  {data&&data.total>10&&<div className="classroom-pagination"><button className="button secondary small" disabled={scope.page<=1||state.loading} onClick={()=>setScope(old=>({...old,page:old.page-1}))}><ChevronLeft size={15}/>Trước</button><span>Trang {scope.page}/{pages}</span><button className="button secondary small" disabled={scope.page>=pages||state.loading} onClick={()=>setScope(old=>({...old,page:old.page+1}))}>Sau<ChevronRight size={15}/></button></div>}
  {editor!==false&&<AnnouncementEditor key={editor?.id||'new'} item={editor||undefined} courseId={courseId} onClose={()=>setEditor(false)} onSaved={()=>{setScope({archived:false,page:1});state.reload();onChanged();toast('Đã lưu thông báo lớp.');}}/>}
  {archiveTarget&&<Modal title="Lưu trữ thông báo?" onClose={()=>{if(!acting)setArchiveTarget(null);}}><p className="modal-description">“{archiveTarget.title}” sẽ ẩn khỏi sinh viên. Bạn có thể mở danh sách “Đã lưu trữ” để khôi phục.</p>{error&&<ErrorNotice message={error}/>}<div className="form-actions"><button className="button secondary" disabled={Boolean(acting)} onClick={()=>setArchiveTarget(null)}>Giữ thông báo</button><button className="button primary" disabled={Boolean(acting)} onClick={()=>void act(archiveTarget,'archive')}>{acting?'Đang lưu trữ…':'Xác nhận lưu trữ'}</button></div></Modal>}
 </>;
}
function AnnouncementEditor({courseId,item,onClose,onSaved}:{courseId:string;item?:Announcement;onClose:()=>void;onSaved:()=>void}){
 const [requestId]=useState(()=>crypto.randomUUID());
 return <DraftEditor title={item?'Sửa thông báo':'Đăng thông báo lớp'} context={`announcement:${courseId}:${item?.id||'new'}`} isNew={!item} initialValues={{title:item?.title||'',body:item?.body||'',request_id:item?'':requestId,revision:String(item?.revision||1)}} onClose={onClose} onSubmit={async values=>{
  await api(item?`/announcements/${item.id}`:`/courses/${courseId}/announcements`,{method:item?'PATCH':'POST',body:JSON.stringify({title:values.title,body:values.body,...(item?{expected_revision:Number(values.revision)}:{request_id:values.request_id})})});onSaved();
 }}>{(values,change)=><><Field label="Tiêu đề"><input value={values.title} onChange={event=>change('title',event.target.value)} minLength={3} maxLength={200} required/></Field><Field label="Nội dung thông báo"><textarea value={values.body} onChange={event=>change('body',event.target.value)} rows={8} minLength={1} maxLength={10000} required placeholder="Lịch học, tài liệu mới hoặc lưu ý cho lớp…"/></Field></>}</DraftEditor>;
}
