import {useEffect,useState} from 'react';
import {Bell} from 'lucide-react';
import {post} from './api';
import {Badge,datetime,Empty,ErrorNotice,Form,go,Loading,PageHeading,SubmitButton,useData} from './ui';
export function NotificationBell(){
 const state=useData<{unread_count:number}>('/notifications/count');
 useEffect(()=>{const refresh=()=>{if(document.visibilityState==='visible')state.reload();};const timer=setInterval(refresh,30000);window.addEventListener('focus',refresh);window.addEventListener('notifications-changed',refresh);return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('notifications-changed',refresh);};},[]);
 return <a href="#/notifications" className="button secondary small" aria-label={`Thông báo${state.data?.unread_count?`, ${state.data.unread_count} chưa đọc`:''}`}><Bell size={18}/>{Boolean(state.data?.unread_count)&&<Badge>{state.data!.unread_count}</Badge>}</a>;
}
export function NotificationsPage(){
 const [page,setPage]=useState(1),[unread,setUnread]=useState(false),state=useData<any>(`/notifications?page=${page}&unread=${unread}`);
 const refresh=()=>{state.reload();window.dispatchEvent(new Event('notifications-changed'));};
 return <><PageHeading title="Thông báo của bạn">Cập nhật bài học, bài tập, kết quả và trao đổi trong các lớp bạn có quyền xem.</PageHeading>
 <div className="panel teaching-panel teaching-toolbar"><button className="button secondary" onClick={refresh}>Làm mới thông báo</button><label><input type="checkbox" checked={unread} onChange={e=>{setUnread(e.target.checked);setPage(1);}}/> Chỉ chưa đọc</label><Form onSubmit={async()=>{await post('/notifications/read-all');refresh();}}>{busy=><SubmitButton busy={busy}>Đánh dấu tất cả đã đọc</SubmitButton>}</Form></div>
 {state.loading?<Loading/>:state.error?<ErrorNotice message={state.error} retry={state.reload}/>:!state.data?.items.length?<Empty title="Chưa có thông báo phù hợp"/>:<div className="teaching-list">{state.data.items.map((n:any)=><article className="panel teaching-panel" key={n.id}><Badge tone={n.read_at?'':'teal'}>{n.read_at?'Đã đọc':'Mới'}</Badge><h3>{n.title}</h3><small>{n.course_title} · {datetime(n.created_at)}</small>{n.body&&<p>{n.body}</p>}<Form onSubmit={async()=>{await post(`/notifications/${n.id}/read`);refresh();if(n.path.startsWith('/courses/')||n.path.startsWith('/results/'))go(n.path);}}>{busy=><SubmitButton busy={busy}>Mở nội dung</SubmitButton>}</Form></article>)}</div>}
 {state.data&&<div className="form-actions"><button className="button secondary" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Trang trước</button><span>Trang {page}</span><button className="button secondary" disabled={page*20>=state.data.total} onClick={()=>setPage(p=>p+1)}>Trang sau</button></div>}</>;
}
