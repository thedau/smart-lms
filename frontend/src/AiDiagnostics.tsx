import { useState } from 'react';
import { api } from './api';
import { ErrorNotice, errorMessage } from './ui';

type Status={configured:{llm_provider:string;llm_model:string;embedding_provider:string;embedding_model:string;dimensions:number};embedding_models:string[];generation_models:string[];recent_failures?:{type:string;error:string;created_at:string}[];note?:string};
export function AiDiagnostics(){
 const [status,setStatus]=useState<Status|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const check=async()=>{setBusy(true);setError('');try{setStatus(await api<Status>('/ai/provider-status'));}catch(e){setError(errorMessage(e));}finally{setBusy(false);}};
 return <section className="panel" style={{marginTop:24,padding:24}}><h2>Kết nối Gemini</h2>
  <p>Kiểm tra danh sách model bằng khóa đã cấu hình trên máy chủ. Khóa API không được gửi xuống trình duyệt.</p>
  <button className="button secondary" onClick={check} disabled={busy}>{busy?'Đang kiểm tra…':'Kiểm tra model Gemini'}</button>
  {error&&<ErrorNotice message={error}/>}
  {status&&<div style={{marginTop:20,overflowWrap:'anywhere'}}>
   <p><strong>Model trả lời:</strong> {status.configured.llm_model||status.configured.llm_provider}{status.configured.llm_provider==='gemini'&&(status.generation_models.includes(status.configured.llm_model.replace(/^models\//,''))?' — Có trong danh sách API':' — Không có trong danh sách API')}</p>
   <p><strong>Model tìm kiếm:</strong> {status.configured.embedding_model||status.configured.embedding_provider} · {status.configured.dimensions} chiều{status.configured.embedding_provider==='gemini'&&(status.embedding_models.includes(status.configured.embedding_model.replace(/^models\//,''))?' — Có trong danh sách API':' — Không có trong danh sách API')}</p>
   {status.note&&<p>{status.note}</p>}
   <h3>Model embedding API hỗ trợ</h3><p>{status.embedding_models.join(', ')||'Không có model embedding được liệt kê.'}</p>
   <details><summary>Model sinh nội dung API hỗ trợ ({status.generation_models.length})</summary><p>{status.generation_models.join(', ')||'Không có model được liệt kê.'}</p></details>
   <p>Đây là kiểm tra khả năng truy cập model; chưa kiểm tra quota tạo nội dung. Nếu đổi embedding model khi đã có vector, cần tạo lại chỉ mục.</p>
   {Boolean(status.recent_failures?.length)&&<><h3>Tác vụ của bạn thất bại gần đây</h3><ul>{status.recent_failures!.map((job,i)=><li key={i}><strong>{job.type==='quiz'?'Tạo câu hỏi':job.type==='document'?'Xử lý tài liệu':job.type==='chat'?'Hỏi đáp':'Chấm bài'}</strong> · {new Date(job.created_at).toLocaleString('vi-VN')}<p>{job.error}</p></li>)}</ul></>}
  </div>}
 </section>;
}
