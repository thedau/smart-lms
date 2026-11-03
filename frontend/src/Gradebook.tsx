import {useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Download,RefreshCw,Search} from 'lucide-react';
import {apiBlob,type Exam} from './api';
import {Badge,datetime,Empty,ErrorNotice,errorMessage,go,Loading,useData} from './ui';
import {gradebookQuery,gradeLabels,scoreText,type GradeState} from './classroom-state';
import './classroom.css';
type GradeRow={student_id:string;student_name:string;email:string;enrolled:boolean;submission_id:string|null;state:GradeState;score:number|null;max_score:number|null;submitted_at:string|null};
type Grades={items:GradeRow[];total:number;page:number;limit:number;summary:{students:number;graded:number;pending:number;not_started:number;in_progress:number;expired:number;average_percent:number|null};as_of:string};
export function Gradebook({courseId}:{courseId:string}){
 const exams=useData<Exam[]>(`/courses/${courseId}/exams`);
 const [filter,setFilter]=useState({examId:'',q:'',status:'all',page:1}),[search,setSearch]=useState(''),[exporting,setExporting]=useState(false),[exportError,setExportError]=useState('');
 const exportRequest=useRef<AbortController|null>(null);
 useEffect(()=>{if(exams.data&&!exams.data.some(exam=>exam.id===filter.examId))setFilter(old=>({...old,examId:exams.data![0]?.id||'',page:1}));},[exams.data,filter.examId]);
 const query=gradebookQuery(filter.examId,filter.q,filter.status,filter.page),valid=exams.data?.some(exam=>exam.id===filter.examId);
 const path=valid?`/courses/${courseId}/gradebook?${query}`:null,grades=useData<Grades>(path);
 useEffect(()=>{exportRequest.current?.abort();setExporting(false);setExportError('');return()=>exportRequest.current?.abort();},[path]);
 const download=async()=>{
  if(!path||exporting||grades.loading)return;
  const request=new AbortController();exportRequest.current=request;setExporting(true);setExportError('');
  try{
   const blob=await apiBlob(`/courses/${courseId}/gradebook.csv?${query}`,request.signal);if(request.signal.aborted)return;
   const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`bang-diem-${filter.examId}.csv`;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(error){if(!request.signal.aborted)setExportError(errorMessage(error));}
  finally{if(!request.signal.aborted)setExporting(false);}
 };
 const change=(field:'examId'|'status',value:string)=>setFilter(old=>({...old,[field]:value,page:1}));
 const data=grades.data,pages=Math.max(1,Math.ceil((data?.total||0)/25));
 return <>
  <div className="section-heading"><div><h2>Bảng điểm & chấm bài</h2><p>Theo dõi từng bài kiểm tra, kể cả sinh viên chưa làm.</p></div><button className="button secondary" onClick={()=>{exams.reload();grades.reload();}} disabled={exams.loading||grades.loading}><RefreshCw size={16}/>Làm mới</button></div>
  {exams.loading&&!exams.data?<Loading/>:exams.error?<ErrorNotice message={exams.error} retry={exams.reload}/>:!exams.data?.length?<Empty title="Chưa có bài kiểm tra">Tạo bài kiểm tra để theo dõi bảng điểm của lớp.</Empty>:<>
   <div className="classroom-filters panel">
    <label className="field"><span>Bài kiểm tra</span><select value={filter.examId} onChange={event=>change('examId',event.target.value)}>{exams.data.map(exam=><option key={exam.id} value={exam.id}>{exam.title}</option>)}</select></label>
    <label className="field"><span>Trạng thái bài làm</span><select value={filter.status} onChange={event=>change('status',event.target.value)}><option value="all">Tất cả trạng thái</option>{Object.entries(gradeLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <form onSubmit={event=>{event.preventDefault();setFilter(old=>({...old,q:search.trim(),page:1}));}} className="grade-search"><label className="field"><span>Tên hoặc email sinh viên</span><input value={search} maxLength={120} onChange={event=>setSearch(event.target.value)} placeholder="Nhập tên hoặc email…"/></label><button className="button secondary" type="submit"><Search size={16}/>Tìm</button></form>
   </div>
   {grades.loading?<Loading text="Đang tải bảng điểm…"/>:grades.error?<ErrorNotice message={grades.error} retry={grades.reload}/>:data&&<>
    <div className="mini-stats grade-summary"><div><strong>{data.summary.students}</strong><span>Sinh viên trong danh sách</span></div><div><strong>{data.summary.graded}</strong><span>Đã chấm xong</span></div><div><strong>{data.summary.pending}</strong><span>Chờ chấm</span></div><div><strong>{scoreText(data.summary.average_percent)}{data.summary.average_percent==null?'':'%'}</strong><span>Trung bình bài chấm xong</span></div></div>
    <div className="grade-result-heading"><div><strong>{data.total} kết quả{filter.q?` cho “${filter.q}”`:''}</strong><p>Điểm chờ chấm là điểm tạm. Tổng quan phía trên tính toàn bộ danh sách của bài kiểm tra.</p></div><button className="button secondary" disabled={exporting||data.total===0||data.total>5000} onClick={()=>void download()}><Download size={16}/>{exporting?'Đang xuất…':'Xuất CSV đã lọc'}</button></div>
    {data.total>5000&&<p className="info-notice">Kết quả vượt 5.000 dòng. Lọc hẹp hơn để xuất CSV đầy đủ.</p>}{exportError&&<ErrorNotice message={exportError}/>}
    {!data.items.length?<Empty title="Không có kết quả phù hợp" action={filter.page>1?<button className="button secondary" onClick={()=>setFilter(old=>({...old,page:1}))}>Về trang đầu</button>:undefined}>Thử đổi bài kiểm tra, trạng thái hoặc từ khóa.</Empty>:<div className="panel table-scroll grade-table"><table><caption className="sr-only">Bảng điểm theo bộ lọc đã chọn</caption><thead><tr><th>Sinh viên</th><th>Trạng thái</th><th>Điểm</th><th>Nộp lúc</th><th><span className="sr-only">Thao tác</span></th></tr></thead><tbody>{data.items.map(row=><tr key={row.student_id}><td><strong>{row.student_name}</strong><small>{row.email}</small>{!row.enrolled&&<small>Đã rời lớp · giữ lịch sử bài làm</small>}</td><td><Badge tone={row.state==='graded'?'teal':['submitted','expired'].includes(row.state)?'orange':''}>{gradeLabels[row.state]}</Badge></td><td>{row.score==null?'—':`${scoreText(row.score)} / ${scoreText(row.max_score)}`}{row.state==='submitted'&&<small>Điểm tạm</small>}</td><td>{row.submitted_at?datetime(row.submitted_at):'—'}</td><td>{row.submission_id&&['expired','submitted','graded'].includes(row.state)&&<button className="text-button" onClick={()=>go(`/results/${row.submission_id}`)}>{row.state==='expired'?'Xác nhận & xem':row.state==='submitted'?'Xem & chấm':'Xem bài'}<ChevronRight size={15}/></button>}</td></tr>)}</tbody></table></div>}
    <div className="classroom-pagination"><button className="button secondary small" disabled={filter.page<=1} onClick={()=>setFilter(old=>({...old,page:old.page-1}))}><ChevronLeft size={15}/>Trước</button><span>Trang {filter.page}/{pages}</span><button className="button secondary small" disabled={filter.page>=pages} onClick={()=>setFilter(old=>({...old,page:old.page+1}))}>Sau<ChevronRight size={15}/></button></div>
   </>}
  </>}
 </>;
}
