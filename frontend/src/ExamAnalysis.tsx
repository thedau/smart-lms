import {useEffect,useRef,useState} from 'react';
import {Download,RefreshCw} from 'lucide-react';
import {apiBlob,type Exam,type Question} from './api';
import {Badge,datetime,Empty,ErrorNotice,errorMessage,Field,go,Loading,useData} from './ui';
import './exam-analysis.css';

type AnalysisItem={version_key:string;question:Question;position:number;presented:number;answered:number;blank:number;graded:number;pending:number;correct:number|null;correct_rate:number|null;blank_rate:number|null;average_percent:number|null;invalid:number;low_sample:boolean;options:{key:string;text:string;count:number;correct:boolean}[]};
type Report={exam:{id:string;title:string;publication_state:string};summary:{started:number;in_progress:number;submitted:number;graded:number;pending_grading:number};items:AnalysisItem[];total:number;page:number;limit:number;generated_at:string};
const percent=(n:number|null)=>n==null?'Chưa có':`${n.toLocaleString('vi-VN',{maximumFractionDigits:1})}%`;

export function ExamAnalysis({courseId,location}:{courseId:string;location:string}){
 const exams=useData<Exam[]>(`/courses/${courseId}/exams`),params=new URLSearchParams(location.split('?')[1]||''),requested=params.get('exam')||'';
 const selected=exams.data?.find(e=>e.id===requested),first=requested?selected:exams.data?.[0];
 const select=(id:string)=>go(`/courses/${courseId}?tab=analysis&exam=${encodeURIComponent(id)}`,{preserveScroll:true});
 return <><div className="section-heading"><div><h2>Phân tích câu hỏi</h2><p>Đối chiếu câu trả lời đã nộp với nội dung đề được chốt.</p></div></div>
  {exams.loading?<Loading/>:exams.error?<ErrorNotice message={exams.error} retry={exams.reload}/>:!exams.data?.length?<Empty title="Chưa có bài kiểm tra">Tạo đề và công bố để bắt đầu thu thập kết quả.</Empty>:<>
   <Field label="Bài kiểm tra cần phân tích"><select value={first?.id||''} onChange={e=>select(e.target.value)}>{!first&&<option value="">Chọn bài kiểm tra</option>}{exams.data.map(exam=><option key={exam.id} value={exam.id}>{exam.title}{exam.publication_state==='draft'?' · Nháp':''}</option>)}</select></Field>
   {requested&&!selected&&<p className="info-notice">Bài kiểm tra trong liên kết không thuộc danh sách hiện tại. Hãy chọn một bài trong lớp.</p>}
   {first&&<AnalysisReport key={first.id} examId={first.id}/>}
  </>}
 </>;
}

function AnalysisReport({examId}:{examId:string}){
 const [filter,setFilter]=useState({q:'',type:'all',topic:'',sort:'order',page:1}),[search,setSearch]=useState(''),[topic,setTopic]=useState(''),[exporting,setExporting]=useState(false),[error,setError]=useState(''),download=useRef<AbortController|null>(null);
 const query=new URLSearchParams({...filter,page:String(filter.page)}).toString(),state=useData<Report>(`/exams/${examId}/analysis?${query}`),data=state.data;
 useEffect(()=>{setError('');setExporting(false);return()=>download.current?.abort();},[query,examId]);
 const exportCsv=async()=>{
  if(exporting||state.loading)return;const controller=new AbortController();download.current=controller;setExporting(true);setError('');
  try{const blob=await apiBlob(`/exams/${examId}/analysis.csv?${query}`,controller.signal);if(controller.signal.aborted)return;const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`phan-tich-${examId}.csv`;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  catch(e){if(!controller.signal.aborted)setError(errorMessage(e));}finally{if(download.current===controller){download.current=null;setExporting(false);}}
 };
 return <div className="exam-analysis">
  <p className="info-notice">Chỉ tính bài đã nộp; bài đang làm chưa được đưa vào tỷ lệ. Các lựa chọn đã trộn được quy về A–D của đề gốc. Nội dung đề khác nhau được tách thành từng phiên bản.</p>
  <form className="analysis-filters panel" onSubmit={e=>{e.preventDefault();setFilter({...filter,q:search.trim(),topic:topic.trim(),page:1});}}>
   <Field label="Tìm nội dung câu hỏi"><input value={search} maxLength={120} onChange={e=>setSearch(e.target.value)}/></Field>
   <Field label="Chủ đề chính xác"><input value={topic} maxLength={120} onChange={e=>setTopic(e.target.value)}/></Field>
   <Field label="Loại câu"><select value={filter.type} onChange={e=>setFilter({...filter,type:e.target.value,page:1})}><option value="all">Tất cả</option><option value="mcq">Trắc nghiệm</option><option value="essay">Tự luận</option></select></Field>
   <Field label="Sắp xếp thống kê"><select value={filter.sort} onChange={e=>setFilter({...filter,sort:e.target.value,page:1})}><option value="order">Thứ tự đề gốc</option><option value="correct_asc">Tỷ lệ đúng thấp trước</option><option value="correct_desc">Tỷ lệ đúng cao trước</option><option value="blank_desc">Tỷ lệ bỏ trống cao trước</option></select></Field>
   <button className="button primary" type="submit">Áp dụng bộ lọc</button>
  </form>
  <div className="analysis-actions"><button className="button secondary" onClick={state.reload}><RefreshCw size={16}/>Làm mới báo cáo</button><button className="button secondary" disabled={state.loading||!data?.total||data.total>1000||exporting} onClick={()=>void exportCsv()}><Download size={16}/>{exporting?'Đang xuất…':'Xuất CSV đã lọc'}</button></div>
  {data&&data.total>1000&&<p className="info-notice">Có hơn 1.000 phiên bản câu hỏi. Lọc hẹp hơn để xuất CSV.</p>}
  {error&&<ErrorNotice message={error}/> }
  {state.loading?<Loading text="Đang tổng hợp bài đã nộp…"/>:state.error?<ErrorNotice message={state.error} retry={state.reload}/>:data&&<>
   <div className="mini-stats analysis-summary"><div><strong>{data.summary.started}</strong><span>Đã bắt đầu</span></div><div><strong>{data.summary.in_progress}</strong><span>Đang làm / chưa xác nhận hết giờ</span></div><div><strong>{data.summary.submitted}</strong><span>Đã nộp</span></div><div><strong>{data.summary.pending_grading}</strong><span>Bài còn chờ chấm</span></div></div>
   <p className="muted">{data.total} phiên bản câu phù hợp · Cập nhật {datetime(data.generated_at)}. Tổng quan bài làm không thay đổi theo bộ lọc câu hỏi.</p>
   {!data.items.length?<Empty title="Chưa có câu hỏi phù hợp">Đổi bộ lọc. Đề nháp chưa chốt nội dung sẽ có báo cáo sau khi công bố.</Empty>:<div className="analysis-list">{data.items.map(row=><QuestionAnalysis key={row.version_key} item={row}/>)}</div>}
   <div className="analysis-pager"><button className="button secondary" disabled={filter.page<=1} onClick={()=>setFilter({...filter,page:filter.page-1})}>Trang trước</button><span>Trang {filter.page} / {Math.max(1,Math.ceil(data.total/data.limit))}</span><button className="button secondary" disabled={filter.page*data.limit>=data.total} onClick={()=>setFilter({...filter,page:filter.page+1})}>Trang sau</button>{filter.page>1&&!data.items.length&&<button className="text-button" onClick={()=>setFilter({...filter,page:1})}>Về trang đầu</button>}</div>
  </>}
 </div>;
}

function QuestionAnalysis({item:r}:{item:AnalysisItem}){
 return <article className="panel analysis-question"><div className="analysis-question-heading"><Badge>Câu {r.position} · {r.question.type==='mcq'?'Trắc nghiệm':'Tự luận'}</Badge><span className="muted">{r.question.points} điểm · {r.question.topic}</span></div><h3>{r.question.content}</h3><small className="muted">Phiên bản {r.version_key.slice(0,8)}</small>
  <dl className="analysis-metrics"><div><dt>Bài có câu này</dt><dd>{r.presented}</dd></div><div><dt>Đã trả lời</dt><dd>{r.answered}</dd></div><div><dt>Bỏ trống</dt><dd>{r.blank} · {percent(r.blank_rate)}</dd></div>{r.question.type==='mcq'?<div><dt>Đúng theo đáp án</dt><dd>{r.correct} · {percent(r.correct_rate)}</dd></div>:<><div><dt>Đã chấm / chờ chấm</dt><dd>{r.graded} / {r.pending}</dd></div><div><dt>Điểm trung bình bài đã chấm</dt><dd>{percent(r.average_percent)}</dd></div></>}</dl>
  {r.low_sample&&<p className="info-notice">Có ít hơn 5 bài đã nộp cho phiên bản này. Chưa đủ dữ liệu để kết luận chất lượng câu hỏi.</p>}
  {r.question.type==='mcq'&&<><p className="muted">Phân bố theo đáp án gốc, gồm cả bài bỏ trống trong mẫu số. Tỷ lệ đúng dựa trên lựa chọn, độc lập với điều chỉnh điểm.</p><ul className="analysis-options">{r.options.map(o=><li key={o.key}><div><strong>{o.key}. {o.text}</strong><span>{o.correct&&<Badge tone="teal">Đáp án đúng</Badge>} {o.count} lượt · {percent(r.presented?100*o.count/r.presented:null)}</span></div><div className="analysis-track" aria-hidden="true"><span style={{width:`${r.presented?100*o.count/r.presented:0}%`}}/></div></li>)}</ul>{r.invalid>0&&<p className="info-notice">{r.invalid} câu trả lời không phải A–D, được tính sai theo đáp án.</p>}</>}
 </article>;
}
