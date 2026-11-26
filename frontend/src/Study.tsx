import { lazy, Suspense, useState } from 'react';
import { type Material } from './api';
import { ErrorNotice, Loading, Modal, useData } from './ui';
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
